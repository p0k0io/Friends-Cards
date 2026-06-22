from app.repositories.game_repository import get_active_games

async def list_games():
    return await get_active_games()