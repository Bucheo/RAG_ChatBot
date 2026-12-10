"""문서 API — 업로드 / 조회 / 재처리 / 삭제 / 청크 확인.

응답은 전부 프론트 `types.ts` 형식(camelCase, DocStatus)으로 나간다. 변환은 schemas.py 가 담당.
"""
import logging

from fastapi import APIRouter, BackgroundTasks, File, HTTPException, Query, Response, UploadFile, Form
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app import chunk_repo, document_repo, storage, room_repo, vector_store
from app.auth import (UserId, can_manage, document_response, owned_document,
                      owned_room, room_ids_in)
from app.config import settings
from app.ingestion import parser, pipeline, preprocess
from app.ingestion.parser import PdfParseError
from app.models import DocumentMeta, DocumentStatus
from app.schemas import ChunkResponse, DocumentResponse
from app.storage import InvalidPdfError
from app.models import DocumentMeta, DocumentStatus, utcnow

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/documents", tags=["documents"])


# ---------------------------------------------------------------------------
# 업로드 / 조회 / 재처리 / 삭제
# ---------------------------------------------------------------------------
@router.post("", status_code=202, response_model=DocumentResponse, summary="PDF 업로드")
def upload(response: Response,
           user_id: UserId,
           background_tasks: BackgroundTasks,
           file: UploadFile = File(...),
           room_id: str = Form(..., description = "소속 채팅방 id (필수)"),
           ):
    """202 Accepted: 파일은 저장됐고 파싱·청킹은 백그라운드에서 진행 중.
    프론트는 GET /api/documents/{id} 를 2~3초마다 폴링해 status 가 ready / error 가 될 때까지 본다.
    """
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "PDF 파일만 업로드할 수 있습니다.")

    room = owned_room(room_id, user_id)

    # 방 하나 = 데이터시트 하나
    room_docs = room_repo.document_ids(room_id)
    if room_docs:
        old_doc = document_repo.load(room_docs[0])
        if old_doc and old_doc.status != DocumentStatus.FAILED:
            raise HTTPException(
                409,
                f"이 방에는 이미 데이터시트가 있습니다({old_doc.original_name}). "
                f"교체하려면 문서를 삭제한 뒤 업로드하세요.",
            )
        if old_doc:                      # FAILED 문서는 교체 허용
            vector_store.delete_document(old_doc.document_id)
            chunk_repo.delete(old_doc.document_id)
            storage.delete(old_doc.storage_name)
            document_repo.delete(old_doc.document_id)
            logger.info("실패한 문서 교체: %s", old_doc.document_id)

    document_id = storage.new_document_id()
    storage_name = f"{document_id}.pdf"

    # 1) 저장 → 검증 → 해시  (스트림은 한 번만 읽고, 검증은 디스크에서)
    try:
        path = storage.save_pdf(file.file, document_id)
        size = storage.validate_pdf(path, settings.max_file_size)
        file_hash = storage.sha256_of(path)
    except InvalidPdfError as e:
        storage.delete(storage_name)
        raise HTTPException(400, str(e)) from e
    except Exception as e:  # noqa: BLE001
        storage.delete(storage_name)
        logger.exception("업로드 실패")
        raise HTTPException(500, f"업로드 실패: {e}") from e

    # 2) 같은 내용의 파일이 이미 있으면
    existing = document_repo.find_by_hash(file_hash, room_ids_in(user_id, room.group_id))
    if existing:
        storage.delete(storage_name)
        if existing.status == DocumentStatus.FAILED:
            # 전에 실패한 문서면 그걸 다시 돌린다 (새 레코드 안 만듦)
            document_repo.update(existing.document_id, DocumentStatus.UPLOADED,
                                 error_message=None, chunk_count=None)
            background_tasks.add_task(pipeline.ingest, existing.document_id)
            logger.info("실패했던 동일 파일 재처리: %s", existing.document_id)
            return document_response(document_repo.load(existing.document_id), user_id)
        logger.info("이미 업로드된 동일 파일: %s", existing.document_id)
        response.status_code = 200      # 새로 만든 게 아니므로 202 가 아니라 200
        return document_response(existing, user_id)

    # 3) 메타데이터 기록 (모델 생성까지 try 안에 — 여기서 터져도 PDF 를 되돌린다)
    try:
        doc = DocumentMeta(
            document_id=document_id,
            original_name=file.filename,
            storage_name=storage_name,
            file_size=size,
            file_hash=file_hash,
            room_id = room_id,
        )
        document_repo.save(doc)
    except Exception as e:  # noqa: BLE001
        storage.delete(storage_name)
        logger.exception("메타데이터 저장 실패")
        raise HTTPException(500, f"메타데이터 저장 실패: {e}") from e

    # 4) 파이프라인 예약 — 응답을 먼저 보내고 뒤에서 돈다.
    #    ※ 디버깅할 땐 이 줄을  pipeline.ingest(document_id)  로 바꾸면 에러가 응답에 바로 뜬다.
    background_tasks.add_task(pipeline.ingest, document_id)

    logger.info("업로드: %s → %s (%d bytes)", file.filename, storage_name, size)
    return document_response(doc, user_id)


@router.get("", response_model=list[DocumentResponse], summary="문서 목록 (최신순)")
def list_documents(user_id: UserId,
                   room_id: str | None = Query(None, description = "방 id로 필터"),
                   group_id: str | None = Query(None, description = "그룹 문서 목록. 없으면 개인 문서")):
    mine = room_ids_in(user_id, group_id)
    docs = [d for d in document_repo.list_all() if d.room_id in mine]
    if room_id is not None:
        docs = [d for d in docs if d.room_id == room_id]
    return [document_response(m, user_id) for m in docs]


@router.get("/{document_id}", response_model=DocumentResponse, summary="문서 상태 조회 (폴링용)")
def get_document(document_id: str, user_id: UserId):
    return document_response(owned_document(document_id, user_id), user_id)


@router.get("/{document_id}/file", summary="원본 PDF (화면에서 보기)")
def get_file(document_id: str, user_id: UserId):
    doc = owned_document(document_id, user_id)
    path = storage.resolve(doc.storage_name)
    if not path.exists():
        raise HTTPException(404, "원본 PDF가 없습니다.")
    # inline: 내려받지 않고 브라우저에서 바로 연다
    return FileResponse(path, media_type="application/pdf", filename=doc.original_name,
                        content_disposition_type="inline")


@router.post("/{document_id}/reindex", status_code=202, response_model=DocumentResponse,
             summary="다시 청킹 (chunk_size 바꾼 뒤 등)")
def reindex(document_id: str, background_tasks: BackgroundTasks, user_id: UserId):
    """원본 PDF 만 있으면 청크는 언제든 재생성할 수 있다는 원칙이 이 API 하나로 구현된다."""
    doc = owned_document(document_id, user_id)
    if not storage.resolve(doc.storage_name).exists():
        raise HTTPException(409, "원본 PDF가 없어 재처리할 수 없습니다.")
    document_repo.update(document_id, DocumentStatus.UPLOADED, error_message=None, chunk_count=None)
    background_tasks.add_task(pipeline.ingest, document_id)
    return document_response(document_repo.load(document_id), user_id)


@router.delete("/{document_id}", status_code=204, summary="문서 삭제 (PDF + 메타 + 청크)")
def delete_document(document_id: str, user_id: UserId):
    doc = owned_document(document_id, user_id)
    if not can_manage(room_repo.load(doc.room_id), user_id):
        raise HTTPException(403, "올린 사람이나 그룹을 만든 사람만 삭제할 수 있습니다.")
    vector_store.delete_document(document_id)
    chunk_repo.delete(document_id)
    storage.delete(doc.storage_name)
    document_repo.delete(document_id)

class DocumentFavorite(BaseModel):
    favorite: bool


@router.put("/{document_id}/favorite", response_model=DocumentResponse, summary="즐겨찾기 설정/해제")
def set_favorite(document_id: str, body: DocumentFavorite, user_id: UserId):
    doc = owned_document(document_id, user_id)
    if room_repo.load(doc.room_id).group_id:
        others = [u for u in doc.favorited_by if u != user_id]
        change = {"favorited_by": others + [user_id] if body.favorite else others}
    else:
        change = {"favorite": body.favorite}
    doc = doc.model_copy(update={**change, "updated_at": utcnow()})
    document_repo.save(doc)
    return document_response(doc, user_id)


class DocumentAlias(BaseModel):
    alias: str = Field(max_length=50)


@router.put("/{document_id}/alias", response_model=DocumentResponse, summary="사용자 지정 이름 (빈 값이면 해제)")
def set_alias(document_id: str, body: DocumentAlias, user_id: UserId):
    doc = owned_document(document_id, user_id)
    doc = doc.model_copy(update={"alias": body.alias.strip() or None, "updated_at": utcnow()})
    document_repo.save(doc)
    return document_response(doc, user_id)


class DocumentMove(BaseModel):
    roomId: str


@router.patch("/{document_id}/room", response_model=DocumentResponse, summary="문서를 다른 방으로 이동 (13주차)")
def move_document(document_id: str, body: DocumentMove, user_id: UserId):
    """방 하나 = 데이터시트 하나 정책을 지키면서 문서를 옮긴다.

    벡터를 다시 만들지 않는 이유:
      벡터 metadata 에는 document_id 만 있고 room 정보는 문서 메타(data/documents/*.json)에만 있다.
      검색 범위는 매 요청마다 room_repo 문서 목록으로 계산하므로, room_id 만 바꾸면 다음 질문부터 바로 반영된다.
      (임베딩은 텍스트 내용에만 의존한다 — 소속이 바뀌어도 벡터가 달라질 이유가 없다.)
    """
    doc = owned_document(document_id, user_id)
    target = (body.roomId or "").strip()

    if not target:
        raise HTTPException(400, "roomId 가 비어 있습니다.")
    target_room = owned_room(target, user_id)
    if doc.room_id == target:
        return document_response(doc, user_id)      # 이미 그 방 — 성공으로 처리(멱등)

    # 그룹 문서를 개인 방으로 가져가는 식의 이동은 막는다
    source_room = room_repo.load(doc.room_id)
    if source_room.group_id != target_room.group_id or not can_manage(source_room, user_id):
        raise HTTPException(403, "이 문서는 옮길 수 없습니다.")

    if room_repo.document_ids(target):
        raise HTTPException(
            409,
            "이미 데이터시트가 있는 방으로는 옮길 수 없습니다. 방 하나에 데이터시트 하나입니다.",
        )

    doc = doc.model_copy(update={"room_id": target, "updated_at": utcnow()})
    document_repo.save(doc)
    logger.info("문서 이동: %s → %s", document_id, target)
    return document_response(doc, user_id)

# ---------------------------------------------------------------------------
# 결과 확인
# ---------------------------------------------------------------------------
@router.get("/{document_id}/chunks", response_model=list[ChunkResponse], summary="청크 조회 (프론트 DocChunk 형식)")
def get_chunks(
    document_id: str,
    user_id: UserId,
    page: int | None = Query(None, ge=1, description="이 페이지 청크만"),
):
    doc = owned_document(document_id, user_id)
    chunks = chunk_repo.load(document_id)
    if chunks is None:
        raise HTTPException(409, f"아직 청킹이 안 됐습니다. 현재 상태: {doc.status.value}")
    if page is not None:
        chunks = [c for c in chunks if c.page_number == page]
    return [ChunkResponse.from_chunk(c, doc.original_name) for c in chunks]


@router.get("/{document_id}/chunk-stats", summary="청킹 품질 통계 (디버깅용)")
def chunk_stats(document_id: str, user_id: UserId):
    doc = owned_document(document_id, user_id)
    chunks = chunk_repo.load(document_id)
    if chunks is None:
        raise HTTPException(409, f"아직 청킹이 안 됐습니다. 현재 상태: {doc.status.value}")

    tokens = [c.token_count for c in chunks]
    per_page: dict[int, int] = {}
    for c in chunks:
        per_page[c.page_number] = per_page.get(c.page_number, 0) + 1

    return {
        "documentId": document_id,
        "pageCount": doc.page_count,
        "chunkCount": len(chunks),
        "tokenMin": min(tokens),
        "tokenAvg": round(sum(tokens) / len(tokens), 1),
        "tokenMax": max(tokens),
        "chunksPerPage": dict(sorted(per_page.items())),
        "tinyChunks": sum(1 for t in tokens if t < 40),
        "duplicateChunks": len(chunks) - len({c.content for c in chunks}),
    }


@router.get("/{document_id}/pages", summary="파싱 결과 확인 (디버깅용, 매번 재파싱)")
def get_pages(
    document_id: str,
    user_id: UserId,
    page: int | None = Query(None, ge=1, description="이 페이지만 전체 텍스트로"),
    clean: bool = Query(False, description="true 면 전처리 적용 후 텍스트"),
):
    doc = owned_document(document_id, user_id)
    try:
        page_count, pages = parser.parse_pdf(storage.resolve(doc.storage_name), document_id)
    except PdfParseError as e:
        raise HTTPException(422, str(e)) from e

    scanned = parser.is_scanned(pages)
    if clean:
        pages = preprocess.preprocess(pages)

    if page is not None:
        sel = [p for p in pages if p.page_number == page]
        if not sel:
            raise HTTPException(404, f"페이지 범위 밖: 1~{page_count}")
        return {
            "documentId": document_id, "pageCount": page_count, "scanned": scanned, "clean": clean,
            "page": page, "chars": len(sel[0].text), "text": sel[0].text,
        }

    return {
        "documentId": document_id, "pageCount": page_count, "scanned": scanned, "clean": clean,
        "pages": [{"page": p.page_number, "chars": len(p.text), "preview": p.text[:200]} for p in pages],
    }
