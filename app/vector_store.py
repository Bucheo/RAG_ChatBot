"""Chroma 저장·검색 계층.

역할 분담
  data/chunks/{id}.json  : 무엇을 저장했는지의 '기록' (사람이 읽고 검증하는 원본)
  data/chroma/           : 질문과 가까운 청크를 빨리 찾기 위한 '색인'

둘을 따로 두는 이유: 청킹 파라미터를 바꿔가며 비교하려면 색인만 지우고 다시 만들면 되고,
색인이 깨져도 청크 JSON 은 남아 있기 때문이다.

임베딩은 collection 의 embedding_function 에 맡기지 않고 이 모듈이 직접 계산해 넘긴다.
  ① 어떤 모델로 만든 벡터인지 코드에 그대로 드러난다
  ② 테스트에서 임베딩 함수만 바꿔 끼울 수 있다(키 없이 배선 확인)
"""
import logging

import chromadb

from app import chunk_repo
from app.config import settings
from app.embedding import embed_query, embed_texts
from app.ingestion.models import DocumentChunk

logger = logging.getLogger(__name__)

_client: chromadb.ClientAPI | None = None

# Chroma 는 cosine 거리를 쓴다: distance = 1 - cos(θ)  (0에 가까울수록 유사)
#   같은 문장 0.0 / 같은 주제 0.3~0.5 / 무관 0.8~1.1


def _collection():
    """컬렉션 핸들. 없으면 만든다(앱 재시작마다 불러도 안전)."""
    global _client
    settings.ensure_dirs()
    if _client is None:
        _client = chromadb.PersistentClient(path=str(settings.chroma_dir))
    return _client.get_or_create_collection(
        name=settings.collection_name,
        metadata={"hnsw:space": "cosine"},
        embedding_function=None,      # 임베딩은 우리가 직접 넣는다
    )


def index_chunks(document_id: str, chunks: list[DocumentChunk] | None = None) -> int:
    """문서 하나의 청크를 전부 색인한다. 재색인 시 이전 벡터는 지우고 넣는다(upsert).

    문서 단위로 지우는 이유: 청킹 설정이 바뀌면 청크 개수와 id 가 달라진다.
    upsert 만 하면 줄어든 청크의 옛 벡터가 유령으로 남아 검색에 섞인다.
    """
    if chunks is None:
        chunks = chunk_repo.load(document_id) or []

    if not chunks:
        logger.warning("[%s] 색인할 청크가 없습니다", document_id)
        return 0

    col = _collection()
    col.delete(where={"document_id": document_id})

    batch = max(1, settings.embedding_batch)
    indexed = 0

    for start in range(0, len(chunks), batch):
        window = chunks[start:start + batch]
        vectors = embed_texts([c.content for c in window])

        col.upsert(
            ids=[c.chunk_id for c in window],       # 결정론적 id → 재처리해도 중복 없음
            embeddings=vectors,
            documents=[c.content for c in window],
            metadatas=[{
                "chunk_id": c.chunk_id,
                "document_id": c.document_id,
                "page": int(c.page_number),         # 출처 페이지. 반드시 정수로
                "chunk_index": int(c.chunk_index),
                "token_count": int(c.token_count),
            } for c in window],
        )
        indexed += len(window)

    logger.info("[%s] 벡터 색인: %d개", document_id, indexed)
    return indexed


def search(
        question: str,
        top_k: int | None = None,
        document_ids: list[str] | None = None,
        max_distance: float | None = None,
) -> list[dict]:
    """질문과 가까운 청크를 돌려준다. ai.py 가 기대하는 규격({"text", "page"})을 포함한다.

    document_id 를 주면 그 문서 안에서만 찾는다(문서가 여러 개일 때 문맥 오염 방지).
    max_distance 를 넘는 결과는 버린다 — 무관한 청크가 프롬프트에 섞이는 것을 막는 1차 방어선.
    """
    top_k = settings.top_k if top_k is None else top_k
    max_distance = settings.max_distance if max_distance is None else max_distance

    question = (question or "").strip()
    if not question:
        return []

    col = _collection()
    if col.count() == 0:
        return []

    if document_ids is not None and len(document_ids) == 0:
        return[]

    where = {"document_id": {"$in": list(document_ids)}} if document_ids else None

    try:
        res = col.query(
            query_embeddings=[embed_query(question)],
            n_results=top_k,
            where=where,
            include=["documents", "metadatas", "distances"],
        )
    except Exception as e:  # noqa: BLE001
        logger.exception("벡터 검색 실패")
        raise

    docs = (res.get("documents") or [[]])[0]
    metas = (res.get("metadatas") or [[]])[0]
    dists = (res.get("distances") or [[]])[0]

    hits: list[dict] = []
    for text, meta, dist in zip(docs, metas, dists):
        if text is None or meta is None:
            continue
        if max_distance is not None and dist > max_distance:
            continue
        hits.append({
            "text": text,
            "page": int(meta["page"]),                 # ai.py 는 정수를 기대한다
            "chunk_id": meta.get("chunk_id", ""),
            "document_id": meta.get("document_id", ""),
            "score": round(1.0 - float(dist), 4),       # 유사도(1에 가까울수록 좋음)
            "distance": round(float(dist), 4),          # 컷 기준을 조정할 때 보는 값
        })

    logger.info("검색 '%s' → %d/%d건 (distance 컷 %.2f)", question, len(hits), len(dists), max_distance)
    return hits


def delete_document(document_id: str) -> None:
    """문서 삭제 시 벡터도 함께 제거. 남겨두면 삭제된 문서의 내용이 답변에 인용된다."""
    try:
        _collection().delete(where={"document_id": document_id})
    except Exception:  # noqa: BLE001
        logger.warning("[%s] 벡터 삭제 실패", document_id)


def stats() -> dict:
    col = _collection()
    return {"collection": settings.collection_name, "vectors": col.count()}
