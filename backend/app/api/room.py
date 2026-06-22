from fastapi import APIRouter
from app.services.room_service import create_room_service
from app.schemas.room import Room

router = APIRouter(
    prefix="/rooms",
    tags=["Rooms"]
)


@router.post("/create", response_model=Room)
async def create_room_endpoint(
    user_id: str,
    game_type_id: str
):
    return await create_room_service(user_id, game_type_id)