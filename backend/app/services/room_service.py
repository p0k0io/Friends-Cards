from app.repositories.room_repository import create_room

async def create_room_service(user_id, game_type_id):
    # Call the repository function to create a room
    room = create_room(user_id, game_type_id)
    return room