# Chess drill (standalone copy)

Open `index.html` through GitHub Pages: https://thatosm.github.io/chess-coach/

- Progress is saved in your browser (localStorage). Use **Export progress** / **Import progress** at the top to move it between devices or back it up.
- Works with no Claude account. On open it fetches your new Lichess games (public API), finds mistakes, missed plans and endgame errors and adds them to the review queue.
- Stockfish 19 (WASM) runs in the browser.
- On Spar the tab title carries the board (`spTitle` in `js/01_app.js`). Jarvis reads only that, so keep it up to date.
