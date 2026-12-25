<p align="center">
  <img src="resources/favicon.png" alt="Dangerous Dave Icon" width="256" height="256" />
</p>

<h1 align="center">Dangerous Dave 2.0</h1>

<p align="center">
  A complete browser remake of the classic <strong>Dangerous Dave</strong> built with JavaScript, Webpack, and <strong>PixiJS 5</strong>—featuring all 10 levels, retro bitmap UI dialogs, Web Audio sound effects, and mobile touch controls.
</p>

## Features

- **Classic 10-level arcade campaign** — Guide Dave through all 10 perilous levels in Clyde's Hideout, collecting gems, grabbing the trophy, and unlocking the exit door while dodging fire, water, weirdweeds, and enemies.
- **Faithful retro presentation** — Renders at the original **320×200 (16:10)** resolution with crisp nearest-neighbor pixel scaling inside an arcade cabinet bezel, complete with bitmap fonts and sprite-sheet animations.
- **Guns, jetpacks & warp zones** — Pick up the gun and jetpack to battle enemies and reach hidden areas and bonus warp screens.
- **Retro function-key dialogs** — Full F1–F10 and `ESC` menu suite including multi-page Help, Restart, Pause, and Quit prompts.
- **Control Panel (`F2`)** — Switch color schemes live (**Regular**, **Grey Scale**, **High Contrast**), toggle sound and debug mode, reset progress, or clear saved data.
- **Cheats Screen (`F4` or Konami code)** — Toggle god mode, gun, jetpack, infinite jetpack, edit score, or warp to any level.
- **Persistent cookies** — Automatically saves game progress, settings, and high scores in browser cookies.
- **Mobile & touch support** — Detects touch devices and renders an on-screen joystick and action buttons automatically.
- **Built-in sound engine** — Retro audio playback via the project's custom `SoundManager` and `soundBank`.

## Requirements

- **To play:** Any modern desktop or mobile web browser
- **To build/run locally:** [Node.js](https://nodejs.org/) (v20 recommended, matching CI) and `npm`

## Play Online

Play the latest deployed build on [GitHub Pages](https://bensabah.github.io/DangerousDave2.0/).

## Controls

### Gameplay

| Key | Action |
| --- | --- |
| **Arrow Keys** | Move left / right / climb |
| **Space** | Jump |
| **Ctrl** (or `Z` / `F`) | Shoot |
| **Alt** (or `J` / `E`) | Toggle jetpack |

### Function Keys

| Key | Action |
| --- | --- |
| **F1** | Help (3-page guide) |
| **F2** | Control Panel |
| **F3** | Restart game |
| **F4** | Cheats screen *(also unlocked via `↑ ↑ ↓ ↓ ← → ← →`)* |
| **F9** | Pause / resume game |
| **F10** or **Esc** | Quit to Game Over screen (or close active dialog) |

## Building from Source

```powershell
# Install dependencies
npm install

# Run the development server (webpack-dev-server)
npm start

# Run the test suite
npm test

# Build production bundle into dist/
npm run build
```

Additional utility scripts:

```powershell
# Optimize image assets
npm run optimize-images

# Stamp image metadata comments (also runs automatically before start/build)
npm run stamp-images
```

## Deployment (CI/CD)

This repository uses GitHub Actions ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)):

- Pushing to `master` or triggering the workflow manually via **workflow_dispatch** runs `npm ci`, `npm test`, and `npm run build` on Node 20, then publishes `./dist` to **GitHub Pages**.

## License

Licensed under the **ISC License** (see [`package.json`](package.json)).
