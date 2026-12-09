import logging
from datetime import datetime

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app import document_repo, room_repo, chunk_repo, storage, vector_store
from app.schemas import DocumentResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/rooms", tags=["rooms"])


class RoomCreate(BaseModel):
    name: str


class RoomResponse(BaseModel):
    id: str
    name: str
    documentCount: int
    createdAt: datetime

    @classmethod
    def from_room(cls, r: room_repo.Room, count: int | None = None) -> "RoomResponse":
        return cls(
            id=r.id,
            name=r.name,
            documentCount=room_repo.document_count(r.id) if count is None else count,
            createdAt=r.created_at,
        )


def _get_or_404(room_id: str) -> room_repo.Room:
    room = room_repo.load(room_id)
    if room is None:
        raise HTTPException(404, "채팅방을 찾을 수 없습니다.")
    return room


@router.post("", status_code=201, response_model=RoomResponse, summary="채팅방 생성")
def create_room(body: RoomCreate):
    name = (body.name or "").strip()
    if not name:
        raise HTTPException(400, "방 이름이 비어 있습니다.")
    room = room_repo.Room(id=room_repo.new_id(), name=name)
    room_repo.save(room)
    logger.info("방 생성: %s (%s)", name, room.id)
    return RoomResponse.from_room(room, 0)


@router.get("", response_model=list[RoomResponse], summary="채팅방 목록")
def list_rooms():
    return [RoomResponse.from_room(r) for r in room_repo.list_all()]


@router.get("/{room_id}", response_model=RoomResponse, summary="채팅방 하나")
def get_room(room_id: str):
    return RoomResponse.from_room(_get_or_404(room_id))


@router.get("/{room_id}/documents", response_model=list[DocumentResponse],
            summary="방에 속한 문서 목록")
def room_documents(room_id: str):
    _get_or_404(room_id)
    return [DocumentResponse.from_meta(d)
            for d in document_repo.list_all() if d.room_id == room_id]


@router.delete("/{room_id}", summary="채팅방 삭제 (cascade=true 면 데이터시트·벡터까지)")
def delete_room(
        room_id: str,
        cascade: bool = Query(False, description="true 면 방의 데이터시트·청크·벡터·PDF 까지 함께 삭제"),
):
    """방을 지운다. 기본은 '빈 방만'.

    cascade=false : 문서가 하나라도 있으면 409. 확인 없이 데이터시트를 통째로 잃는 것을 막는다.
    cascade=true  : 문서 → 벡터 → 청크 → PDF → 메타 순으로 지우고 마지막에 방을 지운다.

    순서가 중요하다. 방을 먼저 지우면 room_repo.document_ids() 가 빈 목록이 되어
    문서·벡터가 혼자 남는다(방은 없는데 디스크와 Chroma 에는 남는 상태).
    응답에 삭제 건수를 담기 위해 204 대신 200 + 본문을 쓴다.
    """
    _get_or_404(room_id)
    doc_ids = room_repo.document_ids(room_id)

    if doc_ids and not cascade:
        raise HTTPException(
            409,
            f"이 방에는 데이터시트가 {len(doc_ids)}건 있습니다. "
            f"함께 삭제하려면 cascade=true 로 다시 요청하세요.",
        )

    for doc_id in doc_ids:
        doc = document_repo.load(doc_id)
        vector_store.delete_document(doc_id)   # ① 검색에서 즉시 사라진다
        chunk_repo.delete(doc_id)              # ② 청크 JSON
        if doc is not None:
            storage.delete(doc.storage_name)   # ③ 원본 PDF
        document_repo.delete(doc_id)           # ④ 메타 — 마지막에 지워야 위에서 room_id 를 쓸 수 있다

    room_repo.delete(room_id)
    logger.info("방 삭제: %s (문서 %d건 동반 삭제, cascade=%s)", room_id, len(doc_ids), cascade)
    return {"roomId": room_id, "deletedDocuments": len(doc_ids)}

