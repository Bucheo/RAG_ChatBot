"""검색 API — 11주차 범위. 방 하나 = 데이터시트 하나."""
import logging

from fastapi import APIRouter, HTTPException, Query

from app import document_repo, room_repo, vector_store
from app.embedding import EmbeddingError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["search"])


def _doc_name(document_id: str) -> str:
    doc = document_repo.load(document_id) if document_id else None
    return doc.original_name if doc else ""


@router.get("/search", summary="유사도 검색 (LLM 호출 없음, 11주차)")
def search(
        q: str = Query(..., min_length=1, description="검색어"),
        roomId: str = Query(..., description="채팅방 id (필수). 방 하나에 데이터시트 하나"),
        topK: int = Query(5, ge=1, le=20),
        maxDistance: float | None = Query(None, ge=0.0, le=2.0,
                                          description="코사인 거리 상한. 낮출수록 엄격"),
):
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
