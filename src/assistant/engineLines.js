// Turns the engine's top lines for the position being viewed into short text for the coach,
// so it can describe and show full continuations (the dossier only has the first move).

import { Chess } from '../../libs/chess.js';

const MAX_PLIES = 8;

function fmt(line) {
    if (line.type === 'mate') return `mate in ${Math.abs(line.score)} for ${line.score > 0 ? 'White' : 'Black'}`;
    const v = line.score / 100;
    return (v > 0 ? '+' : '') + v.toFixed(2);
}

/** SAN with move numbers, e.g. "3. Qh5+ g6 4. Qxe5" ; starts from `fen`. */
export function pvToText(fen, pv, maxPlies = MAX_PLIES) {
    const c = new Chess(fen);
    const out = [];
    for (const uci of (pv || []).slice(0, maxPlies)) {
        let m;
        try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined }); } catch { m = null; }
        if (!m) break;
        out.push(m);
    }
    // numbering
    const start = new Chess(fen);
    let n = Number(fen.split(' ')[5]) || 1;
    let white = start.turn() === 'w';
    const parts = [];
    out.forEach((m, i) => {
        if (white) parts.push(`${n}. ${m.san}`);
        else parts.push(i === 0 ? `${n}... ${m.san}` : m.san);
        if (!white) n++;
        white = !white;
    });
    return parts.join(' ');
}

/** Numbered rows for up to 3 engine lines (evals are from White's side). */
export function linesRows(fen, lines) {
    if (!fen || !lines || !lines.length) return [];
    const sorted = [...lines].sort((a, b) => a.id - b.id).slice(0, 3);
    return sorted.map((l, i) => `${i + 1}) ${fmt(l)} (White's view): ${pvToText(fen, l.pv)}`).filter(r => !r.endsWith(': '));
}

/** Text block with up to 3 engine lines, or '' if none. */
export function engineLinesText(fen, lines) {
    const rows = linesRows(fen, lines);
    return rows.length ? `[Engine lines for this position, best first:\n${rows.join('\n')}]` : '';
}
