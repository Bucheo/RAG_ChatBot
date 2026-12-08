import logging
from datetime import datetime

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app import document_repo, room_repo
from app.schemas import DocumentResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/rooms", tags=["rooms"])


class RoomCreate(BaseModel):
    name: str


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


def _get_or_404(room_id: str) -> room_repo.Room:
    room = room_repo.load(room_id)
    if room is None:
        raise HTTPException(404, "채팅방을 찾을 수 없습니다.")
    return room


@router.post("", status_code=201, response_model=RoomResponse, summary="채팅방 생성")
def create_room(body: RoomCreate):
    name = (body.name or "").strip()
    if not name:
        raise HTTPException(400, "방 이름이 비어 있습니다.")
    room = room_repo.Room(id=room_repo.new_id(), name=name)
    room_repo.save(room)
    logger.info("방 생성: %s (%s)", name, room.id)
    return RoomResponse.from_room(room, 0)


@router.get("", response_model=list[RoomResponse], summary="채팅방 목록")
def list_rooms():
    return [RoomResponse.from_room(r) for r in room_repo.list_all()]


@router.get("/{room_id}", response_model=RoomResponse, summary="채팅방 하나")
def get_room(room_id: str):
    return RoomResponse.from_room(_get_or_404(room_id))


@router.get("/{room_id}/documents", response_model=list[DocumentResponse],
            summary="방에 속한 문서 목록")
def room_documents(room_id: str):
    _get_or_404(room_id)
    return [DocumentResponse.from_meta(d)
            for d in document_repo.list_all() if d.room_id == room_id]


@router.delete("/{room_id}", status_code=204, summary="채팅방 삭제 (문서는 남김)")
def delete_room(room_id: str):
    _get_or_404(room_id)
    room_repo.delete(room_id)
    logger.info("방 삭제: %s", room_id)
