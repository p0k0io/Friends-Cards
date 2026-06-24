from app.db.db import fetch_all, fetch_one, execute, insert_and_return_id
from uuid import UUID
from app.repositories.room_players_repository import insert_host_player
import random
import string

from app.repositories.room_players_repository import insert_host_player

def validate_user_rooms(user_id: UUID):
    sql = """
        DELETE FROM rooms
        WHERE host_user_id = %s
        AND status = 'waiting'
    """
    execute(sql, (str(user_id),))

def generate_room_code(length: int = 5) -> str:
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=length))




def generate_unique_room_code(fetch_one):
    while True:
        code = generate_room_code()
        existing = fetch_one(
            "SELECT id FROM rooms WHERE code = %s",
            (code,)
        )
        if not existing:
            return code

def create_room(user_id: UUID, game_type_id: UUID):
    
    validate = validate_user_rooms(user_id);
    print(f"validate: {validate}")
    code = generate_unique_room_code(fetch_one)

    query = """
        INSERT INTO rooms (host_user_id, game_type_id, code, status, is_private, max_players)
        VALUES (%s, %s, %s, 'waiting', FALSE, 4)
        RETURNING id, host_user_id, game_type_id, code, status, is_private, max_players,created_at
    """

    params = (str(user_id), str(game_type_id), code)


    result =  insert_and_return_id(query, params)
    print(f"Room created with ID: {result['id']}, Code: {result['code']}")
    insert_host_player(result['id'], result['host_user_id'])
    return result