# Decodify: The Glitch Grid

**Decodify** is a 2D Phaser 3 + TypeScript platformer built for the **Decode December: Online Preliminary Hackathon 2026**, starting from the official Decodify starter.

**Team:** 404 Solver

> Dex, a small decoder bot, wakes up in the last analog meadow and finds that the world beyond has been corrupted into **The Glitch Grid**: bridges made of flickering bits, red firewalls, angry packets and buggy code. Dex has to repair three sectors and reach the Kernel uplink. A terminal AI called **SYS-ORACLE** watches the crash log and helps along the way.

|                      |                                                                                                        |
| :------------------- | :----------------------------------------------------------------------------------------------------- |
| **Stack**            | Phaser 3.90, TypeScript (strict), Vite 8, Vitest, Playwright                                           |
| **Levels**           | 2 starter levels (reworked lore) + **3 new levels** + unlimited **generated Glitch Sectors**           |
| **New mechanics**    | Bit-Flip Blocks, Firewall Gates + Cipher Keys, Overclock Dash, Overclock Orbs, Save Nodes, Data Shards |
| **New enemies**      | Glitch Bug (flying, dashable), Packet Hopper (leaps at you)                                            |
| **AI (bonus track)** | Oracle dialogue, adaptive hints, AI-planned procedural levels, all with **offline fallbacks**          |
| **Check gate**       | `npm run check` passes (identity, secrets, validate, typecheck, 51 unit tests, build)                  |

---

## Quick start

Requires **Node 22.12+**.

```bash
npm install
npm run dev
```

Open the printed URL, press **Enter** (title) and **Enter** again (level select). On Windows PowerShell use `npm.cmd install`, `npm.cmd run dev`, `npm.cmd run check`.

**Judges:** on Level Select press **`U`** to unlock every level, then **`3` / `4` / `5`** to jump straight into the new levels 2-1 / 2-2 / 2-3. Press **`G`** for a generated Glitch Sector. No AI server or `.env.local` is needed. The game runs fully offline.

---

## Controls

| Action                                                 | Keys                                       |
| :----------------------------------------------------- | :----------------------------------------- |
| Move                                                   | `A` / `D` or `←` / `→`                     |
| Jump (hold for higher)                                 | `Space`, `W`, `Z`, or `↑`                  |
| **Overclock dash (new)**                               | **`Shift`, `X`, or `K`**                   |
| **Ask SYS-ORACLE for a hint (new, AI)**                | **`H`**                                    |
| **Mute / unmute sound (new)**                          | **`M`**                                    |
| Pause / resume                                         | `Esc` or `P`                               |
| **Assist mode: infinite lives (new, in Pause menu)**   | **`T`**                                    |
| Restart level                                          | `R`                                        |
| Quit to level select (in Pause menu)                   | `Q`                                        |
| Live physics tuning (now includes dash)                | `~` (backtick)                             |
| Level Select: move / play                              | `← → ↑ ↓` / `Enter`, or `1`–`9` quick play |
| **Level Select: generate a Glitch Sector (new, AI)**   | **`G`**                                    |
| Level Select: unlock all levels (judge shortcut, kept) | `U`                                        |
| Title: erase saved progress                            | `R` twice                                  |

### Phone version (new)

Open the same URL on a phone (or use the Netlify link) and hold it **sideways**:

- On-screen **◀ ▶** move, **⤒** jump and **»** dash buttons (see-through, so the floor stays readable).
- Top-right round buttons: **💡** AI hint (same as `H`), **🔊/🔇** sound, **⛶** fullscreen.
- The first tap on the title screen goes **fullscreen** and locks **landscape** where the browser allows it.
- Holding the phone upright shows a **"Rotate your phone"** screen instead of a tiny game.
- Level cards, the Glitch Sector button, Pause buttons and the **Assist / sound** line are all tappable.
- **Installable:** "Add to Home Screen" opens Decodify as a fullscreen landscape app with its own icon (`public/manifest.webmanifest`).

Code: `src/systems/Device.ts`, `src/ui/TouchControls.ts`, `src/scenes/HudScene.ts`, `index.html`.

---

## What I added

### New levels (World 2: The Glitch Grid)

| Level   | Name                 | Theme           | Idea                                                                                                                                                                                                                                     |
| :------ | :------------------- | :-------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **2-1** | **Bit Flip Bridge**  | `grid` (new)    | Tutorial for the Grid. First Bit-Flip blocks, a two-beat alternating bridge, a key climb, a spring-hidden shard, the first Firewall, and a Glitch Bug over a gap. Two Save Nodes.                                                        |
| **2-2** | **Packet Storm**     | `grid`          | Spike-field platforms, Packet Hoppers, **two keys / two firewalls**, a chasm that can **only** be crossed by chaining dash, Overclock Orb, dash, a rising platform up to the second key, and a bit staircase.                            |
| **2-3** | **Kernel Core**      | `core` (new)    | A **vertical level** (30 rows). Spring into the core tower, climb alternating bit platforms, find the hidden key ledge, ride a lift to the top corridor, cross a bit bridge, get past hoppers and the last firewall to reach the uplink. |
| **∞**   | **Glitch Sector: …** | `grid` / `core` | Generated on demand from 11 hand-built chunks. Planned by the AI when a gateway is online, by a seeded generator when offline. Every layout passes `validateLevel()` before it is registered.                                            |

Every new level has **3 hidden Data Shards**, a par time, a lore line, designer tips used by the adaptive hint system, and a SYS-ORACLE NPC. World 1 (1-1, 1-2) keeps its layouts, with in-world dialogue and lore replacing the workshop text.

### Custom mechanics and entities (all original)

| Type (level JSON) | Name               | What it does                                                                                                                                                                                                                       | Code                                                       |
| :---------------- | :----------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------- |
| `block.bit`       | **Bit-Flip Block** | Solid on 1, ghost on 0, on a shared clock. Opposite `phase` blocks alternate, which turns bridges into rhythm puzzles. Blinks 420 ms before vanishing, and never materialises inside the player (no crush deaths or stuck states). | `src/entities/grid/BitBlock.ts`, `src/utils/bits.ts`       |
| `gate.firewall`   | **Firewall Gate**  | Laser wall `h` tiles tall. Walking into it with a key decrypts it.                                                                                                                                                                 | `src/entities/grid/FirewallGate.ts`                        |
| `key.cipher`      | **Cipher Key**     | Opens one firewall. Shown in the HUD.                                                                                                                                                                                              | `src/entities/grid/Pickups.ts`                             |
| `shard`           | **Data Shard**     | 3 hidden per level, +250 pts, needed for rank **S**, tracked per level on Level Select (◆◇◇).                                                                                                                                      | `src/entities/grid/Pickups.ts`                             |
| `orb.overclock`   | **Overclock Orb**  | Refills the dash in mid-air and respawns after 2.2 s, so dashes can be chained.                                                                                                                                                    | `src/entities/grid/Pickups.ts`                             |
| `checkpoint`      | **Save Node**      | Checkpoint. On death you respawn at the node with the same timer, keys held and gates opened. Keys and shards collected before the node stay collected.                                                                            | `src/entities/grid/Pickups.ts`, `src/systems/GameState.ts` |
| `enemy.bug`       | **Glitch Bug**     | Flying enemy on a figure-of-eight path that guards air routes. Stomp it or dash through it.                                                                                                                                        | `src/entities/grid/GlitchBug.ts`                           |
| `enemy.hopper`    | **Packet Hopper**  | Crouches (the tell), then leaps at Dex when within 6 tiles.                                                                                                                                                                        | `src/entities/grid/PacketHopper.ts`                        |
| `npc.oracle`      | **SYS-ORACLE**     | Floating terminal NPC whose lines are rewritten by the AI from your run stats.                                                                                                                                                     | `src/entities/grid/Oracle.ts`                              |
| _(player)_        | **Overclock Dash** | `Shift`/`X`/`K`: horizontal burst with gravity off. One per airtime, refilled on landing, by springs and by orbs. Leaves cyan after-images. Tunable live (`dashSpeed`, `dashMs`).                                                  | `src/entities/DecoderPlayer.ts`                            |

### Polish and feedback (R5)

- **New hero "Dex"** (teal decoder bot with a gold data cable) and a full **procedural art pack**: circuit-board tiles for two new themes (`grid`, `core`), neon-grid and server-tower parallax, falling "data rain", an uplink beacon goal, and every new entity (`src/content/art.ts`).
- **Sound:** 16 synthesised effects (jump, coin, shard, key, gate, stomp, hurt, death, spring, dash, orb, checkpoint, bit flip, win, menu, oracle) through the Web Audio API. No audio files. `M` mutes, and the setting is saved (`src/systems/Sfx.ts`).
- **Juice:** hit-stop on stomps, landing dust and squash, dash after-images, floating score and "DECRYPTED" text, camera shake on hits, gates and dashes, a gold glow while a dash is banked, rank stamp animation.
- **HUD:** second stats row with a **speedrun timer**, shards `x/3`, keys, a dash-ready indicator, crash counter and AI status chip, plus a SYS-ORACLE message panel.
- **Progression:** result screen with time, crashes, shards and an **S/A/B/C rank** (par time, crashes, shards). Best time and most shards are saved per level and shown on Level Select. **+1 life every 50 coins**.
- **Phone version:** touch controls, hint/sound/fullscreen buttons, rotate screen, installable home-screen app (see Controls).
- **Accessibility and flow:** **Assist mode** (infinite lives, `T` in Pause, saved), dash touch button, ↑/↓ navigation between world rows, a redesigned Level Select with both worlds, springs that always give the full launch, and toasts moved off the play area.

### Tests (Technical Execution)

- `tests/unit/decodify.test.ts`: bit clock, rank and time format, Oracle offline dialogue and hints, model-output cleaning, timeouts, save bests, and level lints (every new level is valid, has 3 shards and an Oracle, and **never requires more keys than it offers before a gate**, so it cannot softlock).
- `tests/unit/sector.test.ts`: chunk shape, **200 random seeds all generate valid levels**, determinism, rejection of malformed AI JSON, and sanitising of hostile AI plans.
- `tests/e2e/glitch-grid.spec.ts`: boots each new level with dash and hint input, generates and completes a sector, and asserts **zero console errors** with no AI gateway.

---

## AI integration (optional bonus track) and offline behaviour

All AI goes through the provided `src/ai/client.ts` (`ask`, `askJson`, `askLines`) to any OpenAI-compatible `/v1` endpoint (FreeLLMAPI by default via the Vite `/llm` proxy). Code: `src/ai/oracle.ts`, `src/ai/sector.ts`.

| Feature                     | Online (gateway answers)                                                                                                                                                                                                                                                                                      | Offline fallback                                                                                 |
| :-------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------- |
| **A. SYS-ORACLE dialogue**  | On level start the Oracle's lines are rewritten from your run: crashes, main cause of death, time, shards.                                                                                                                                                                                                    | Deterministic lines built from the same stats (`offlineOracleLines`), plus the level JSON lines. |
| **C. Adaptive hints**       | After 3, 6, 10 and 15 crashes in a level, or whenever you press `H`, the model gets the dominant death cause, the controls and the designer tips, and returns one concrete tip.                                                                                                                               | The level's designer `tips`, then built-in tips per death cause (`offlineHint`).                 |
| **B. Glitch Sectors** (`G`) | The model only **plans** the level as JSON (name, 3 lore lines, 5–8 chunk ids). It never writes tiles. The plan is shape-guarded (`isSectorPlan`), sanitised (unknown ids dropped, text stripped and clamped), assembled from hand-made chunks, then validated by `validateLevel()` before `registerLevel()`. | A seeded random plan goes through the exact same pipeline. 200 seeds are unit-tested valid.      |

**Safety rules followed:**

- **No `.env.local` means no network requests at all.** The game detects that no endpoint is configured and goes straight to offline mode, so there are no failed fetches and no console errors. The HUD shows `AI ○ OFFLINE`.
- When an endpoint is configured but the server is down or slow, every call has its own **7 s timeout** on top of the client's 25 s one, and falls back. Tested: with the gateway stopped, a sector is ready in about 0.5 s.
- Nothing is awaited inside the game loop, and all model text is cleaned (length limits, no quotes or markdown) before it is shown.
- No keys in `src/`. `.env.local` and `node_modules` are git-ignored.

**To try the AI features:** copy `.env.example` to `.env.local`, run FreeLLMAPI (or any OpenAI-compatible server) on `localhost:3001`, then `npm run dev`. The HUD chip turns to `AI ● ONLINE` and Oracle messages are tagged `AI LIVE`. Stop the server and everything keeps working in `OFFLINE MODE`.

---

## Asset credits

- **All visuals are original and generated in code** with the Canvas API (`src/content/art.ts` and the recoloured starter generators in `src/core/textures.ts`). No external images.
- **All sound effects are original**, synthesised at runtime with the Web Audio API (`src/systems/Sfx.ts`). No audio files.
- Fonts: system fonts only (`Trebuchet MS`, `system-ui`, `ui-monospace`).
- Base engine and starter code: Decodify Starter by Forkship (Decode December Hackathon). Game engine: [Phaser 3](https://phaser.io) (MIT).
- AI coding assistant (allowed by the rules) was used during development. Every change was tested.

---

## Project map (new files in **bold**)

```text
src/
  ai/client.ts            OpenAI-compatible client (starter)
  ai/oracle.ts            **Oracle dialogue + adaptive hints + timeouts + offline fallbacks**
  ai/sector.ts            **Glitch Sector chunk library, AI plan guard, builder**
  config/theme.ts         + grid and core themes
  config/physics.ts       + dashSpeed, dashMs (live-tunable)
  content/art.ts          **Decodify art pack (tiles, entities, uplink, oracle)**
  content/index.ts        + registrations for every new entity type
  content/player.ts       returns DecoderPlayer
  entities/DecoderPlayer.ts   **Dex + Overclock dash**
  entities/grid/          **BitBlock, FirewallGate, Pickups (key/shard/orb/save node), GlitchBug, PacketHopper, Oracle**
  levels/world2/          **2-1.json, 2-2.json, 2-3.json**
  scenes/                 Game (rules, AI hooks, juice), Hud (timer/shards/keys/dash/AI),
                          LevelSelect (2 worlds + sector generator), Result (rank), Pause (assist/mute)
  systems/GameState.ts    + timer, crashes, death causes, keys, shards, checkpoints, assist, rank
  systems/Sfx.ts          **Web Audio synth**
  utils/bits.ts           **bit-flip clock (pure)**
tests/unit/decodify.test.ts, tests/unit/sector.test.ts, tests/e2e/glitch-grid.spec.ts   **new tests**
```

---

## Scripts and submission check

| Command                             | What it does                                                                                               |
| :---------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| `npm run dev`                       | Vite dev server (plus the `/llm` AI proxy)                                                                 |
| `npm run check`                     | **Pre-submission gate:** Decodify identity, secret scan, `validate`, `typecheck`, `test`, `build`          |
| `npm run validate`                  | Validate every level JSON                                                                                  |
| `npm test`                          | 51 Vitest unit tests                                                                                       |
| `npm run test:e2e`                  | Playwright smoke tests (`npx playwright install chromium` once, or set `PW_CHROME` to an installed Chrome) |
| `npm run build` / `npm run preview` | Production build into `dist/` / serve it                                                                   |

`vite.config.ts` uses `base: './'`, so `dist/` deploys as-is to Vercel, Netlify or GitHub Pages.

## Keep the name

The game is still named **Decodify** on the title screen, browser tab (`index.html`), this README heading and `package.json`, as the rules require.
