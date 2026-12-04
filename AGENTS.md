# AGENTS.md

Static site, no build step (`netlify.toml` publishes the repo root). All UI text is in Russian.

- `js/data.js` exposes `window.CLUBS` (players as `[name, pos, number, rating]`), `window.DIFFICULTIES`, `window.clubRating`.
- `js/game.js` exposes `window.Match(canvas, opts)`. Pitch is a fixed 1000x620 logical canvas, 5v5 using `FORM` positions; home team (user, team 0) attacks right. Callbacks: `onClock`, `onGoal`, `onOverlay`, `onEnd`. Call `destroy()` before starting a new match to remove key listeners.
- Difficulty scales bot speed, shot spread (`aim`), decision speed (`react`) and tackle rate.
- `js/app.js` drives screens via `data-go="<section id>"` attributes and picks an alternate away kit when colours clash.
- The `online-players` form is a static Netlify Form in `index.html`, submitted via AJAX to `/`. Field names must stay in sync with the HTML.
- Club crests are drawn from club colours with CSS (no official lo