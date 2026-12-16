# OpenPlayer

A browser-based, camera-driven physics game where you control a slingshot with hand gestures. OpenPlayer combines real-time hand tracking, a Matter.js physics simulation, and a Canvas 2D renderer to turn your webcam into a game controller — with mouse and touch input available as a fallback.

## Project Overview

OpenPlayer is a gesture-controlled slingshot game built for modern browsers. Players aim by moving their hand, pinch to grab and pull the ball, then release to launch it at destructible structures and targets. Each level is built around a limited number of balls, different physical materials, and special ball powers.

The project runs on the client side. Camera frames are used by MediaPipe in the browser for hand tracking; the game simulation and rendering also run in the browser. Custom sprites and the sound preference are stored locally in the browser.

## Features

- **Real-time hand tracking**: MediaPipe Hand Landmarker detects one hand from the webcam feed.
- **Pinch-to-grab controls**: Pinch your thumb and index finger to grab, aim, and launch the slingshot ball.
- **Mouse and touch fallback**: Play without camera access using pointer input on desktop or touch devices.
- **Physics-based gameplay**: Matter.js handles collisions, movement, gravity, and interactions between balls, targets, and structures.
- **Material-based structures**: Wood, glass, stone, and TNT have different physical properties and damage thresholds.
- **Special ball powers**:
  - **Split x3** — splits into multiple balls during flight.
  - **Turbo Dash** — accelerates the ball forward.
  - **Bomb Blast** — triggers an explosion.
  - **Shockwave** — produces a powerful area impact.
  - **None** — standard ball behaviour.
- **Three handcrafted levels**: Multi-tier structures with increasing complexity and limited ammunition.
- **Sprite customization**: Upload images or use image URLs for ball sprites, the target, and the level-clear banner.
- **Per-sprite power selection**: Assign a special power to each ball sprite.
- **Persistent preferences**: Custom sprites and mute state are saved in localStorage.
- **Procedural sound effects**: Web Audio API generates launch, impact, destruction, power, success, and failure sounds.
- **Responsive playfield**: A fixed logical game world is scaled to fit different screen sizes and orientations.
- **GPU-to-CPU hand-tracking fallback**: If the WebGL delegate is unavailable or fails, hand tracking attempts to switch to the CPU delegate.

## Technology Stack

| Technology | Purpose |
| --- | --- |
| JavaScript (ES modules) | Application logic and modular game systems |
| Vite 8 | Development server and production build |
| MediaPipe Tasks Vision | Real-time hand landmark detection |
| Matter.js 0.20 | 2D rigid-body physics engine |
| Canvas 2D | Game rendering, effects, and playfield |
| HTML5 Video + getUserMedia | Webcam capture |
| Web Audio API | Procedurally generated sound effects |
| FileReader + Canvas | Local image import and resizing |
| localStorage | Persisting custom sprites and sound preference |
| Vercel | Deployment configuration and static hosting |

## How It Works

OpenPlayer is organized into small browser-side modules. The main entry point initializes the camera, hand tracker, input fallback, game, customization UI, and animation loop.

```mermaid
flowchart TD
    A[Webcam] --> B[getUserMedia]
    B --> C[HTMLVideoElement]
    C --> D[MediaPipe Hand Landmarker]
    D --> E[Hand State]
    F[Mouse / Touch] --> G[Pointer Fallback]
    E --> H[Input Selection]
    G --> H
    H --> I[Slingshot Game]
    I --> J[Matter.js Physics]
    J --> K[Canvas 2D Renderer]
    L[Sprite Customizer] --> M[Local Sprite Configuration]
    M --> I
    N[Web Audio API] --> O[Sound Effects]
    I --> O
```

### 1. Camera and Hand Tracking

- `src/core/camera.js` requests the front-facing camera through `navigator.mediaDevices.getUserMedia()`.
- Compact devices request a lower camera resolution; larger devices request a higher resolution.
- `src/input/hands.js` initializes MediaPipe's `HandLandmarker` in video mode and tracks one hand.
- The hand module converts normalized landmark positions into the game's logical coordinate system.
- Pinch detection uses the distance between the thumb tip and index fingertip relative to hand size. Separate engage and release thresholds reduce rapid state flicker.
- When the GPU delegate cannot be used, the tracker attempts to initialize with the CPU delegate.

The webcam preview is mirrored to make movement feel natural. MediaPipe's normalized coordinates are transformed to account for that mirror and the video's `object-fit: cover` crop.

### 2. Input and Game Control

The game consumes a small shared hand-state object rather than depending directly on MediaPipe. This keeps the game module independent from the camera implementation.

When a hand is not detected, pointer input can take over:

- Mouse or touch press begins pointer interaction.
- Pointer movement updates the active input position.
- Releasing the pointer ends the interaction.
- Pointer input does not override a currently detected hand.

### 3. Physics and Level Simulation

`src/games/slingshot.js` owns the gameplay state and uses Matter.js to simulate the world. It manages the slingshot, ball queue, level bodies, collisions, target damage, special powers, scoring, particles, and level transitions.

The game uses a fixed physics timestep with an accumulator so simulation updates remain more consistent when display frame timing varies. Rendering and input updates are handled separately from the physics engine.

Structures use four material profiles:

| Material | Gameplay behaviour |
| --- | --- |
| Wood | Moderate durability and friction |
| Glass | Lower durability and lighter construction |
| Stone | High durability and heavier construction |
| TNT | Explosive blocks that can trigger area damage |

The three level layouts are defined as data in `src/games/levels.js`, separate from the main simulation code.

### 4. Rendering and Viewport

The game is drawn to a single Canvas 2D surface. The logical world is `1280 × 720`, then scaled and centered to fit the available viewport. Portrait layouts adjust the vertical offset so the ground remains near the bottom of the screen.

The viewport module also converts pointer coordinates and MediaPipe landmarks into the same world coordinate system.

### 5. Sprite Customization and Persistence

The customization UI is implemented in `src/ui/customize.js`, while sprite configuration and asset loading live in `src/games/assets.js`.

Players can:

- Add multiple ball images from local files or image URLs.
- Choose the special power associated with each ball sprite.
- Replace the target image.
- Replace the level-complete banner.
- Reset individual sprite groups or restore all defaults.

Uploaded raster images are resized when needed before being stored as data URLs. Sprite configuration is persisted under the `openplayer_custom_sprites_v1` localStorage key. Sound mute preference is stored separately.

### 6. Audio

`src/audio/sfx.js` builds sound effects with the Web Audio API rather than loading a collection of prerecorded sound files. Oscillators, generated noise, filters, gain envelopes, and a dynamics compressor are combined to create the game's audio feedback.

Browsers generally require an interaction before audio playback can begin, so the audio context is unlocked after the first pointer or keyboard interaction.

## Controls

| Action | Hand control | Keyboard / Pointer |
| --- | --- | --- |
| Aim and grab | Pinch thumb and index finger | Press and drag |
| Launch | Release the pinch | Release pointer |
| Activate a ball power | Open palm while the ball is in flight | `Space` |
| Toggle sound | — | `M` |
| Restart current level | — | `R` |
| Retry after failure | Open palm in the retry area and hold | Click the retry button or press `R` |

The game also provides on-screen controls for sound, restart, retry, and sprite customization. The **Next** level control is development-only and is removed from production builds.

## Project Structure

```text
openplayer/
├── index.html
├── package.json
├── vite.config.js
├── vercel.json
├── public/
│   └── sprites/              # Default ball, target, and banner artwork
└── src/
    ├── main.js               # Application bootstrap and runtime wiring
    ├── style.css             # Game stage, HUD, and customization styles
    ├── audio/
    │   └── sfx.js            # Procedural sound effects
    ├── core/
    │   ├── camera.js         # Webcam initialization
    │   ├── loop.js           # requestAnimationFrame loop
    │   └── viewport.js       # Logical world and coordinate transforms
    ├── games/
    │   ├── assets.js         # Sprite configuration, loading, and persistence
    │   ├── levels.js         # Level layout data
    │   └── slingshot.js      # Gameplay and Matter.js simulation
    ├── input/
    │   └── hands.js          # MediaPipe hand tracking and gesture state
    ├── ui/
    │   └── customize.js      # Sprite customization interface
    └── utils/
        └── math.js           # Shared geometry helpers
```

## Local Development

### Prerequisites

- Node.js compatible with Vite 8.
- npm.
- A modern browser with camera support for gesture controls.
- A webcam or built-in camera for hand tracking.

Mouse and touch controls can be used when camera access is unavailable.

### Installation

```bash
git clone https://github.com/sonalreji7/openplayer.git
cd openplayer
npm install
npm run dev
```

Open the local URL printed by Vite.

Camera access requires a secure context. Browsers normally allow camera access on `localhost` during development and on HTTPS deployments. Grant camera permission when prompted.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Create the production bundle in `dist/` |
| `npm run preview` | Preview the production build locally |

There is currently no test or lint script defined in `package.json`.

## Deployment

The repository includes a Vercel configuration in `vercel.json`.

- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Camera permission policy: `camera=(self)`
- Built assets receive a one-year immutable cache policy.
- Application routes are rewritten to `index.html` for the client-side application entry point.

To deploy, import the repository into Vercel and use the detected Vite settings, or retain the settings defined in `vercel.json`. The deployed site must use HTTPS for camera access.

## Browser Permissions and Runtime Notes

- **Camera**: Gesture control requires explicit browser camera permission. The application requests video access through `getUserMedia()`.
- **Network**: MediaPipe's WASM files and hand-landmarker model are loaded from external hosted URLs, so first-time hand-tracking initialization requires network access.
- **Audio**: Sound starts after a user interaction because of browser autoplay restrictions.
- **Storage**: Custom sprite settings and the mute preference use browser localStorage. Clearing site data resets these preferences.
- **Fallback input**: The game can still be controlled with mouse or touch if camera initialization or hand tracking is unavailable.

The game does not require an application server or database for its current gameplay flow. Camera processing, physics, rendering, and customization run in the browser; the MediaPipe runtime/model are external assets loaded by the client.

## Current Scope

The current implementation is a single-player browser game with three authored levels, local customization, and no account system or server-side game state. The repository's package scripts currently cover development, production builds, and local build preview.

## License

No license file is currently documented in this repository. Unless a license is added, the code should be treated as all rights reserved by its owner.
