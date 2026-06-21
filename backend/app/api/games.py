from fastapi import APIRouter
from app.services.game_service import list_games
from app.schemas.game import GameTypeResponse

router = APIRouter(
    prefix="/games",
    tags=["Games"]
)



@router.get("/", response_model=list[GameTypeResponse])
async def get_games():
    return await list_games()