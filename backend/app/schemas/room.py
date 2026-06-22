from datetime import datetime
from uuid import UUID;
from pydantic import BaseModel;


class Room(BaseModel):
    id: UUID
    game_type_id: UUID
    host_user_id: UUID
    code: str
    status: str
    is_private: bool
    max_players: int
    created_at: datetime
