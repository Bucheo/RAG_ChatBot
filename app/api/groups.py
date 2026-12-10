"""그룹 API — 만들기 / 이메일 초대 / 알림에서 수락·거절 / 나가기·삭제."""
import logging
import re

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app import group_repo, room_repo
from app.api.rooms import purge_room
from app.auth import CurrentUser, User

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["groups"])

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class GroupCreate(BaseModel):
    name: str = Field(max_length=30)
    emails: list[str]


class InviteRequest(BaseModel):
    emails: list[str]


class MemberResponse(BaseModel):
    email: str
    nickname: str
    isOwner: bool


class GroupResponse(BaseModel):
    id: str
    name: str
    isOwner: bool
    members: list[MemberResponse]
    pendingEmails: list[str]          # 방장에게만 내려준다


class InviteResponse(BaseModel):
    groupId: str
    groupName: str
    inviterNickname: str


def _response(g: group_repo.Group, user_id: str) -> GroupResponse:
    is_owner = g.owner_id == user_id
    return GroupResponse(
        id=g.id,
        name=g.name,
        isOwner=is_owner,
        members=[MemberResponse(email=m.email, nickname=m.nickname, isOwner=m.id == g.owner_id)
                 for m in g.members],
        pendingEmails=g.invites if is_owner else [],
    )


def _with_invites(g: group_repo.Group, emails: list[str]) -> group_repo.Group:
    """이메일을 검사해 초대 목록에 더한다. 이미 멤버이거나 초대한 주소는 건너뛴다."""
    taken = {m.email.lower() for m in g.members} | set(g.invites)
    added: list[str] = []
    for raw in emails:
        email = raw.strip().lower()
        if not email:
            continue
        if not EMAIL.match(email):
            raise HTTPException(400, f"이메일 형식이 올바르지 않습니다: {raw}")
        if email not in taken:
            taken.add(email)
            added.append(email)

    if not added:
        raise HTTPException(400, "새로 초대할 이메일이 없습니다.")
    if len(g.members) - 1 + len(g.invites) + len(added) > group_repo.MAX_INVITEES:
        raise HTTPException(400, f"그룹에는 최대 {group_repo.MAX_INVITEES}명까지 초대할 수 있습니다.")
    return g.model_copy(update={"invites": g.invites + added})


@router.get("/groups", response_model=list[GroupResponse], summary="내가 속한 그룹")
def list_groups(user: CurrentUser):
    return [_response(g, user.id) for g in group_repo.list_all() if g.has_member(user.id)]


@router.post("/groups", status_code=201, response_model=GroupResponse, summary="그룹 만들고 초대")
def create_group(body: GroupCreate, user: CurrentUser):
    name = body.name.strip()
    if not name:
        raise HTTPException(400, "그룹 이름을 입력해 주세요.")
    owner = group_repo.Member(id=user.id, email=user.email, nickname=user.nickname)
    group = _with_invites(
        group_repo.Group(id=group_repo.new_id(), name=name, owner_id=user.id, members=[owner]),
        body.emails,
    )
    group_repo.save(group)
    logger.info("그룹 생성: %s (초대 %d명)", group.id, len(group.invites))
    return _response(group, user.id)


@router.post("/groups/{group_id}/invites", response_model=GroupResponse, summary="멤버 추가 초대 (방장)")
def invite(group_id: str, body: InviteRequest, user: CurrentUser):
    with group_repo.lock:
        group = group_repo.load(group_id)
        if group is None or not group.has_member(user.id):
            raise HTTPException(404, "그룹을 찾을 수 없습니다.")
        if group.owner_id != user.id:
            raise HTTPException(403, "그룹을 만든 사람만 초대할 수 있습니다.")
        group = _with_invites(group, body.emails)
        group_repo.save(group)
    return _response(group, user.id)


@router.post("/groups/{group_id}/leave", status_code=204, summary="그룹 나가기 (멤버)")
def leave(group_id: str, user: CurrentUser):
    """나가도 내가 올린 데이터시트는 그룹에 남는다."""
    with group_repo.lock:
        group = group_repo.load(group_id)
        if group is None or not group.has_member(user.id):
            raise HTTPException(404, "그룹을 찾을 수 없습니다.")
        if group.owner_id == user.id:
            raise HTTPException(400, "그룹을 만든 사람은 나갈 수 없습니다. 그룹을 삭제해 주세요.")
        members = [m for m in group.members if m.id != user.id]
        group_repo.save(group.model_copy(update={"members": members}))
    logger.info("그룹 나감: %s", group_id)


@router.delete("/groups/{group_id}", status_code=204, summary="그룹 삭제 (방장)")
def delete_group(group_id: str, user: CurrentUser):
    """그룹의 데이터시트와 대화까지 모두 지운다."""
    with group_repo.lock:
        group = group_repo.load(group_id)
        if group is None or not group.has_member(user.id):
            raise HTTPException(404, "그룹을 찾을 수 없습니다.")
        if group.owner_id != user.id:
            raise HTTPException(403, "그룹을 만든 사람만 삭제할 수 있습니다.")
        rooms = [r.id for r in room_repo.list_all() if r.group_id == group_id]
        for room_id in rooms:
            purge_room(room_id)
        group_repo.delete(group_id)
    logger.info("그룹 삭제: %s (방 %d개)", group_id, len(rooms))


@router.get("/invites", response_model=list[InviteResponse], summary="나에게 온 초대 (알림)")
def my_invites(user: CurrentUser):
    result = []
    for g in group_repo.list_all():
        if user.email.lower() in g.invites:
            owner = next((m for m in g.members if m.id == g.owner_id), None)
            result.append(InviteResponse(groupId=g.id, groupName=g.name,
                                         inviterNickname=owner.nickname if owner else ""))
    return result


def _take_invite(group_id: str, user: User) -> group_repo.Group:
    """내 초대를 목록에서 뺀 그룹을 돌려준다. lock 안에서 부른다."""
    group = group_repo.load(group_id)
    email = user.email.lower()
    if group is None or email not in group.invites:
        raise HTTPException(404, "초대를 찾을 수 없습니다.")
    return group.model_copy(update={"invites": [e for e in group.invites if e != email]})


@router.post("/invites/{group_id}/accept", response_model=GroupResponse, summary="초대 수락")
def accept(group_id: str, user: CurrentUser):
    with group_repo.lock:
        group = _take_invite(group_id, user)
        if not group.has_member(user.id):
            member = group_repo.Member(id=user.id, email=user.email, nickname=user.nickname)
            group = group.model_copy(update={"members": group.members + [member]})
        group_repo.save(group)
    return _response(group, user.id)


@router.post("/invites/{group_id}/decline", status_code=204, summary="초대 거절")
def decline(group_id: str, user: CurrentUser):
    with group_repo.lock:
        group_repo.save(_take_invite(group_id, user))
