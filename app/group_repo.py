"""그룹 저장소 — data/groups/{group_id}.json

그룹의 데이터시트는 멤버 모두가 볼 수 있다.
초대는 이메일로 하고, 그 이메일로 로그인한 사용자가 수락하면 멤버가 된다.
"""
import logging
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from pydantic import BaseModel, Field

from app.config import settings

logger = logging.getLogger(__name__)

# 방장을 뺀 인원 상한 (수락한 멤버 + 응답을 기다리는 초대)
MAX_INVITEES = 15

# 여러 명이 동시에 수락해도 서로 덮어쓰지 않도록 읽기~쓰기를 묶는다
lock = threading.Lock()


class Member(BaseModel):
    id: str
    email: str
    nickname: str


class Group(BaseModel):
    id: str
    name: str
    owner_id: str
    members: list[Member]                     # 방장 포함
    invites: list[str] = []                   # 아직 응답하지 않은 이메일 (소문자)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    def has_member(self, user_id: str) -> bool:
        return any(m.id == user_id for m in self.members)


def _dir() -> Path:
    d = settings.data_dir / "groups"
    d.mkdir(parents=True, exist_ok=True)
    return d


def new_id() -> str:
    return str(uuid.uuid4())


def save(group: Group) -> None:
    target = _dir() / f"{group.id}.json"
    temp = target.with_name(target.name + ".part")
    temp.write_text(group.model_dump_json(indent=2), encoding="utf-8")
    temp.replace(target)


def load(group_id: str) -> Optional[Group]:
    # 경로 조작을 막기 위해 파일 이름으로 쓸 수 있는 id 만 받는다
    if not group_id or not group_id.replace("-", "").isalnum():
        return None
    p = _dir() / f"{group_id}.json"
    if not p.exists():
        return None
    return Group.model_validate_json(p.read_text(encoding="utf-8"))


def delete(group_id: str) -> None:
    (_dir() / f"{group_id}.json").unlink(missing_ok=True)


def list_all() -> list[Group]:
    groups: list[Group] = []
    for p in _dir().glob("*.json"):
        try:
            groups.append(Group.model_validate_json(p.read_text(encoding="utf-8")))
        except Exception:  # noqa: BLE001
            logger.warning("깨진 그룹 파일 무시: %s", p.name)
    return sorted(groups, key=lambda g: g.created_at)
