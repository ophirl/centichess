// The evaluate_position tool: lets the model ask the in-browser engine about any line.
// Pure helpers here (testable in node); the engine itself is in analyzer.js.

import { Chess } from '../../libs/chess.js';
import { linesRows } from './engineLines.js';
import { positionFacts } from '../analysis/facts.js';

export const MAX_TOOL_ROUNDS = 5;
export const DEFAULT_DEPTH = 12;

export const TOOLS = [{
    name: 'evaluate_position',
    description: "Runs the chess engine (Stockfish, in the user's browser) and returns its best lines with evaluations from White's view. Moves are played from the position currently on the user's board unless fen is given.",
    input_schema: {
        type: 'object',
        properties: {
            moves: { type: 'string', description: "Optional moves in SAN to play first, e.g. 'Qh5 Nc6 Bc4' (move numbers allowed). Omit to evaluate the starting position itself." },
            fen: { type: 'string', description: "Optional FEN to start from instead of the user's current board position." },
            depth: { type: 'integer', minimum: 8, maximum: 16, description: 'Search depth, default 12 (fast); use more only when it matters.' },
        },
    },
}];

/** Works out which position to evaluate. Returns { fen, played, depth } or { error }. */
export const SAVE_NOTE_TOOL = {
    name: 'save_note',
    description: "Saves one short note (max 300 characters) to your persistent notebook, which is shown to you at the start of future sessions. Use for the person's rules/preferences and durable patterns in their play. Never store secrets or personal details.",
    input_schema: { type: 'object', properties: { note: { type: 'string', description: 'One short sentence.' } }, required: ['note'] },
};
TOOLS.push(SAVE_NOTE_TOOL);

export const FACTS_TOOL = {
    name: 'position_facts',
    description: "Returns measured facts (not opinions) about a position: material, mobility, hanging pieces, pawn structure (isolated, doubled, passed, backward pawns) and king safety for both sides. Instant, no engine. Use it to explain WHY a position is good or bad with concrete things, instead of guessing. Moves are played from the position on the user's board unless fen is given.",
    input_schema: {
        type: 'object',
        properties: {
            moves: { type: 'string', description: "Optional SAN moves to play first, e.g. 'Nf5 gxf5'." },
            fen: { type: 'string', description: "Optional FEN to use instead of the user's current board position." },
        },
    },
};
TOOLS.push(FACTS_TOOL);

export function formatFactsResult({ fen, played }) {
    const c = new Chess(fen);
    const f = positionFacts(c);
    const head = `${played.length ? 'After ' + played.join(' ') + ': ' : ''}${c.turn() === 'w' ? 'White' : 'Black'} to move. Measured facts (counts, not judgements):`;
    return `${head}\n${JSON.stringify(f)}`;
}

export function resolveToolInput(input, currentFen) {
    const inp = input && typeof input === 'object' ? input : {};
    const depth = Math.min(16, Math.max(8, Math.round(Number(inp.depth)) || DEFAULT_DEPTH));
    let chess;
    try { chess = new Chess(inp.fen ? String(inp.fen).trim() : currentFen); }
    catch { return { error: 'That FEN is not a valid position.' }; }
    const played = [];
    const moves = String(inp.moves || '').replace(/\d+\s*\.(\.\.)?/g, ' ').split(/\s+/).filter(Boolean);
    for (const san of moves) {
        let m = null;
        try { m = chess.move(san); } catch { m = null; }
        if (!m) return { error: `Illegal or unreadable move "${san}" after ${played.join(' ') || 'the starting position'}.` };
        played.push(m.san);
    }
    return { fen: chess.fen(), played, depth };
}

export function gameOverText(fen) {
    const c = new Chess(fen);
    if (c.isCheckmate()) return `Checkmate: ${c.turn() === 'w' ? 'Black' : 'White'} has won.`;
    if (c.isStalemate()) return 'Stalemate: a draw.';
    if (c.isGameOver()) return 'The game is drawn.';
    return '';
}

export function formatToolResult({ fen, played, depth, lines }) {
    const c = new Chess(fen);
    const head = `${played.length ? 'After ' + played.join(' ') + ': ' : ''}${c.turn() === 'w' ? 'White' : 'Black'} to move. Depth ${depth}. Evaluations are from White's view (positive = White better).`;
    const rows = linesRows(fen, lines);
    return rows.length ? `${head}\nEngine lines, best first:\n${rows.join('\n')}` : `${head}\nThe engine returned no lines.`;
}
