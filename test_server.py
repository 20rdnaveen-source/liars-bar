"""Smoke test: two humans + bots play through the WebSocket API."""
import random, time
from fastapi.testclient import TestClient
import server
server.REVEAL_SECONDS = 0.05
server.BOT_DELAY = (0.01, 0.02)
from server import app

def drain(ws, until=None, n=200):
    last = None
    for _ in range(n):
        m = ws.receive_json()
        if m["type"] == "state":
            last = m
            if until and until(m):
                return m
        elif m["type"] == "error":
            return m
    return last

def test_full_game():
    with TestClient(app) as c:
        with c.websocket_connect("/ws") as a, c.websocket_connect("/ws") as b:
            a.send_json({"type": "create", "name": "Alice"})
            j = a.receive_json(); assert j["type"] == "joined"
            code = j["code"]
            b.send_json({"type": "join", "code": code, "name": "Bob"})
            assert b.receive_json()["type"] == "joined"
            for _ in range(2):
                a.send_json({"type": "add_bot"})
            s = drain(a, lambda m: len(m["seats"]) == 4)
            assert s["deck"]["size"] == 20
            a.send_json({"type": "add_bot"})
            s = drain(a, lambda m: len(m["seats"]) == 5)
            assert s["deck"]["size"] == 27
            b.send_json({"type": "start"})
            assert drain(b, lambda m: m["type"] == "error")["message"].startswith("Only the host")
            a.send_json({"type": "add_bot"})
            s = drain(a, lambda m: len(m["seats"]) == 6)
            assert s["deck"]["size"] == 34
            a.send_json({"type": "start"})
            # humans play: Alice and Bob always call if possible, else play card 0
            deadline = time.time() + 60
            final = None
            while time.time() < deadline:
                m = a.receive_json()
                if m["type"] != "state":
                    continue
                if m["phase"] == "over":
                    final = m; break
                if m["phase"] == "playing" and m["current"] == m["you"]:
                    if m["last_play"] and (m["must_call"] or random.random() < .5):
                        a.send_json({"type": "call"})
                    else:
                        a.send_json({"type": "play", "indexes": [0]})
                # Bob plays through his own socket when it is his turn
                if m["phase"] == "playing" and m["current"] != m["you"]:
                    me_b = next(s for s in m["seats"] if s["name"] == "Bob")
                    if m["current"] == me_b["id"]:
                        b.send_json({"type": "call"} if m["last_play"] else {"type": "play", "indexes": [0]})
            assert final and final["winner"] is not None, "game did not finish"

if __name__ == "__main__":
    test_full_game(); print("server test ok")
