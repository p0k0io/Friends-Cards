from uuid import UUID
from pydantic import BaseModel

class GameTypeResponse(BaseModel):
    id: UUID
    name:str
    slug: str
    min_players: int
    max_players: int