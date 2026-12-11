// Small helpers that turn Centichess's engine output ("lines") into plain,
// White-perspective numbers. Arithmetic only; no interpretation.
//
// Centichess engine lines look like:
//   { id: 1, depth, score, type: "cp" | "mate", pv: ["e2e4", ...] }
// and `score` is ALREADY from White's perspective (Engine.interpret flips it
// for Black), so no sign flipping is done here.

import { Chess } from '../../libs/chess.js';

// A forced mate is converted to a very large centipawn number only when we
// need to subtract two evals (mover loss). Closer mates score slightly higher.
export const MATE_CP = 10000;

export function evalToCp(e) {
    if (!e) return null;
    if (e.mate !== null && e.mate !== undefined) {
        if (e.mate === 0) return null; // handled by caller (checkmate position)
        return Math.sign(e.mate) * (MATE_CP - Math.abs(e.mate));
    }
    return typeof e.cp === 'number' ? e.cp : null;
}

export function uciToSan(fen, uci) {
    if (!uci) return null;
    try {
        const c = new Chess(fen);
        const m = c.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci.length > 4 ? uci[4] : undefined,
        });
        return m ? m.san : null;
    } catch (e) {
        return null;
    }
}

/**
 * Evaluation of one position, in the dossier's `eval` shape.
 * @param {string} fen
 * @param {Array|undefined} lines engine lines for this position
 */
export function evalForPosition(fen, lines) {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
        // Side to move has been mated, so the other side gave mate.
        return {
            cp: null, mate: 0,
            mate_giver: chess.turn() === 'w' ? 'black' : 'white',
            best_uci: null, best_san: null,
        };
    }
    if (chess.isStalemate()) {
        return { cp: 0, mate: null, best_uci: null, best_san: null };
    }
    const top = lines && (lines.find(l => l.id === 1) || lines[0]);
    if (!top) return { cp: null, mate: null, best_uci: null, best_san: null };

    const bestUci = (top.pv && top.pv[0]) || top.uciMove || null;
    return {
        cp: top.type === 'mate' ? null : top.score,
        mate: top.type === 'mate' ? top.score : null,
        best_uci: bestUci,
        best_san: uciToSan(fen, bestUci),
    };
}

/** Top engine lines of a position as candidate moves (Tier 3). */
export function candidatesFromLines(fen, lines) {
    if (!lines) return [];
    return lines
        .slice()
        .sort((a, b) => a.id - b.id)
        .map(l => {
            const uci = (l.pv && l.pv[0]) || l.uciMove || null;
            return {
                uci,
                san: uciToSan(fen, uci),
                cp: l.type === 'mate' ? null : l.score,
                mate: l.type === 'mate' ? l.score : null,
            };
        })
        .filter(c => c.uci);
}

/**
 * How much the side that just moved lost, in centipawns (never negative).
 * `before` / `after` are dossier eval objects (White's perspective).
 */
export function moverLossCp(before, after, mover) {
    const b = before && before.mate === 0 ? null : evalToCp(before);
    let a = evalToCp(after);
    if (after && after.mate === 0) {
        a = (after.mate_giver === 'white' ? 1 : -1) * MATE_CP;
    }
    if (b === null || a === null) return null;
    const diff = mover === 'white' ? b - a : a - b;
    return Math.max(0, Math.round(diff));
}
