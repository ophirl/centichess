# Centichess

<img width="1780" height="938" alt="Screenshot 2025-07-13 142448" src="https://github.com/user-attachments/assets/cd72af80-f880-43cf-a9d0-17408f25480c" />

## Features

- **Interactive Chess Board**: Beautiful, responsive chessboard with multiple piece sets and themes
- **Advanced Analysis**: Powered by multiple Stockfish versions including Stockfish 17 Lite and NNUE
- **Detailed Game Reports**: Get comprehensive insights about your games including:
  - Move accuracy and classification (Perfect, Excellent, Good, Inaccuracy, Mistake, Blunder)
  - Game phase detection (Opening, Middlegame, Endgame)
  - Visual evaluation graph
  - Time management analysis
  - Game statistics and patterns
- **Customizable Interface**: Multiple board themes, piece sets, and UI customization options
- **Multiple Game Sources**: Support for:
  - Direct PGN import
  - Lichess game analysis
  - Manual game input
- **Fast & Efficient**: Client-side analysis means no server delays or queues
- **Fully Web-Based**: No installation required - works right in your browser
- **Responsive Design**: Works seamlessly on both desktop and mobile devices

## Live Demo

Try it live at: [centichess.org](centichess.org)

<img width="1390" height="942" alt="image" src="https://github.com/user-attachments/assets/cc44eb72-a0ee-4892-9d36-c8ff4a56caf5" />

## Technical Stack

- Pure JavaScript (ES6+)
- HTML5 Canvas for board element and arrow rendering
- Web Workers for background analysis
- Multiple Stockfish versions (11, 16, 17) with NNUE support

## Development

<img width="1292" height="932" alt="image" src="https://github.com/user-attachments/assets/49b37f42-0091-4517-aef3-c6a86abe8da5" />


### Prerequisites

- Modern web browser
- Local web server (for development)

### Setup

1. Clone the repository:
```bash
git clone https://github.com/cooper-ross/centichess.git
```

2. Navigate to the project directory:
```bash
cd centichess
```

3. Serve the project using any local web server. For example, using Python:
```bash
# Python 3
python -m http.server 8000
```

4. Open `http://localhost:8000` in your browser

### Project Structure

```
centichess/
├── assets/            # Static assets (pieces, sounds, etc.)
├── libs/             # Third-party libraries
├── src/              # Source code
│   ├── classification/   # Game analysis algorithms
│   ├── components/      # UI components
│   ├── engines/        # Stockfish engine variants
│   ├── evaluation/     # Position evaluation logic
│   └── pages/         # Page-specific code
└── index.html        # Main entry point
```

<img width="1316" height="930" alt="image" src="https://github.com/user-attachments/assets/03a10ecb-7277-4f97-93e6-0493f2a4d30e" />

## Contributing

Contributions are welcome! Whether it's:
- Bug fixes
- New features
- Documentation improvements
- UI/UX enhancements

Please feel free to submit pull requests or open issues.

## Acknowledgments

- [Stockfish](https://stockfishchess.org/) - The powerful chess engine that powers the analysis
- [chess.js](https://github.com/jhlywa/chess.js) - Chess logic implementation

---

## AI analysis layer (this fork)

This fork adds three things on top of Centichess. Everything runs in the browser; there is no server, no account and no API key.

### 1. Facts for every position
After a game is analysed, `src/analysis/facts.js` measures each position: mobility, hanging pieces (static exchange evaluation), pawn structure (isolated, doubled, passed, backward, connected, islands), king safety, check and capture flags, material, opening (from the bundled ECO table), phase boundaries, the top 3 engine moves, and what changed at each big swing. These are measurements only, with no scores or opinions. The exact definitions are in the comment at the top of `facts.js`. See them for the current position in the **Moves** tab.

### 2. Dossier export (for AI chats)
In the **Report** tab:
- **Copy Markdown**: paste into any AI chat. It is self-contained (header, summary, swing list, move list with evals, definitions, PGN).
- **Download .md / .json**: the JSON follows `dossier.schema.json` (schema version 1.0). The exporter validates its output against the schema and refuses to export if it does not match.
- Set **I played** to White or Black so your mistakes are flagged.

### 3. Viewer commands
Paste into the **Viewer commands** box in the **Moves** tab, or put them in the URL as `?cmd=` (new lines as `%0A`, e.g. `?pgn=...&cmd=show%2024%0Aarrows%20d4f5`).

| Command | Effect |
|---|---|
| `show 24` | go to the position after ply 24 (`show 0` = start) |
| `show fen <fen>` | display any position |
| `arrows d4f5,e4e5` | draw arrows |
| `highlight f5,e4` | highlight squares |
| `ghost f5N` | translucent piece (UPPERCASE white, lowercase black) |
| `variation 12. Nf3 d5` | play moves from the current position as a side line |
| `clear` | remove arrows, highlights and ghosts |

If the pasted text contains a ``` code block, only the lines inside it are read, so a whole AI reply can be pasted.

### Hosting (static site)
Upload the folder as it is to any static host. There is no build step.
- **GitHub Pages:** repository Settings, Pages, deploy from a branch, root folder.
- **Netlify / Cloudflare Pages:** drag the folder in, or connect the repository.
- **Locally:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000. Opening `index.html` directly from disk does not work because browsers block ES modules on `file://`.

Analysing a pasted PGN makes no network requests (checked with all outside access blocked). Only the optional Lichess and Chess.com game loaders contact other sites.

The default Stockfish 17 Lite build needs a server setting that plain static hosts cannot give, so on such hosts the app automatically uses the single-thread Stockfish 17 build that is included in `src/engines/stockfish/`.

### Tests
Requires Node 18 or newer. Run from the repository folder:
```
node tests/facts.test.mjs
node tests/dossier.test.mjs
node tests/commands.test.mjs
```
After changing the dossier format, regenerate the schema file with `node tools/generate-schema.mjs` (a test fails if `dossier.schema.json` is out of date). The dossier contract is frozen once v1 ships: fields may be added, never renamed or retyped.

### License
Centichess is CC0 (public domain). `libs/chess.js` keeps its BSD licence notice. The Stockfish engine files under `src/engines/` are GPL-licensed third-party software that the page loads as separate files; keep their licence terms in mind if you redistribute them.

## Voice coach (Coach tab)

Talk to an AI coach about the game you just analysed. Everything runs in your browser; there is no server.

- Tap **Tap to talk**, ask a question. Your speech is turned into text by the browser (Chrome on Android sends the audio to Google for this). You can also type.
- The question, the game dossier and the position you are looking at are sent **directly to the Anthropic API** (model `claude-sonnet-5-5`). The reply is shown, spoken aloud, and any ```viewer block in it is applied to the board (arrows, highlights, `show N`) and not read out.
- The coach can also run the in-browser Stockfish on any line it wants to check (an `evaluate_position` tool, at most a few calls per question). Only the moves/position it asks about are analysed locally; nothing extra leaves your browser except the tool result sent back to Anthropic.
- You need your own Anthropic API key (console.anthropic.com; separate from a claude.ai subscription). Use a dedicated key with a low spend limit.

**Key safety**
- The key is kept in memory of the open tab only. It is never written to localStorage, cookies, the URL, the dossier or any log, and it is only sent to `https://api.anthropic.com`. Reloading the page or pressing **Forget key** removes it.
- A Content-Security-Policy in `index.html` allows network access only to this site, api.anthropic.com, lichess.org and api.chess.com, and blocks inline scripts.
- Player names from imported games are escaped before display. `window.centichessApp` is only exposed with `?debug=1`.

**Coach notebook.** The coach has a notebook, `coach-memory/notes.md` in this repository, that it reads at the start of every session (no token needed to read). With a GitHub token it can also add notes (rules you give it, patterns in your play). The file is public, so it is for chess/coaching notes only; the coach is told never to store secrets. Create the token at GitHub, Settings, Developer settings, Fine-grained tokens: only this repository, permission Contents: read and write, short expiry. Like the Anthropic key it lives in tab memory only and is sent only to api.github.com. You can edit or delete notes directly on GitHub.

Tests: `node tests/assistant.test.mjs`.
