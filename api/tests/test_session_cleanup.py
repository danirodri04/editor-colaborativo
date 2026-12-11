"""Limpieza periódica de sesiones vencidas (paso 5.7.2). No toca la base: la limpieza es falsa."""

import asyncio

import main


def test_cleanup_runs_repeatedly_and_survives_errors(monkeypatch):
    calls = []

    def fake_delete():
        calls.append(1)
        if len(calls) == 2:
            raise RuntimeError("la base no responde")  # una vuelta falla: la tarea sigue
        return 0

    monkeypatch.setattr(main, "delete_expired_sessions", fake_delete)

    async def run_for_a_moment():
        task = asyncio.create_task(main.clean_expired_sessions_forever(0.01))
        await asyncio.sleep(0.1)
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass

    asyncio.run(run_for_a_moment())
    assert len(calls) >= 3
