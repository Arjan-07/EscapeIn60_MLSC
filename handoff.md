# Escape in 60 — Retro Pixel Edition (Handoff)

## Overview
A self-contained 2.5D retro maze-escape browser game (`index.html`, `style.css`, `game.js`) with zero build steps or external audio assets. Players pick a custom pixel-art runner, collect keys inside a procedurally generated maze, dodge patrolling guardians, grab speed boosters, and escape through the hidden exit portal within 60 seconds.

## Files
- `d:\Models\Mech\escape-in-60-retro\index.html` — Markup for Home, Setup, Play, Result, Leaderboard, How to Play modal, and Organizer (`PIXEL MODE`) modal.
- `d:\Models\Mech\escape-in-60-retro\style.css` — Retro arcade theme, CRT scanline overlay, responsive desktop (`1280×800`) and mobile (`400px`) layouts, HUD pills, and animations.
- `d:\Models\Mech\escape-in-60-retro\game.js` — Maze generator, 2.5D renderer, custom pixel sprites, Web Audio synthesizer, patrol/chase Guardian AI, input buffering, hash routing, and `localStorage` leaderboard.

## Key Features
- **2.5D Retro Graphics & CRT Toggle:** Beveled extruded walls with drop shadows, textured floors, breadcrumb trails, custom 16×16-style pixel runners (7 options), animated exit portal, and a working `PIXEL CRT` scanlines/glow toggle.
- **Difficulties & Procedural Mazes:** Easy (`15×15`, 1 key, 2 boosters, 1 guardian), Medium (`17×17`, 2 keys, 2 boosters, 2 guardians), and Tough (`19×19`, 3 keys, 3 boosters, 3 guardians, fog-of-war + purple `EXIT PING` sonar ring). Extra loops are carved (`size * 0.95`) for multiple route combinations.
- **Hidden Exit Gate:** Exit stays completely hidden (`GATE HIDDEN`) until all keys are collected (no time increments), then bursts open with particles, `"GATE!"` popup, and unlock SFX.
- **Boosters & Moving Guardians:** Lightning boosters grant `+50%` speed for `4s` (`0.060s` step cooldown, dynamic lerp, cyan spark trail, `BOOST` HUD pill, pitch-shifted SFX). Guardians patrol corridors, chase along clear sightlines (4 tiles; 6 in Tough), speed up at `≤20s`, and slow the player for `3s` on contact (`SLOW` HUD pill + screen shake + hit SFX).
- **Audio & Last-20s Escalation:** Procedural Web Audio SFX (step, bump, key, boost, hit, unlock, sonar ping, tick, win/lose) plus a looping bass/arpeggio soundtrack that intensifies at `≤20s` (amber timer + faster guardians) and triggers a coral danger vignette + tick SFX at `≤10s`.
- **Controls & Routing:** Arrow/WASD + mobile D-pad with 1-step input buffering, snappy `0.045s` wall-bump cooldown, `Esc`/`P` pause + quit confirmation, blur/visibility input clearing, and hash routing (`#home`, `#setup`, `#play`, `#result`, `#leaderboard`).
- **Leaderboard & Organizer Mode:** Local `localStorage` top-10 table filtered by mode, plus a discrete `PIXEL MODE` button in the leaderboard footer (PIN: `0000`) to add entries with a custom emoji picker.

## Running Locally
- Served at `http://127.0.0.1:8765/index.html` via:
  ```powershell
  py -m http.server 8765 --bind 127.0.0.1 --directory d:\Models\Mech\escape-in-60-retro
  ```
- Also opens directly in any modern browser with zero build step.

## Open Polish Ideas (Optional Next Steps)
- Fix horizontal table overflow on the Leaderboard at `400px` mobile width.
- Add minimum Manhattan-distance spawn guards so keys/enemies never spawn right next to `(1,1)`.
- Add a short `0.3s` celebration beat before transitioning from the exit portal to `#view-result`.
