// Applies parsed viewer commands to the running app by calling Centichess's
// own board and move-tree functions (createArrow, highlight, fen, move,
// handleUserMove...). No arrow or highlight drawing is done here.
// The one thing the board has no function for is a "ghost" piece, so that is a
// tiny image layer on top of the board that clears whenever the board clears.

import { Chess } from '../../libs/chess.js';
import { parseCommands } from './parser.js';

export class CommandRunner {
    constructor(chessUI) {
        this.ui = chessUI;
        this.detached = false;   // true while showing a "show fen" position that is not part of the game
        this.$ghostLayer = null;
        const board = chessUI.board;
        board.on('clear', () => this._clearGhosts());
        board.on('orientationchange', () => this._clearGhosts());
    }

    // ---- UI wiring ---------------------------------------------------------

    bindUI() {
        const run = () => this.runFromBox();
        $('#cmd-run').on('click', run);
        $('#cmd-clear').on('click', () => { $('#cmd-input').val(''); this.run('clear'); this.status(''); });
        $('#cmd-back').on('click', () => { this.resyncIfDetached(); this.status('Back at the game position.'); });
        $('#cmd-input').on('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) run(); });
        // Moving through the game while a custom position is showing first returns to the game.
        $('#restart, #backward, #forward, #skip-to-end').on('click', () => this.resyncIfDetached());
    }

    status(text, isError = false) {
        $('#cmd-status').text(text).toggleClass('error', !!isError);
    }

    async runFromBox() {
        await this.run($('#cmd-input').val());
    }

    // ---- main entry --------------------------------------------------------

    /** Parses and applies commands. Returns { applied, errors }. */
    async run(text) {
        const { commands, errors } = parseCommands(text);
        const problems = errors.map(e => `line ${e.line}: ${e.message} ("${e.text}")`);
        let applied = 0;
        for (const c of commands) {
            try {
                await this.apply(c);
                applied++;
            } catch (e) {
                problems.push(`line ${c.line}: ${e.message} ("${c.text}")`);
            }
        }
        if (problems.length) {
            this.status(`${applied} applied, ${problems.length} problem(s): ${problems.join(' | ')}`, true);
        } else if (applied) {
            this.status(`${applied} command${applied === 1 ? '' : 's'} applied.`);
        } else {
            this.status('Nothing to do.');
        }
        return { applied, errors: problems };
    }

    async apply(c) {
        switch (c.cmd) {
            case 'show': return this._show(c.ply);
            case 'show_fen': return this._showFen(c.fen);
            case 'arrows': return this._arrows(c.arrows);
            case 'highlight': return this._highlight(c.squares);
            case 'ghost': return this._ghost(c.ghosts);
            case 'variation': return this._variation(c.moves);
            case 'clear': return this.ui.board.clearBoardElements();
            default: throw new Error(`unknown command ${c.cmd}`);
        }
    }

    // ---- show / show fen ---------------------------------------------------

    _show(ply) {
        const tree = this.ui.moveTree;
        const last = tree.mainline.length - 1;
        if (ply > last) throw new Error(`ply ${ply} is out of range (this game has plies 0 to ${last})`);
        const target = tree.mainline[ply];
        const nav = this.ui.moveNavigator;
        if (this.detached) {
            this.resyncIfDetached();
            if (tree.currentNode.id === target.id) return;
            if (target.id === 'root') return nav.handleRestart();
            return nav.navigateToTargetPosition(target);
        }
        if (target.id === 'root') {
            if (tree.currentNode.id !== 'root') nav.handleRestart();
            return;
        }
        nav.handleTreeNodeClick(target);
    }

    _showFen(fen) {
        this.ui.board.fen(fen);
        this._setDetached(true);
    }

    _setDetached(on) {
        this.detached = on;
        $('#cmd-back').prop('hidden', !on);
        if (on) {
            this.ui.board.setOption({ isInteractive: false });
            this.status('Showing a custom position, not part of the game. Panels below still describe the game. Tap "Back to game" to return.');
        } else if (this.ui.analysis) {
            this.ui.board.setOption({ isInteractive: true });
        }
    }

    /** If a custom position is showing, put the board back on the current game position. */
    resyncIfDetached() {
        if (!this.detached) return;
        this.ui.board.fen(this.ui.moveTree.currentNode.fen);
        this._setDetached(false);
    }

    // ---- arrows / highlights / ghosts -------------------------------------

    _index(sq) {
        const b = this.ui.board;
        return b.algebraicToIndex(sq, b.flipped);
    }

    _arrows(arrows) {
        const b = this.ui.board;
        for (const { from, to } of arrows) {
            const f = this._index(from), t = this._index(to);
            // createArrow toggles, so only call it when the arrow is not already there
            if (!b.arrows.some(([s, e]) => s === f && e === t)) b.createArrow(b.getSquare(f), b.getSquare(t));
        }
    }

    _highlight(squares) {
        const b = this.ui.board;
        for (const sq of squares) {
            const i = this._index(sq);
            if (!b.highlights.includes(i)) b._highlight(b.getSquare(i));
        }
    }

    _ghost(ghosts) {
        const b = this.ui.board;
        if (!this.$ghostLayer || !this.$ghostLayer.parent().length) {
            this.$ghostLayer = $('<div class="ghost-layer"></div>').appendTo(`#${b.id}`);
        }
        for (const g of ghosts) {
            const i = this._index(g.square);
            const cached = b.pieceCache && b.pieceCache[`${g.color}_${g.type}`];
            const src = cached ? cached.src : b._getPieceUrl(g.color, g.type);
            $('<img class="ghost-piece" alt="ghost">')
                .attr('src', src)
                .css({ left: `${(i % 8) * 12.5}%`, top: `${Math.floor(i / 8) * 12.5}%` })
                .appendTo(this.$ghostLayer);
        }
    }

    _clearGhosts() {
        if (this.$ghostLayer) this.$ghostLayer.empty();
    }

    // ---- variation ---------------------------------------------------------

    _variation(moves) {
        this.resyncIfDetached();
        const ui = this.ui, nav = ui.moveNavigator, board = ui.board;
        for (const san of moves) {
            const here = ui.moveTree.currentNode;
            const chess = new Chess(here.fen);
            let mv;
            try { mv = chess.move(san); } catch (e) { mv = null; }
            if (!mv) throw new Error(`"${san}" is not a legal move in the position after ply ${ui.moveTree.getNodeIndex(here) >= 0 ? ui.moveTree.getNodeIndex(here) : '(side line)'}`);
            board.move(mv, false, undefined, mv.before, false, mv.promotion, false);
            nav.handleUserMove(mv);
        }
    }
}
