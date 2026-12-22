# Liar's Bar (multiplayer)
 
Bluffing card game for 2 to 6 players. Friends join a room with a 4-letter code in their browser. Bots can fill empty seats.
 
## Run it
```bash
pip install -r requirements.txt
python server.py
```
Open http://localhost:8000. The terminal also prints a Wi-Fi address for friends on the same network.
 
## Play with friends over the internet
Pick one:
1. **Quick tunnel (no account):** with the server running, run `cloudflared tunnel --url http://localhost:8000` (or `ngrok http 8000`) and send friends the https link it prints.
2. **Deploy free:** push this folder to GitHub, then create a Web Service on Render (or Railway / Fly.io) from the repo. Render settings: Build `pip install -r requirements.txt`, Start `python server.py`. Share the URL it gives you. A Dockerfile is included too.
 
Rooms live in server memory, so a restart clears them. Free hosts may sleep when idle; the first visit wakes them.
 
## Rules
- Each round has a table card: King, Queen or Ace. Jokers count as any card.
- On your turn play 1 to 3 cards face down and claim they match. You may lie.
- The next player plays on, or calls Liar. A caught liar pulls the trigger; a wrong caller does.
- Everyone has a six-chamber revolver with one bullet; each pull moves to the next chamber.
- If the previous player used their last card you must call Liar. Last one alive wins.
 
Deck size: 2 to 4 players use 6 of each rank + 2 Jokers (20). 5 players: 8 + 3 (27). 6 players: 10 + 4 (34). Change `deck_config()` in `game.py` to tune it.
 
## 3D saloon
The game opens in a 3D western saloon (Three.js, bundled in `static/three.min.js`, no internet needed). Rigged cowboys sit around a felt table, play 3D cards, and the loser puts a revolver to their own head: cylinder spin, click or bang, smoke, hat toss, fall, camera shake and slow-mo. Use **View** to switch between first-person and overview (drag to orbit the overview), and **2D mode** if your device struggles with 3D. Characters are built in code in `static/scene3d.js` (`makeChar`); the palette list `PAL` sets their looks.
 
## Files
- `game.py`: rules engine and bot AI (no networking)
- `server.py`: FastAPI + WebSocket rooms, bot timers, reconnects
- `static/index.html`: browser UI, lobby, HUD, sound
- `static/scene3d.js`: the 3D saloon, characters, cards and gunshot cinematics
- `static/three.min.js`: Three.js r128 (bundled)
- `test_server.py`: end-to-end smoke test (`python test_server.py`)
 
If a player's connection drops, a bot plays their seat until they reopen the page (the same browser rejoins automatically).
 