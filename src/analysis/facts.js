// Fact layer: objective, mechanical measurements for every position of a game.
//
// RULE: this file measures; it never judges. No scores, no "good/bad" labels.
// Every number here can be re-derived by counting squares and pieces.
//
// Definitions used (also written into the dossier so an AI reader knows them):
//  - mobility: number of legal moves the side would have. For the side NOT to
//    move, the same position is evaluated as if it were that side's turn.
//  - hanging: a piece (not a king) that the opponent can win material on by
//    capturing it first, according to a static exchange evaluation (SEE) that
//    follows captures and x-rays on that square. Pins are ignored.
//  - isolated: pawn with no friendly pawn on either adjacent file.
//  - doubled: every pawn standing on a file that holds 2+ friendly pawns.
//  - passed: no enemy pawn on the same or adjacent files ahead of it.
//  - backward: not isolated, no friendly pawn on an adjacent file level with
//    or behind it, and the square in front of it is attacked by an enemy pawn.
//  - connected: has a friendly pawn beside it (same rank, adjacent file) or
//    diagonally behind or ahead of it (adjacent file, one rank away), i.e.
//    side-by-side pawns and pawn chains, for both the supporter and the supported.
//  - islands: number of groups of neighbouring files that contain friendly pawns.
//  - pawn_shield: of the three files king-file-1..king-file+1, how many have a
//    friendly pawn 1 or 2 ranks directly in front of the king.
//  - open_files_toward_king: those three files with no pawn of either colour.
//  - semi_open_files_toward_king: those three files with no friendly pawn but
//    an enemy pawn.
//  - king zone: the king's square plus the squares next to it. attackers =
//    distinct enemy pieces (not king) attacking any zone square; defenders =
//    distinct friendly pieces (not king) guarding any zone square.
//  - material: pawn 1, knight 3, bishop 3, rook 5, queen 9 per side (no kings).

import { Chess } from '../../libs/chess.js';
import { GamePhase } from '../classification/GamePhase.js';
import { chessOpeningTree } from '../data/openings.js';
import { evalForPosition, candidatesFromLines, moverLossCp } from './evals.js';

const FILES = 'abcdefgh';
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const NAME = { w: 'white', b: 'black' };
const OTHER = { w: 'b', b: 'w' };

const sqName = (f, r) => FILES[f] + (r + 1);
const onBoard = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;

// ---------------------------------------------------------------------------
// Board model: b[f][r] = { t: 'p'|'n'|..., c: 'w'|'b' } or null. r=0 is rank 1.
// ---------------------------------------------------------------------------
function modelBoard(chess) {
    const b = Array.from({ length: 8 }, () => Array(8).fill(null));
    chess.board().forEach((row, i) => {
        row.forEach((p, f) => {
            if (p) b[f][7 - i] = { t: p.type, c: p.color };
        });
    });
    return b;
}

const KNIGHT_D = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const KING_D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** All pieces of `color` that attack square (tf,tr) with the current occupancy. */
function attackersOf(b, tf, tr, color) {
    const out = [];
    // pawns: a white pawn on (f±1, r-1) attacks (f, r)
    const pr = color === 'w' ? tr - 1 : tr + 1;
    for (const df of [-1, 1]) {
        const f = tf + df;
        if (onBoard(f, pr) && b[f][pr] && b[f][pr].c === color && b[f][pr].t === 'p') out.push({ f, r: pr, t: 'p' });
    }
    for (const [df, dr] of KNIGHT_D) {
        const f = tf + df, r = tr + dr;
        if (onBoard(f, r) && b[f][r] && b[f][r].c === color && b[f][r].t === 'n') out.push({ f, r, t: 'n' });
    }
    for (const [df, dr] of KING_D) {
        const f = tf + df, r = tr + dr;
        if (onBoard(f, r) && b[f][r] && b[f][r].c === color && b[f][r].t === 'k') out.push({ f, r, t: 'k' });
    }
    const slide = (dirs, kinds) => {
        for (const [df, dr] of dirs) {
            let f = tf + df, r = tr + dr;
            while (onBoard(f, r)) {
                const p = b[f][r];
                if (p) {
                    if (p.c === color && kinds.includes(p.t)) out.push({ f, r, t: p.t });
                    break;
                }
                f += df; r += dr;
            }
        }
    };
    slide(DIAG, ['b', 'q']);
    slide(ORTHO, ['r', 'q']);
    return out;
}

/**
 * Static exchange evaluation for the piece standing on (tf,tr): how many
 * pawn-units the OPPONENT nets by capturing it first (>= 0). Captures are made
 * least-valuable-attacker first; x-rays appear because attackers are
 * recomputed after each capture. A king may only capture if nothing recaptures.
 */
function seeOnSquare(b0, tf, tr) {
    const target = b0[tf][tr];
    if (!target) return 0;
    const b = b0.map(col => col.slice());
    let side = OTHER[target.c];
    let victim = VALUE[target.t];
    const gains = [];
    for (;;) {
        const atk = attackersOf(b, tf, tr, side);
        if (!atk.length) break;
        atk.sort((x, y) => VALUE[x.t] - VALUE[y.t]);
        let pick = atk[0];
        if (pick.t === 'k' && attackersOf(b, tf, tr, OTHER[side]).length) break; // illegal king capture
        gains.push(victim);
        victim = VALUE[pick.t];
        b[pick.f][pick.r] = null;
        // the capturing piece now stands on the target square
        b[tf][tr] = { t: pick.t, c: side };
        side = OTHER[side];
    }
    let net = 0;
    for (let k = gains.length - 1; k >= 0; k--) net = Math.max(0, gains[k] - net);
    return net;
}

// ---------------------------------------------------------------------------
// Individual fact groups
// ---------------------------------------------------------------------------
function hangingFor(b, color) {
    const out = [];
    for (let f = 0; f < 8; f++) {
        for (let r = 0; r < 8; r++) {
            const p = b[f][r];
            if (!p || p.c !== color || p.t === 'k') continue;
            if (!attackersOf(b, f, r, OTHER[color]).length) continue;
            if (seeOnSquare(b, f, r) > 0) out.push(sqName(f, r));
        }
    }
    return out;
}

function pawnStructureFor(b, color) {
    const enemy = OTHER[color];
    const dir = color === 'w' ? 1 : -1; // direction pawns advance
    const pawns = [];
    const filesWith = new Set();
    const countByFile = Array(8).fill(0);
    for (let f = 0; f < 8; f++) {
        for (let r = 0; r < 8; r++) {
            const p = b[f][r];
            if (p && p.t === 'p' && p.c === color) { pawns.push({ f, r }); filesWith.add(f); countByFile[f]++; }
        }
    }
    const enemyPawnAt = (f, r) => onBoard(f, r) && b[f][r] && b[f][r].t === 'p' && b[f][r].c === enemy;
    const ownPawnAt = (f, r) => onBoard(f, r) && b[f][r] && b[f][r].t === 'p' && b[f][r].c === color;

    const isolated = [], doubled = [], passed = [], backward = [], connected = [];
    for (const { f, r } of pawns) {
        const name = sqName(f, r);
        const hasNeighbourFile = filesWith.has(f - 1) || filesWith.has(f + 1);
        const isIsolated = !hasNeighbourFile;
        if (isIsolated) isolated.push(name);
        if (countByFile[f] >= 2) doubled.push(name);

        // passed: no enemy pawn on files f-1..f+1 strictly ahead
        let isPassed = true;
        for (let df = -1; df <= 1 && isPassed; df++) {
            for (let rr = r + dir; rr >= 0 && rr < 8; rr += dir) {
                if (enemyPawnAt(f + df, rr)) { isPassed = false; break; }
            }
        }
        if (isPassed) passed.push(name);

        // connected: pawn beside it, or diagonally behind / ahead of it
        const isConnected = [-1, 1].some(df => ownPawnAt(f + df, r) || ownPawnAt(f + df, r - dir) || ownPawnAt(f + df, r + dir));
        if (isConnected) connected.push(name);

        // backward
        if (!isIsolated) {
            let supportable = false; // friendly pawn on adjacent file level with or behind
            for (const df of [-1, 1]) {
                for (let rr = r; rr >= 0 && rr < 8; rr -= dir) {
                    if (ownPawnAt(f + df, rr)) { supportable = true; }
                }
            }
            if (!supportable) {
                const stopR = r + dir;
                // enemy pawn attacks (f, stopR) from (f±1, stopR+dir)
                if (onBoard(f, stopR) && (enemyPawnAt(f - 1, stopR + dir) || enemyPawnAt(f + 1, stopR + dir))) {
                    backward.push(name);
                }
            }
        }
    }
    let islands = 0;
    for (let f = 0; f < 8; f++) if (filesWith.has(f) && !filesWith.has(f - 1)) islands++;
    return { isolated, doubled, passed, backward, connected, islands };
}

function kingSafetyFor(b, color) {
    const enemy = OTHER[color];
    let kf = -1, kr = -1;
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
        if (b[f][r] && b[f][r].t === 'k' && b[f][r].c === color) { kf = f; kr = r; }
    }
    if (kf < 0) return { pawn_shield: 0, open_files_toward_king: [], semi_open_files_toward_king: [], attackers: 0, defenders: 0 };

    const dir = color === 'w' ? 1 : -1;
    let shield = 0;
    const open = [], semi = [];
    for (let f = kf - 1; f <= kf + 1; f++) {
        if (f < 0 || f > 7) continue;
        let own = false, theirs = false;
        for (let r = 0; r < 8; r++) {
            const p = b[f][r];
            if (p && p.t === 'p') { if (p.c === color) own = true; else theirs = true; }
        }
        if (!own && !theirs) open.push(FILES[f]);
        else if (!own && theirs) semi.push(FILES[f]);
        for (const step of [1, 2]) {
            const r = kr + dir * step;
            if (onBoard(f, r) && b[f][r] && b[f][r].t === 'p' && b[f][r].c === color) { shield++; break; }
        }
    }
    const atk = new Set(), def = new Set();
    for (let f = kf - 1; f <= kf + 1; f++) {
        for (let r = kr - 1; r <= kr + 1; r++) {
            if (!onBoard(f, r)) continue;
            for (const a of attackersOf(b, f, r, enemy)) if (a.t !== 'k') atk.add(sqName(a.f, a.r));
            for (const d of attackersOf(b, f, r, color)) if (d.t !== 'k') def.add(sqName(d.f, d.r));
        }
    }
    return { pawn_shield: shield, open_files_toward_king: open, semi_open_files_toward_king: semi, attackers: atk.size, defenders: def.size };
}

function materialFor(b, color) {
    let total = 0;
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
        const p = b[f][r];
        if (p && p.c === color && p.t !== 'k') total += VALUE[p.t];
    }
    return total;
}

function mobilityBoth(chess) {
    const fen = chess.fen();
    const turn = chess.turn();
    const own = chess.moves().length;
    let other = null;
    try {
        const parts = fen.split(' ');
        parts[1] = OTHER[turn];
        parts[3] = '-'; // en passant belongs to the original mover only
        other = new Chess(parts.join(' ')).moves().length;
    } catch (e) {
        other = null;
    }
    return { white: turn === 'w' ? own : other, black: turn === 'b' ? own : other };
}

/** All per-position facts for the position currently on `chess`. */
export function positionFacts(chess) {
    const b = modelBoard(chess);
    const verbose = chess.moves({ verbose: true });
    return {
        flags: {
            in_check: chess.inCheck(),
            capture_available: verbose.some(m => m.captured !== undefined),
            material: { white: materialFor(b, 'w'), black: materialFor(b, 'b') },
        },
        mobility: mobilityBoth(chess),
        hanging: { white: hangingFor(b, 'w'), black: hangingFor(b, 'b') },
        pawn_structure: { white: pawnStructureFor(b, 'w'), black: pawnStructureFor(b, 'b') },
        king_safety: { white: kingSafetyFor(b, 'w'), black: kingSafetyFor(b, 'b') },
    };
}

// ---------------------------------------------------------------------------
// Opening + phases
// ---------------------------------------------------------------------------

/** Deepest match of the game's moves in the bundled ECO table. */
export function identifyOpening(sans) {
    let node = chessOpeningTree;
    let found = { eco: null, name: null, ply_reached: null };
    if (node._metadata) found = { eco: node._metadata.eco, name: node._metadata.name, ply_reached: 0 };
    for (let i = 0; i < sans.length; i++) {
        node = node[sans[i]];
        if (!node) break;
        if (node._metadata) found = { eco: node._metadata.eco, name: node._metadata.name, ply_reached: i + 1 };
    }
    return found;
}

/** Phase boundaries, reusing Centichess's own GamePhase detector. */
export function phaseBoundaries(sans) {
    let phases = [];
    try { phases = GamePhase.getPhases(sans); } catch (e) { phases = []; }
    const mid = phases.find(p => p.phase === 'middlegame');
    const end = phases.find(p => p.phase === 'endgame');
    // GamePhase reports the first ply of the new phase; "end ply" = the ply before it.
    const openingEnd = mid ? mid.ply - 1 : (end ? end.ply - 1 : null);
    const middleEnd = (mid && end) ? end.ply - 1 : null;
    return { opening_end_ply: openingEnd, middlegame_end_ply: middleEnd, method: 'heuristic-v1' };
}

// ---------------------------------------------------------------------------
// "What changed at this swing"
// ---------------------------------------------------------------------------
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function diffFacts(prev, cur, mover, lossCp) {
    const added = (curList, prevList) => curList.filter(s => !prevList.includes(s));
    const changed = [];
    for (const side of ['white', 'black']) {
        for (const key of ['isolated', 'doubled', 'passed', 'backward', 'connected']) {
            if (!sameList(prev.pawn_structure[side][key], cur.pawn_structure[side][key])) changed.push(`${side}.${key}`);
        }
        if (prev.pawn_structure[side].islands !== cur.pawn_structure[side].islands) changed.push(`${side}.islands`);
    }
    return {
        mover,
        loss_cp: lossCp,
        mobility_delta: {
            white: (cur.mobility.white ?? 0) - (prev.mobility.white ?? 0),
            black: (cur.mobility.black ?? 0) - (prev.mobility.black ?? 0),
        },
        hanging_added: {
            white: added(cur.hanging.white, prev.hanging.white),
            black: added(cur.hanging.black, prev.hanging.black),
        },
        hanging_removed: {
            white: added(prev.hanging.white, cur.hanging.white),
            black: added(prev.hanging.black, cur.hanging.black),
        },
        pawn_structure_changed: changed,
        king_shield_delta: {
            white: cur.king_safety.white.pawn_shield - prev.king_safety.white.pawn_shield,
            black: cur.king_safety.black.pawn_shield - prev.king_safety.black.pawn_shield,
        },
        king_attackers_delta: {
            white: cur.king_safety.white.attackers - prev.king_safety.white.attackers,
            black: cur.king_safety.black.attackers - prev.king_safety.black.attackers,
        },
    };
}

// ---------------------------------------------------------------------------
// Whole game
// ---------------------------------------------------------------------------

/**
 * Build the per-ply records (dossier `plies` shape) for a whole game.
 *
 * @param {Object} args
 * @param {string[]} args.sans   moves in SAN, in order
 * @param {Array}    args.lines  engine lines per position: lines[0] = start
 *                               position, lines[i] = position after move i.
 *                               Missing entries are allowed (eval becomes null).
 * @param {number}   [args.threshold=100] eval drop (cp) that triggers change_from_prev
 * @returns {{opening, phases, plies}}
 */
export function buildGameFacts({ sans, lines = [], threshold = 100 }) {
    const chess = new Chess();
    const plies = [];

    const addPly = (ply, move) => {
        const fen = chess.fen();
        const facts = positionFacts(chess);
        plies.push({
            ply,
            fen,
            move_san: move ? move.san : null,
            move_uci: move ? move.from + move.to + (move.promotion || '') : null,
            eval: evalForPosition(fen, lines[ply]),
            ...facts,
            candidates: candidatesFromLines(fen, lines[ply]),
            change_from_prev: null,
        });
    };

    addPly(0, null);
    for (let i = 0; i < sans.length; i++) {
        const move = chess.move(sans[i]);
        if (!move) break;
        addPly(i + 1, move);
        const cur = plies[i + 1];
        const prev = plies[i];
        const mover = move.color === 'w' ? 'white' : 'black';
        const loss = moverLossCp(prev.eval, cur.eval, mover);
        if (loss !== null && loss >= threshold) {
            cur.change_from_prev = diffFacts(prev, cur, mover, loss);
        }
    }

    const usedSans = plies.slice(1).map(p => p.move_san);
    return {
        opening: identifyOpening(usedSans),
        phases: phaseBoundaries(usedSans),
        plies,
    };
}

export { START_FEN };
