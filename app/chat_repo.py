"""대화 내역 저장소 — data/chats/{room_id}.json

방 하나당 파일 하나. 그 방을 볼 수 있는 사람은 모두 같은 대화를 본다
(그룹 방은 질문한 사람의 이름이 함께 남는다). 방을 지우면 같이 지운다.
"""
import logging
import threading
import time
import uuid
from pathlib import Path
from typing import Optional

from pydantic import TypeAdapter

from app.config import settings
from app.schemas import ChatMessage, Citation

logger = logging.getLogger(__name__)

_messages = TypeAdapter(list[ChatMessage])
# 같은 방에 답변이 동시에 끝나면 한쪽이 덮어쓸 수 있어 읽기~쓰기를 묶는다
_lock = threading.Lock()


def _path(room_id: str) -> Path:
    d = settings.data_dir / "chats"
    d.mkdir(parents=True, exist_ok=True)
    return d / f"{room_id}.json"


def load(room_id: str) -> list[ChatMessage]:
    p = _path(room_id)
    if not p.exists():
        return []
    return _messages.validate_json(p.read_bytes())


def append_turn(room_id: str, question: str, asked_at: int,
                answer: str, citations: list[Citation],
                author_id: Optional[str] = None, author_name: Optional[str] = None) -> None:
    """질문과 답변 한 쌍을 덧붙인다."""
    turn = [
        ChatMessage(id=str(uuid.uuid4()), role="user", content=question, createdAt=asked_at,
                    authorId=author_id, authorName=author_name),
        ChatMessage(id=str(uuid.uuid4()), role="assistant", content=answer,
                    citations=citations, createdAt=now_ms()),
    ]
    with _lock:
        target = _path(room_id)
        temp = target.with_name(target.name + ".part")
        temp.write_bytes(_messages.dump_json(load(room_id) + turn, indent=2))
        temp.replace(target)


def delete(room_id: str) -> None:
    _path(room_id).unlink(missing_ok=True)


def now_ms() -> int:
    return int(time.time() * 1000)
