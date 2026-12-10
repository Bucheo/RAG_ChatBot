"""로그인 확인 + 접근 권한 검사.

로그인/세션은 Express 인증 서버(frontend/server/index.js)가 관리한다.
FastAPI 는 브라우저가 보낸 세션 쿠키를 인증 서버에 넘겨 누구인지 확인만 한다.
(토큰 시크릿을 두 곳에서 따로 관리하지 않아도 된다)

권한은 채팅방 단위다. 개인 방은 만든 사람만, 그룹 방은 그룹 멤버 모두가 볼 수 있다.
문서는 자기가 속한 방의 권한을 따라간다.
볼 수 없는 것은 403 이 아니라 404 로 답한다. 존재 여부도 알려주지 않기 위해서다.
"""
import json
import logging
import urllib.error
import urllib.request
from typing import Annotated, Optional

from fastapi import Cookie, Depends, HTTPException
from pydantic import BaseModel

from app import document_repo, group_repo, room_repo
from app.config import settings
from app.models import DocumentMeta
from app.schemas import DocumentResponse

logger = logging.getLogger(__name__)

AUTH_UNAVAILABLE = "인증 서버에 연결할 수 없습니다. frontend 에서 npm run dev 가 실행 중인지 확인하세요."


class User(BaseModel):
    id: str
    email: str
    nickname: str


def current_user(session: Optional[str] = Cookie(None)) -> User:
    """로그인한 사용자. 로그인하지 않았으면 401."""
    if not session:
        raise HTTPException(401, "로그인이 필요합니다.")

    try:
        request = urllib.request.Request(
            f"{settings.auth_url}/api/auth/me",
            headers={"Cookie": f"session={session}"},
        )
        with urllib.request.urlopen(request, timeout=5) as res:
            return User.model_validate(json.load(res)["user"])
    except urllib.error.HTTPError as e:
        if e.code == 401:
            raise HTTPException(401, "로그인이 필요합니다.") from e
        logger.error("인증 서버 오류: %s", e)
        raise HTTPException(503, AUTH_UNAVAILABLE) from e
    except (OSError, ValueError, KeyError) as e:
        logger.error("인증 서버 확인 실패: %s", e)
        raise HTTPException(503, AUTH_UNAVAILABLE) from e


CurrentUser = Annotated[User, Depends(current_user)]


def current_user_id(user: CurrentUser) -> str:
    return user.id


UserId = Annotated[str, Depends(current_user_id)]


def can_view(room: room_repo.Room, user_id: str) -> bool:
    if room.group_id:
        group = group_repo.load(room.group_id)
        return group is not None and group.has_member(user_id)
    return room.owner_id == user_id


def can_manage(room: room_repo.Room, user_id: str) -> bool:
    """삭제·이동 권한. 그룹 방은 올린 사람과 그룹을 만든 사람만."""
    if not can_view(room, user_id):
        return False
    if room.owner_id == user_id:
        return True
    group = group_repo.load(room.group_id) if room.group_id else None
    return group is not None and group.owner_id == user_id


def owned_room(room_id: str, user_id: str) -> room_repo.Room:
    """볼 수 있는 방. 아니면 404."""
    room = room_repo.load(room_id)
    if room is None or not can_view(room, user_id):
        raise HTTPException(404, "채팅방을 찾을 수 없습니다.")
    return room


def require_group(group_id: str, user_id: str) -> None:
    group = group_repo.load(group_id)
    if group is None or not group.has_member(user_id):
        raise HTTPException(404, "그룹을 찾을 수 없습니다.")


def room_ids_in(user_id: str, group_id: Optional[str] = None) -> set[str]:
    """목록 한 곳에 들어가는 방들. group_id 가 없으면 내 개인 방."""
    if group_id:
        require_group(group_id, user_id)
        return {r.id for r in room_repo.list_all() if r.group_id == group_id}
    return {r.id for r in room_repo.list_all() if r.group_id is None and r.owner_id == user_id}


def owned_document(document_id: str, user_id: str) -> DocumentMeta:
    """볼 수 있는 문서. 아니면 404."""
    doc = document_repo.load(document_id)
    room = room_repo.load(doc.room_id) if doc and doc.room_id else None
    if doc is None or room is None or not can_view(room, user_id):
        raise HTTPException(404, "문서를 찾을 수 없습니다.")
    return doc


def document_response(doc: DocumentMeta, user_id: str) -> DocumentResponse:
    """보는 사람에 따라 달라지는 값(즐겨찾기, 삭제 권한)을 채운 응답."""
    res = DocumentResponse.from_meta(doc)
    room = room_repo.load(doc.room_id) if doc.room_id else None
    if room and room.group_id:
        res.favorite = user_id in doc.favorited_by
        res.canDelete = can_manage(room, user_id)
    return res
