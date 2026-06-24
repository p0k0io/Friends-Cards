from datetime import datetime
from uuid import UUID;
from pydantic import BaseModel;


class RoomPlayer(BaseModel):
    id: UUID
    room_id: UUID
    user_id: UUID
    seat_number: int
    status: str
    joined_at: datetime