from app.db.db import *
from uuid import UUID

def insert_host_player(room_id:UUID, user_id:UUID):
    sql = """
        INSERT INTO room_players (room_id, user_id, seat_number, status)
        VALUES (%s, %s, (SELECT COALESCE(MAX(seat_number), 0) + 1 FROM room_players WHERE room_id = %s), 'joined')
        RETURNING id, room_id, user_id, seat_number, status, joined_at
    """
    params = (str(room_id), str(user_id), str(room_id))
    return insert_and_return_id(sql, params)

def insert_guest_player(code:str, user_id:UUID):
    sql = """
        INSERT INTO room_players (room_id, user_id, seat_number, status)
        VALUES ((SELECT id FROM rooms WHERE code = %s), %s, (SELECT COALESCE(MAX(seat_number), 0) + 1 FROM room_players WHERE room_id = (SELECT id FROM rooms WHERE code = %s)), 'joined')
        RETURNING id, room_id, user_id, seat_number, status, joined_at
    """
    params = (code, str(user_id), code)
    return insert_and_return_id(sql, params)

def get_room_players(room_id: UUID):
    sql = """
        SELECT id, room_id, user_id, seat_number, status, joined_at
        FROM room_players
        WHERE room_id = %s
        ORDER BY seat_number
    """
    return fetch_all(sql, (str(room_id),))


