# Tiny Studio

A kid (7 to 9) takes one small game from idea to launch the way a real studio does: requirements, engine, task board, 20-day budget, playtests, fixes and a store card. The game they plan becomes a real playable HTML5 canvas game. See [SPEC.md](SPEC.md).

**Play:** https://ctrlaltshel.github.io/tiny-studio-lean/

## How it's built

Plain HTML, CSS and vanilla ES modules. There's no build step, no dependencies, no CDN, no accounts and no analytics. `index.html` at the repo root is the app, and every path is relative so it works under the `/tiny-studio-lean/` sub-path. A service worker caches the app so it works offline once it has loaded, and one project at a time is saved in `localStorage`.

| File | What it does |
|------|--------------|
| `src/content.js` | Words, options and numbers (milestones, terms, features, art kit) |
| `src/state.js` | Project state and the 11-milestone state machine, validation, wireframe checks |
| `src/engine.js` | Engine spec sheets, task cards, budget, dependencies, cut list, day-by-day build |
| `src/testers.js` | The three simulated testers, with notes drawn from the design |
| `src/game.js` | Game config from built cards, plus the Runner and Collector simulations (no DOM) |
| `src/render.js` | Canvas drawing: greybox shapes or parts-kit art |
| `src/audio.js` | Web Audio synth for the 3 sound cues and music |
| `src/speech.js` | Web Speech read-aloud |
| `src/storage.js` | `localStorage` save, restore and start over |
| `src/ui.js`, `src/app.js` | Views and wiring |

## Tests

```sh
node --test tests/run-tests.mjs     # unit + end-to-end suite (node:test, zero deps)
python tests/verify_static.py       # static checks, local sub-path server, and headless Chrome/Edge runs
```

`verify_static.py` uses only the standard library. If Chrome or Edge is installed, it runs the same suite in the browser (`tests/browser.html`). It also runs a UI smoke test (`tests/ui-smoke.html`) that clicks through all 11 milestones at 390×844 and checks for 60px tap targets and horizontal overflow on every screen. The smoke test loads the app with `?smoke=…`, which saves under its own `localStorage` key, so it never touches a real saved project. `tests/` is not published to GitHub Pages.
