from app.repositories.game_respoistory import get_active_games

async def list_games():
    return await get_active_games()