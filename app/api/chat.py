"""검색 API — 11주차 범위. 방 하나 = 데이터시트 하나."""
import logging
import ai

from fastapi import APIRouter, HTTPException, Query

from app import chat_repo, document_repo, room_repo, vector_store
from app.auth import CurrentUser, UserId, owned_room
from app.embedding import EmbeddingError
from app.config import settings
from app.schemas import ChatRequest, ChatResponse, Citation

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["chat"])

NO_INFO = "제공된 데이터시트에는 해당 정보가 없습니다."


def _doc_name(document_id: str) -> str:
    doc = document_repo.load(document_id) if document_id else None
    return doc.original_name if doc else ""


@router.get("/search", summary="유사도 검색 (LLM 호출 없음, 11주차)")
def search(
        user_id: UserId,
        q: str = Query(..., min_length=1, description="검색어"),
        roomId: str = Query(..., description="채팅방 id (필수). 방 하나에 데이터시트 하나"),
        topK: int = Query(5, ge=1, le=20),
        maxDistance: float | None = Query(None, ge=0.0, le=2.0,
                                          description="코사인 거리 상한. 낮출수록 엄격"),
):
    owned_room(roomId, user_id)
    ids = room_repo.document_ids(roomId)
    if not ids:
        return {
            "query": q, "roomId": roomId, "count": 0, "hits": [],
            "stats": vector_store.stats(),
            "message": f"방 {roomId} 에 문서가 없습니다.",
        }

    try:
        hits = vector_store.search(q, top_k=topK, document_ids=ids, max_distance=maxDistance)
    except EmbeddingError as e:
        raise HTTPException(503, str(e)) from e

    results = [{**h, "docName": _doc_name(h["document_id"])} for h in hits]
    logger.info("검색 '%s' → %d건 (room=%s, docs=%d)", q, len(results), roomId, len(ids))
    return {
        "query": q,
        "roomId": roomId,
        "documentId": ids[0] if len(ids) == 1 else None,
        "topK": topK,
        "maxDistance": maxDistance,
        "count": len(results),
        "hits": results,
        "stats": vector_store.stats(),
    }

"""응답 계층 - 12주차"""

@router.post("/chat", response_model=ChatResponse, summary="방 단위 데이터시트 질의응답")
def chat(req: ChatRequest, user: CurrentUser):
    question = (req.question or "").strip()
    if not question:
        raise HTTPException(400, "질문이 비어 있습니다.")
    if not req.roomId:
        raise HTTPException(400, "roomId 가 필요합니다.")

    room = owned_room(req.roomId, user.id)
    asked_at = chat_repo.now_ms()

    ids = room_repo.document_ids(req.roomId)
    if not ids:
        raise HTTPException(409, "이 방에는 데이터시트가 없습니다. 먼저 PDF를 업로드하세요.")

    # 1) 방 문서 안에서만 검색 (text / page 형식으로 돌아온다)
    try:
        hits = vector_store.search(
            question,
            top_k=settings.top_k,
            document_ids=ids,
            max_distance=settings.max_distance,
        )
    except EmbeddingError as e:
        raise HTTPException(503, str(e)) from e

    # 2) 생성 — ai.ask 는 {"text", "page"} 를 그대로 받는다
    result = ai.ask(question, hits)
    answers = result.get("answers", []) or []

    answer_text = "\n\n".join(a.get("answer", "") for a in answers if a.get("answer")).strip()
    if not answer_text:
        answer_text = NO_INFO

    # 3) 출처 — 모델이 실제 인용한 페이지를 사용하나, 없다는 답변이면 출처를 끊는다
    no_info = (not answers) or all(NO_INFO in (a.get("answer") or "") for a in answers)

    if no_info:
        used = []          # 근거 없는 출처를 붙이지 않는다
    else:
        cited = {s.get("page") for a in answers for s in (a.get("sources") or [])}
        # 모델이 출처를 빠뜨렸어도 답은 했으면 검색 상위 청크를 근거로 보여준다
        used = [h for h in hits if h["page"] in cited] or hits

    citations = [
        Citation(
            chunkId=h["chunk_id"],
            docName=_doc_name(h["document_id"]),
            page=h["page"],
            snippet=h["text"][:200],
            score=h["score"],
        )
        for h in used
    ]

    logger.info("질의 '%s' → 답변 %d자, 인용 %d건 (room=%s)",
                question, len(answer_text), len(citations), req.roomId)
    # 4) 대화 저장. 저장에 실패해도 만들어 둔 답변은 돌려준다
    try:
        author = (user.id, user.nickname) if room.group_id else (None, None)
        chat_repo.append_turn(req.roomId, question, asked_at, answer_text, citations, *author)
    except Exception:  # noqa: BLE001
        logger.exception("대화 저장 실패 (room=%s)", req.roomId)

    return ChatResponse(answer=answer_text, citations=citations)