"""청크/질문 텍스트 -> 벡터

Gemini 임베딩

모델 바꿀 때는 data/chroma 지우고 전체 재색인 해야함
"""

import logging
import time
from functools import lru_cache

from google import genai
from google.genai import types

from app.config import settings

logger = logging.getLogger(__name__)

CHUNK_TASK = "RETRIEVAL_DOCUMENT"
QUERY_TASK = "RETRIEVAL_QUERY"

MAX_RETRIES = 3
RETRY_SLEEP = 2

class EmbeddingError(Exception):
    """임베딩 호출 실패. FAILED"""

def _provider() -> str:
    return (settings.embedding_provider or "gemini").strip().lower()

@lru_cache(maxsize=1)
def _gemini_client() -> genai.Client:
    if not settings.gemini_api_key:
        raise EmbeddingError(
            "GEMINI_API_KEY 가 없습니다. .env 에 넣어 주세요. "
            "(답변 생성과 임베딩이 같은 키를 씁니다)"
        )
    return genai.Client(api_key=settings.gemini_api_key)

def _gemini_batch(texts: list[str], task_type: str) -> list[list[float]]:
    resp = _gemini_client().models.embed_content(
        model=settings.embedding_model,
        contents=texts,
        config=types.EmbedContentConfig(task_type=task_type),
    )
    return [list(e.values) for e in resp.embeddings]

def _embed(texts: list[str], task_type: str) -> list[list[float]]:
    if not texts:
        return []

    provider = _provider()
    if provider == "gemini":
        call = _gemini_batch
    elif provider == "openai":
        call = _openai_batch
    else:
        raise EmbeddingError(f"알 수 없는 EMBEDDING_PROVIDER: {provider} (gemini | openai)")

    batch = max(1, settings.embedding_batch)
    out: list[list[float]] = []

    for start in range(0, len(texts), batch):
        window = texts[start:start + batch]
        vectors = None

        for attempt in range(MAX_RETRIES):
            try:
                vectors = call(window, task_type)
                break
            except Exception as e:  # noqa: BLE001
                message = str(e)
                retryable = "429" in message or "RESOURCE_EXHAUSTED" in message
                if attempt == MAX_RETRIES - 1 or not retryable:
                    raise EmbeddingError(
                        f"임베딩 호출 실패 ({provider}, {settings.embedding_model}): "
                        f"{type(e).__name__}: {message[:300]}"
                    ) from e
                wait = RETRY_SLEEP * (2 ** attempt)
                logger.warning("임베딩 한도 초과, %d초 후 재시도 (%d/%d)", wait, attempt + 1, MAX_RETRIES)
                time.sleep(wait)

        if vectors is None:
            raise EmbeddingError("임베딩 결과를 받지 못했습니다.")

        out.extend(vectors)

    if out and len({len(v) for v in out}) > 1:
        raise EmbeddingError("같은 요청에서 차원이 다른 벡터가 섞였습니다. 모델 설정을 확인하세요.")

    return out

def embed_texts(texts: list[str]) -> list[list[float]]:
    """색인용. 문서 청크는 RETRIEVAL_DOCUMENT 로 임베딩한다."""
    return _embed(texts, CHUNK_TASK)

def embed_query(question: str) -> list[float]:
    """검색용. 질문은 RETRIEVAL_QUERY 로 임베딩한다(문서와 같은 모델)."""
    vectors = _embed([question], QUERY_TASK)
    return vectors[0]

# ---------------------------------------------------------------
# 테스트
# ---------------------------------------------------------------
if __name__ == "__main__":
    v = embed_texts(["Operating voltage: 3.3V to 6V."])
    print("개수:", len(v), "차원:", len(v[0]))
    print("앞 5개:", [round(x,4) for x in v [0][:5]])

    a, b = embed_texts([
        "Operating voltage: 3.3V to 6V.",
        "Humidity accuracy is 2 percent RH.",
    ])
    print("두 문장 벡터가 다른가?", a[:3] != b[:3])
    print("전압 벡터 앞 3개:", [round(x, 4) for x in a[:3]])
    print("습도 벡터 앞 3개:", [round(x, 4) for x in b[:3]])