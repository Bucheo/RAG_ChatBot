import logging
from datetime import datetime

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app import chat_repo, document_repo, room_repo, chunk_repo, storage, vector_store
from app.auth import UserId, can_manage, document_response, owned_room, require_group
from app.schemas import ChatMessage, DocumentResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/rooms", tags=["rooms"])


class RoomCreate(BaseModel):
    name: str
    groupId: str | None = None     # 그룹에 올릴 때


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


@router.post("", status_code=201, response_model=RoomResponse, summary="채팅방 생성")
def create_room(body: RoomCreate, user_id: UserId):
    name = (body.name or "").strip()
    if not name:
        raise HTTPException(400, "방 이름이 비어 있습니다.")
    if body.groupId:
        require_group(body.groupId, user_id)
    room = room_repo.Room(id=room_repo.new_id(), name=name, owner_id=user_id, group_id=body.groupId)
    room_repo.save(room)
    logger.info("방 생성: %s (%s)", name, room.id)
    return RoomResponse.from_room(room, 0)


@router.get("", response_model=list[RoomResponse], summary="채팅방 목록")
def list_rooms(user_id: UserId):
    return [RoomResponse.from_room(r) for r in room_repo.list_all() if r.owner_id == user_id and r.group_id is None]


@router.get("/{room_id}", response_model=RoomResponse, summary="채팅방 하나")
def get_room(room_id: str, user_id: UserId):
    return RoomResponse.from_room(owned_room(room_id, user_id))


@router.get("/{room_id}/documents", response_model=list[DocumentResponse],
            summary="방에 속한 문서 목록")
def room_documents(room_id: str, user_id: UserId):
    owned_room(room_id, user_id)
    return [document_response(d, user_id)
            for d in document_repo.list_all() if d.room_id == room_id]


@router.get("/{room_id}/messages", response_model=list[ChatMessage], summary="방의 대화 내역")
def room_messages(room_id: str, user_id: UserId):
    owned_room(room_id, user_id)
    return chat_repo.load(room_id)


def purge_room(room_id: str) -> None:
    """방과 그 안의 데이터시트·대화를 모두 지운다. 권한 확인은 부르는 쪽에서 한다."""
    for doc_id in room_repo.document_ids(room_id):
        doc = document_repo.load(doc_id)
        vector_store.delete_document(doc_id)   # ① 검색에서 즉시 사라진다
        chunk_repo.delete(doc_id)              # ② 청크 JSON
        if doc is not None:
            storage.delete(doc.storage_name)   # ③ 원본 PDF
        document_repo.delete(doc_id)           # ④ 메타 — 마지막에 지워야 위에서 room_id 를 쓸 수 있다

    chat_repo.delete(room_id)
    room_repo.delete(room_id)


@router.delete("/{room_id}", summary="채팅방 삭제 (cascade=true 면 데이터시트·벡터까지)")
def delete_room(
        room_id: str,
        user_id: UserId,
        cascade: bool = Query(False, description="true 면 방의 데이터시트·청크·벡터·PDF 까지 함께 삭제"),
):
    """방을 지운다. 기본은 '빈 방만'.

    cascade=false : 문서가 하나라도 있으면 409. 확인 없이 데이터시트를 통째로 잃는 것을 막는다.
    cascade=true  : 문서 → 벡터 → 청크 → PDF → 메타 순으로 지우고 마지막에 방을 지운다.

    순서가 중요하다. 방을 먼저 지우면 room_repo.document_ids() 가 빈 목록이 되어
    문서·벡터가 혼자 남는다(방은 없는데 디스크와 Chroma 에는 남는 상태).
    응답에 삭제 건수를 담기 위해 204 대신 200 + 본문을 쓴다.
    """
    if not can_manage(owned_room(room_id, user_id), user_id):
        raise HTTPException(403, "올린 사람이나 그룹을 만든 사람만 삭제할 수 있습니다.")
    doc_ids = room_repo.document_ids(room_id)

    if doc_ids and not cascade:
        raise HTTPException(
            409,
            f"이 방에는 데이터시트가 {len(doc_ids)}건 있습니다. "
            f"함께 삭제하려면 cascade=true 로 다시 요청하세요.",
        )

    purge_room(room_id)
    logger.info("방 삭제: %s (문서 %d건 동반 삭제, cascade=%s)", room_id, len(doc_ids), cascade)
    return {"roomId": room_id, "deletedDocuments": len(doc_ids)}

