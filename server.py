"""Liar's Bar - multiplayer server (FastAPI + WebSockets).

Run:  python server.py        (then open http://localhost:8000)
"""
import asyncio
import json
import os
import random
import secrets
import socket
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from game import Game, GameError

ROOT = Path(__file__).parent
REVEAL_SCALE = 1.0        # multiplies the length of the (slow) "Liar!" reveal; tests set it near 0
BOT_DELAY = (1.4, 2.6)    # bots "think" for a moment
ROOM_TTL = 600            # delete empty rooms after 10 minutes


class Room:
    def __init__(self, code):
        self.game = Game(code)
        self.conns = {}      # seat token -> WebSocket
        self.chat = []
        self.timer = None
        self.empty_since = None


rooms = {}


def new_code():
    while True:
        code = "".join(random.choices("ABCDEFGHJKLMNPQRSTUVWXYZ", k=4))
        if code not in rooms:
            return code


async def safe_send(ws, data):
    try:
        await ws.send_text(json.dumps(data))
    except Exception:
        pass


async def broadcast(room):
    g = room.game
    for seat in list(g.seats):
        ws = room.conns.get(seat.token)
        if ws is not None:
            state = g.public_state(seat)
            state["type"] = "state"
            state["chat"] = room.chat[-40:]
            await safe_send(ws, state)


def reveal_seconds(g):
    """Same timeline as static/timeline.js: flips, verdict, gun, shot, aftermath (+ a short pause)."""
    n = max(1, len((g.result or {}).get("cards", [])))
    flips_end = 1.6 + (n - 1) * 1.7 + 1.3
    fire = flips_end + .5 + 2.4 + 4.5
    return fire + 3.6 + .6


def schedule(room):
    """Queue whatever happens next without a human click: bot moves and round changes."""
    if room.timer:
        room.timer.cancel()
        room.timer = None
    g = room.game
    if g.phase == "reveal":
        room.timer = asyncio.create_task(delayed(room, reveal_seconds(g) * REVEAL_SCALE, g.advance))
    elif g.is_bot_turn():
        room.timer = asyncio.create_task(delayed(room, random.uniform(*BOT_DELAY), g.bot_act))


async def delayed(room, delay, fn):
    await asyncio.sleep(delay)
    room.timer = None  # so schedule() below doesn't cancel this very task
    try:
        fn()
    except GameError:
        pass
    await broadcast(room)
    schedule(room)


def clean_name(value):
    return " ".join(str(value or "").split())[:16]


def join_or_create(ws, msg):
    kind = msg.get("type")
    name = clean_name(msg.get("name"))
    if kind == "create":
        if not name:
            raise GameError("Enter your name first.")
        room = Room(new_code())
        rooms[room.game.code] = room
        seat = room.game.add_seat(name, token=secrets.token_hex(8))
    elif kind == "join":
        room = rooms.get(str(msg.get("code") or "").strip().upper())
        if room is None:
            raise GameError("Room not found. Check the code.")
        seat = room.game.find_token(msg.get("token"))
        if seat is None:
            if not name:
                raise GameError("Enter your name first.")
            seat = room.game.add_seat(name, token=secrets.token_hex(8))
        seat.connected = True
    else:
        raise GameError("Create or join a room first.")
    old = room.conns.get(seat.token)
    room.conns[seat.token] = ws
    room.empty_since = None
    if old is not None and old is not ws:
        asyncio.create_task(old.close())
    return room, seat


def handle_action(room, seat, msg):
    g = room.game
    kind = msg.get("type")
    is_host = g.host == seat.id
    if kind == "play":
        g.play(seat.id, msg.get("indexes") or [])
    elif kind == "call":
        g.call(seat.id)
    elif kind == "chat":
        text = " ".join(str(msg.get("text") or "").split())[:200]
        if text:
            room.chat.append({"name": seat.name, "text": text})
            room.chat = room.chat[-60:]
    elif kind in ("add_bot", "remove_bot", "start", "rematch"):
        if not is_host:
            raise GameError("Only the host can do that.")
        if kind == "add_bot":
            g.add_bot()
        elif kind == "remove_bot":
            target = g.seat(int(msg.get("id", -1)))
            if not target.is_bot:
                raise GameError("Only bots can be removed.")
            g.remove_seat(target.id)
        else:
            g.start()
    elif kind == "ping":
        pass
    else:
        raise GameError("Unknown action.")


def on_disconnect(room, seat, ws):
    if room.conns.get(seat.token) is ws:
        del room.conns[seat.token]
        seat.connected = False
        if room.game.phase == "lobby":
            room.game.remove_seat(seat.id)
    if not room.conns:
        room.empty_since = time.time()


@asynccontextmanager
async def lifespan(app):
    async def janitor():
        while True:
            await asyncio.sleep(60)
            now = time.time()
            for code, room in list(rooms.items()):
                if not room.conns and room.empty_since and now - room.empty_since > ROOM_TTL:
                    if room.timer:
                        room.timer.cancel()
                    rooms.pop(code, None)
    task = asyncio.create_task(janitor())
    yield
    task.cancel()


app = FastAPI(lifespan=lifespan)


@app.get("/")
async def index():
    return FileResponse(ROOT / "static" / "index.html")


@app.get("/health")
async def health():
    return JSONResponse({"ok": True, "rooms": len(rooms)})


app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    room = seat = None
    try:
        while True:
            try:
                msg = json.loads(await ws.receive_text())
            except ValueError:
                continue
            if not isinstance(msg, dict):
                continue
            try:
                if room is None:
                    room, seat = join_or_create(ws, msg)
                    await safe_send(ws, {"type": "joined", "code": room.game.code,
                                         "token": seat.token, "name": seat.name})
                elif msg.get("type") == "leave":
                    break
                else:
                    handle_action(room, seat, msg)
            except GameError as e:
                await safe_send(ws, {"type": "error", "message": str(e)})
                continue
            await broadcast(room)
            schedule(room)
    except WebSocketDisconnect:
        pass
    finally:
        if room is not None and seat is not None:
            on_disconnect(room, seat, ws)
            await broadcast(room)
            schedule(room)
        try:
            await ws.close()
        except Exception:
            pass


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "localhost"


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    print(f"\n  Liar's Bar is running!\n  You:     http://localhost:{port}\n"
          f"  Friends on your Wi-Fi: http://{lan_ip()}:{port}\n")
    uvicorn.run(app, host="0.0.0.0", port=port, log_level="warning")
