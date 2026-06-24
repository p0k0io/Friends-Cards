from app.repositories.room_players_repository import join_room

async def join_room_service(user_id, room_code):
    # Call the repository function to join a room
    room = await join_room(user_id, room_code)
    return room