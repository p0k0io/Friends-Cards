from app.db.db import fetch_all

async def get_active_games():
    query = """
        SELECT
            id,
            name,
            slug,
            min_players,
            max_players
        FROM game_types
        WHERE is_active = TRUE
        ORDER BY name
    """

    return fetch_all(query)