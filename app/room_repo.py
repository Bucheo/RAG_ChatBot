"""채팅방 저장소 — data/rooms/{room_id}.json"""
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

from pydantic import BaseModel, Field

from app import document_repo
from app.config import settings

logger = logging.getLogger(__name__)


class Room(BaseModel):
    id: str
    name: str
    owner_id: Optional[str] = None      # 방을 만든 사용자
    group_id: Optional[str] = None      # 그룹에 올린 방이면 그 그룹
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


def _room_dir():
    settings.ensure_dirs()
    d = settings.data_dir / "rooms"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _path(room_id: str):
    return _room_dir() / f"{room_id}.json"


def new_id() -> str:
    return str(uuid.uuid4())


def save(room: Room) -> None:
    target = _path(room.id)
    temp = target.with_name(target.name + ".part")
    temp.write_text(room.model_dump_json(indent=2), encoding="utf-8")
    temp.replace(target)


def load(room_id: str) -> Optional[Room]:
    p = _path(room_id)
    if not p.exists():
        return None
    return Room.model_validate_json(p.read_text(encoding="utf-8"))


def list_all() -> list[Room]:
    rooms: list[Room] = []
    for p in _room_dir().glob("*.json"):
        try:
            rooms.append(Room.model_validate_json(p.read_text(encoding="utf-8")))
        except Exception:  # noqa: BLE001
            logger.warning("깨진 방 파일 무시: %s", p.name)
    return sorted(rooms, key=lambda r: r.created_at, reverse=True)


def delete(room_id: str) -> None:
    _path(room_id).unlink(missing_ok=True)


def document_ids(room_id: str) -> list[str]:
    return [d.document_id for d in document_repo.list_all() if d.room_id == room_id]


def document_count(room_id: str) -> int:
    return len(document_ids(room_id))
