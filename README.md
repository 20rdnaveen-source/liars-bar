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
 
## Rigged characters and animation
The game prefers the Mixamo-rigged characters in `static/rigged/` (4 models, reused for seats 5 and 6) and the clips in `static/anims/`. Characters sit on chairs and play the Mixamo clips (idle, laughing, disbelief, cheering, hit reactions, pointing, falling back). `static/rigged.js` loads them and layers upper-body clips over the seated idle; `static/scene3d.js` adds head-look, lean, and arm IK for reaching to the cards and putting the revolver to the temple. To add more characters, rig them in Mixamo (T-pose, standard skeleton), download as FBX with skin, convert to GLB (FBX2glTF), and add the file name to `CHARS` in `rigged.js`. If these fail to load, the game falls back to the auto-rigged standing models, then to the low-poly cowboys.
 
## Reveal timing
When someone calls Liar the reveal is deliberately slow (about 15 to 17 seconds): accusation, cards turn over one by one (green TRUE / red LIE), verdict, then the loser picks up the revolver, cylinder spin, heartbeat, and the shot. The timings live in `static/timeline.js` (`RevealTL`) and must match `reveal_seconds()` in `server.py`. Make the numbers smaller to speed it up.
 
## Character models (fallback)
The six outlaws are realistic human GLB models in `static/models/` (outlaw1.glb to outlaw6.glb). They are static meshes, so `static/outlaws.js` builds a skeleton and skin weights for each one at load time (hips, spine, head, two arms) and `scene3d.js` poses them with two-bone IK. To swap a character, replace the GLB and update its joint positions in `JOINTS` in `outlaws.js`. Check each model's license (credit authors where required, for example CC-BY). If the models fail to load, the game falls back to the built-in low-poly cowboys.
 
## Files
- `game.py`: rules engine and bot AI (no networking)
- `server.py`: FastAPI + WebSocket rooms, bot timers, reconnects
- `static/index.html`: browser UI, lobby, HUD, sound
- `static/scene3d.js`: the 3D saloon, characters, cards and gunshot cinematics
- `static/rigged.js`, `static/SkeletonUtils.js`: Mixamo-rigged characters and animation layering
- `static/rigged/`, `static/anims/`: rigged character GLBs and animation GLBs
- `static/outlaws.js`: fallback auto-rig for the static GLB models
- `static/GLTFLoader.js`, `static/three.min.js`: Three.js r128 (bundled)
- `static/models/`: the six character models
- `test_server.py`: end-to-end smoke test (`python test_server.py`)
 
If a player's connection drops, a bot plays their seat until they reopen the page (the same browser rejoins automatically).
 