# 🕹️ Escape in 60: Retro Pixel Edition

> Collect the keys. Unlock the portal. Beat the clock.

A retro 2.5D maze-escape browser game, built as the **PR game for Makeathon 9.0**, an event by **MLSC (Microsoft Learn Student Chapter), TIET**.

🔗 **[Visit the Makeathon 9.0 website](https://makeathon9.mlsctiet.com/)**

## 🎯 How to Play

1. **Collect all keys.** The exit gate stays hidden until you have every one.
2. **Use boosters and manage your HP.** Guardians and walls both hurt.
3. **Escape before the timer runs out.**

### Difficulty levels

| Mode | Maze | Time | Keys | Guardians | Extra challenge |
|------|------|------|------|-----------|-----------------|
| Easy | 17×17 | 60s | 2 | 1 | None |
| Medium | 19×19 | 70s | 3 | 2 | Faster guardians |
| Tough | 21×21 | 80s | 4 | 3 | Fog of war, exit ping, random exit |

### Boosters and hazards

| Item | Effect |
|------|--------|
| ⚡ Speed (cyan) | Temporary speed boost |
| 🛡️ Shield (green) | Blocks one guardian hit |
| ❤️ Heal (pink) | Restores 35 HP |
| 🧱 Wall bump | Costs 5 HP |
| 👾 Guardian hit | Costs 30 HP, slows you and reduces time and score |

### Controls

| Action | Input |
|--------|-------|
| Move | Arrow keys, WASD or on-screen D-pad |
| Pause | `P` or `Esc` |
| CRT effect | **PIXEL CRT** button in the header |
| Sound | ♪ button in the header |

## ✨ Features

- Procedurally generated mazes, so runs differ each time
- 2.5D pixel graphics with selectable runners
- Guardians that patrol and chase
- Sound effects and music generated in the browser
- Local leaderboard with difficulty filters
- Home page that flips to reveal the Makeathon website link
- Responsive layout for desktop and mobile

## 🛠️ Tech Stack

| Technology | Used for |
|------------|----------|
| HTML5 | Page structure and views |
| CSS3 | Retro theme, CRT overlay, 3D flip, responsive layout |
| JavaScript (vanilla, ES6+) | Game logic, maze generation, guardian behaviour |
| Canvas API | Maze and sprite rendering |
| Web Audio API | Sound effects and soundtrack |
| localStorage | Leaderboard |
| Google Fonts | Press Start 2P, VT323, Inter |

No frameworks and no build step.

## 🚀 Run Locally

Download or clone this repository, then open `index.html` in a browser.

To use a local server instead, run this in the project folder:

```bash
python -m http.server 8765
```

Then visit `http://localhost:8765`.

## 📁 Project Structure

```
├── index.html   # Markup for all screens and pop-ups
├── style.css    # Theme, animations and layout
├── game.js      # Game engine and logic
└── README.md
```

## 👥 Team

Made with ❤️ by our first-year team as our contribution to **MLSC TIET** and **Makeathon 9.0**.
