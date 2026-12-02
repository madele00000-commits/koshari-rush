# Koshari Rush 3D

A chaotic, fast-paced Egyptian street-food restaurant game rebuilt as a cinematic 3D browser experience. You run a neon koshari cart in a living Cairo street — rice, lentils, pasta, crispy onions, garlic dakka, and shatta — while waves of hungry customers flood in during the night rush.

![Koshari Rush 3D gameplay](screenshot.jpg)

![Godot engine edition](godot-gameplay.jpg)

## Play

**Live:** https://madele00000-commits.github.io/koshari-rush/

**Godot engine edition:** https://madele00000-commits.github.io/koshari-rush/godot/

- `Koshari Rush 3D` is the main `index.html` experience.
- The original 2D prototype remains available at [`classic.html`](classic.html).
- `godot/` contains the exported Godot 4 Web build; editable project source is in `godot-src/`.

## The Game

- **Cook & assemble** Egypt's most iconic street dish under time pressure — every order is a layered sequence
- **Read the customer**, click or tap ingredient pots in the exact order, then serve before patience runs out
- **Manage the chaos**: impatient customers, food critics, rush-hour surges, combo streaks, tips, hearts, quotas, and escalating days
- **Authentic Cairo vibes**: neon Arabic signs, taxis, scooters, pedestrians, plastic chairs, tea tables, street cats, steam, dust, honks, and a living night market
- **Juicy feedback**: flying scoops, ingredient particles, floating money text, animated customer reactions, and a cinematic camera that follows the action
- **Browser-native 3D**: no installs, no build step, playable anywhere GitHub Pages works

## Controls

| Input | Action |
| --- | --- |
| Click / tap ingredient pots or bottom buttons | Add a layer |
| `1`–`8` | Add ingredients by keyboard |
| Click a customer or press `Q/W/E` | Select a waiting customer |
| Drag empty street or use arrow keys | Orbit the cinematic camera |
| `+` / `-` | Zoom the camera |
| `Space` or the bell | Serve the bowl |
| `Backspace` / `Delete` | Clear the bowl |

## Tech

- Three.js WebGL, vendored locally for reliable GitHub Pages deployment
- ACES tone mapping, bloom post-processing, soft shadows, fog, emissive signage, particles, animated traffic and pedestrians
- Procedural low-poly Cairo city, cart, customers, signage, textures, and audio — no external game assets required
- Adaptive rendering quality for smoother play on weaker devices

## Status

In active development for the **Ultimate AI Game Hackathon** (Jan 2026). Target platforms: **Web + PC** (browser-first, playable anywhere).

## Built with AI

The game — design, code, art direction, balancing, and QA — is being built with autonomous AI agents, documenting the process publicly.
