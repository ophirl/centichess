// Dossier exporter: turns one analysed game into
//   (a) JSON that follows dossier.schema.json (schema_version "1.0"), and
//   (b) a self-contained Markdown document an AI chat can read cold.
// No DOM or network use here, so it can run (and be tested) anywhere.

import { Chess } from '../../libs/chess.js';
import { dossierSchema } from './dossierSchema.js';
import { validateAgainstSchema } from './jsonSchemaLite.js';

export const SWING_THRESHOLD_CP = 100;

// ---------------------------------------------------------------------------
// JSON
// ---------------------------------------------------------------------------

function parseHeaders(pgn) {
    try {
        const c = new Chess();
        c.loadPgn(pgn);
        const out = {};
        for (const [k, v] of Object.entries(c.header())) {
            if (v !== null && v !== undefined && String(v) !== '') out[k] = String(v);
        }
        return out;
    } catch (e) {
        return {};
    }
}

/** "Stockfish 17 Lite" -> { name: "Stockfish", version: "17 Lite" } */
function splitEngineLabel(label) {
    const m = /^(\S+)\s+(.+)$/.exec(label || '');
    return m ? { name: m[1], version: m[2] } : { name: label || 'unknown', version: 'unknown' };
}

const simpleEval = e => ({ cp: e.cp, mate: e.mate });

function buildSwings(plies, userSide) {
    const swings = [];
    for (let i = 1; i < plies.length; i++) {
        const cur = plies[i];
        const c = cur.change_from_prev;
        if (!c) continue;
        const prev = plies[i - 1];
        swings.push({
            ply: cur.ply,
            move_number: Math.ceil(cur.ply / 2),
            side: c.mover,
            move_san: cur.move_san,
            eval_before: simpleEval(prev.eval),
            eval_after: simpleEval(cur.eval),
            engine_preferred_uci: prev.eval.best_uci,
            engine_preferred_san: prev.eval.best_san,
            loss_cp: c.loss_cp,
            is_user_move: userSide !== null && c.mover === userSide,
            fen_before: prev.fen,
        });
    }
    swings.sort((a, b) => b.loss_cp - a.loss_cp || a.ply - b.ply);
    return swings;
}

/**
 * @param {Object} args
 * @param {string} args.pgn
 * @param {Object} args.facts        result of buildGameFacts
 * @param {string} args.engineLabel  e.g. "Stockfish 17 Lite"
 * @param {number} args.depth        search depth used
 * @param {'white'|'black'|null} args.userSide
 * @param {string} [args.generatedAt] ISO time (defaults to now)
 */
export function buildDossier({ pgn, facts, engineLabel, depth, userSide = null, generatedAt }) {
    const headers = parseHeaders(pgn);
    const plies = facts.plies;
    const moves = plies.slice(1);
    const eng = splitEngineLabel(engineLabel);
    return {
        schema_version: '1.0',
        generated_at: generatedAt || new Date().toISOString(),
        engine: {
            name: eng.name,
            version: eng.version,
            depth: Number(depth) || 0,
            threads: 1,      // each analysis worker runs a single search thread (Stockfish default)
            hash_mb: 16,     // Centichess does not set Hash, so Stockfish's default of 16 MB applies
            eval_perspective: 'white',
        },
        game: {
            pgn,
            headers,
            moves_san: moves.map(p => p.move_san),
            moves_uci: moves.map(p => p.move_uci),
            result: headers.Result || '*',
            user_side: userSide === 'white' || userSide === 'black' ? userSide : null,
        },
        opening: facts.opening,
        phases: facts.phases,
        plies,
        swings: buildSwings(plies, userSide === 'white' || userSide === 'black' ? userSide : null),
    };
}

/**
 * Validates a dossier against dossier.schema.json (via dossierSchema.js) plus a
 * few rules JSON Schema cannot express. Returns a list of error strings;
 * empty means valid.
 */
export function validateDossier(d) {
    const errors = validateAgainstSchema(d, dossierSchema);
    if (errors.length) return errors;
    d.plies.forEach((p, i) => {
        if (p.ply !== i) errors.push(`plies[${i}].ply is ${p.ply}, expected ${i}`);
        if (p.eval.cp !== null && p.eval.mate !== null) errors.push(`plies[${i}].eval has both cp and mate`);
    });
    if (d.plies.length !== d.game.moves_san.length + 1) errors.push('plies length must equal moves + 1');
    d.swings.forEach((s, i) => {
        if (i > 0 && s.loss_cp > d.swings[i - 1].loss_cp) errors.push(`swings not sorted by loss_cp at index ${i}`);
    });
    return errors;
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

export function fmtEval(e) {
    if (!e) return 'n/a';
    if (e.mate === 0) return e.mate_giver === 'white' ? 'checkmate, White wins' : 'checkmate, Black wins';
    if (e.mate !== null && e.mate !== undefined) return e.mate > 0 ? `M${e.mate}` : `-M${Math.abs(e.mate)}`;
    if (e.cp === null || e.cp === undefined) return 'n/a';
    const p = (e.cp / 100).toFixed(2);
    return e.cp > 0 ? `+${p}` : p;
}

const sq = a => (a && a.length ? a.join(' ') : '-');
const pawns = cp => (cp / 100).toFixed(2);
// A swing involving a forced mate is not a meaningful number of pawns.
const lossText = cp => (cp >= 5000 ? 'a forced mate was allowed or missed (not measured in pawns)' : `${pawns(cp)} pawns`);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

function moveLabel(plyNumber, side, san) {
    const n = Math.ceil(plyNumber / 2);
    return side === 'white' ? `${n}. ${san}` : `${n}... ${san}`;
}

function swingLine(s, plies) {
    const c = plies[s.ply].change_from_prev;
    const who = s.is_user_move ? ' (your move)' : '';
    let out = `- **${moveLabel(s.ply, s.side, s.move_san)}**${who} [ply ${s.ply}]: eval ${fmtEval(s.eval_before)} -> ${fmtEval(s.eval_after)}, `
        + `loss: ${lossText(s.loss_cp)}. Engine preferred: ${s.engine_preferred_san || 'n/a'}.`;
    out += `\n  - Position before the move: \`${s.fen_before}\``;
    if (c) {
        const ch = [];
        ch.push(`mobility change W ${c.mobility_delta.white >= 0 ? '+' : ''}${c.mobility_delta.white}, B ${c.mobility_delta.black >= 0 ? '+' : ''}${c.mobility_delta.black}`);
        const ha = [];
        if (c.hanging_added.white.length) ha.push(`White: ${sq(c.hanging_added.white)}`);
        if (c.hanging_added.black.length) ha.push(`Black: ${sq(c.hanging_added.black)}`);
        ch.push(`newly hanging: ${ha.length ? ha.join('; ') : 'none'}`);
        ch.push(`pawn structure changed: ${c.pawn_structure_changed.length ? c.pawn_structure_changed.join(', ') : 'none'}`);
        ch.push(`king shield change W ${c.king_shield_delta.white >= 0 ? '+' : ''}${c.king_shield_delta.white}, B ${c.king_shield_delta.black >= 0 ? '+' : ''}${c.king_shield_delta.black}`);
        out += `\n  - Measured changes vs previous position: ${ch.join('; ')}.`;
    }
    return out;
}

function moveListLines(d) {
    const lines = [];
    const moves = d.plies.slice(1);
    for (let i = 0; i < moves.length; i += 2) {
        const w = moves[i], b = moves[i + 1];
        let line = `${Math.ceil(w.ply / 2)}. ${w.move_san} (${fmtEval(w.eval)})`;
        if (b) line += `  ${b.move_san} (${fmtEval(b.eval)})`;
        lines.push(line);
    }
    return lines;
}

function verboseTable(d) {
    const rows = [
        '| Ply | Move | Eval | Mobility W/B | Material W/B | Hanging W | Hanging B | Pawns W (iso/dbl/pass/back/conn/islands) | Pawns B | King W (shield/open/semi-open/atk/def) | King B |',
        '|---|---|---|---|---|---|---|---|---|---|---|',
    ];
    const ps = s => `${sq(s.isolated)}/${sq(s.doubled)}/${sq(s.passed)}/${sq(s.backward)}/${sq(s.connected || [])}/${s.islands}`;
    const ks = k => `${k.pawn_shield}/${sq(k.open_files_toward_king)}/${sq(k.semi_open_files_toward_king || [])}/${k.attackers}/${k.defenders}`;
    for (const p of d.plies) {
        rows.push(`| ${p.ply} | ${p.move_san || 'start'} | ${fmtEval(p.eval)} | ${p.mobility.white ?? '-'}/${p.mobility.black ?? '-'} | ${p.flags.material.white}/${p.flags.material.black} | ${sq(p.hanging.white)} | ${sq(p.hanging.black)} | ${ps(p.pawn_structure.white)} | ${ps(p.pawn_structure.black)} | ${ks(p.king_safety.white)} | ${ks(p.king_safety.black)} |`);
    }
    return rows.join('\n');
}

/**
 * @param {Object} d   a dossier from buildDossier
 * @param {{verbose?: boolean}} [opts]
 */
export function dossierToMarkdown(d, { verbose = false } = {}) {
    const h = d.game.headers;
    const white = h.White || 'White', black = h.Black || 'Black';
    const out = [];

    // 1. Header block
    out.push(`# Chess game dossier: ${white} vs ${black}`, '');
    out.push(`- **White:** ${white}${h.WhiteElo ? ` (${h.WhiteElo})` : ''}`);
    out.push(`- **Black:** ${black}${h.BlackElo ? ` (${h.BlackElo})` : ''}`);
    out.push(`- **Result:** ${d.game.result}`);
    out.push(`- **Time control:** ${h.TimeControl || 'unknown'}`);
    out.push(`- **Date:** ${h.Date || 'unknown'}`);
    if (h.Event) out.push(`- **Event:** ${h.Event}${h.Site ? ` (${h.Site})` : ''}`);
    out.push(`- **Opening:** ${d.opening.name ? `${d.opening.eco} ${d.opening.name} (matched through ply ${d.opening.ply_reached})` : 'not found in the ECO table'}`);
    out.push(`- **The person asking about this game played:** ${d.game.user_side ? cap(d.game.user_side) : 'not stated'}`);
    out.push('');

    // 2. Game summary
    const nMoves = d.game.moves_san.length;
    out.push('## Game summary', '');
    out.push(`- ${nMoves} plies (half-moves), about ${Math.ceil(nMoves / 2)} full moves.`);
    out.push(`- Engine: ${d.engine.name} ${d.engine.version}, search depth ${d.engine.depth}. All evaluations are from White's perspective.`);
    const ph = d.phases;
    out.push(`- Phase boundaries (heuristic): last opening ply ${ph.opening_end_ply ?? 'not detected'}; last middlegame ply ${ph.middlegame_end_ply ?? 'not detected'}.`);
    const unevaluated = d.plies.filter(p => p.eval.cp === null && p.eval.mate === null).length;
    if (unevaluated) out.push(`- WARNING: ${unevaluated} position(s) have no engine evaluation (shown as n/a), so swings around them may be missing.`);
    out.push(`- Swings of ${SWING_THRESHOLD_CP / 100}+ pawns: ${d.swings.length} in total${d.game.user_side ? `, ${d.swings.filter(s => s.is_user_move).length} by you` : ''}.`);
    const top = d.swings.slice(0, 3);
    if (top.length) {
        out.push('- Top swings:');
        for (const s of top) {
            out.push(`  - ${moveLabel(s.ply, s.side, s.move_san)}${s.is_user_move ? ' (your move)' : ''}: ${fmtEval(s.eval_before)} -> ${fmtEval(s.eval_after)}, loss: ${lossText(s.loss_cp)} (engine preferred ${s.engine_preferred_san || 'n/a'})`);
        }
    } else {
        out.push('- No swings of that size.');
    }
    out.push('');

    // 3. Swing list
    out.push('## Swing list', '');
    out.push(`Every move that lost ${SWING_THRESHOLD_CP / 100}+ pawns for the side that played it, largest first. "Loss" is measured for the side that moved.`, '');
    const plies = d.plies;
    if (!d.swings.length) {
        out.push('_None._', '');
    } else if (d.game.user_side) {
        const mine = d.swings.filter(s => s.is_user_move), theirs = d.swings.filter(s => !s.is_user_move);
        out.push(`### Your swings (${cap(d.game.user_side)})`, '');
        out.push(...(mine.length ? mine.map(s => swingLine(s, plies)) : ['_None._']), '');
        out.push('### Opponent swings', '');
        out.push(...(theirs.length ? theirs.map(s => swingLine(s, plies)) : ['_None._']), '');
    } else {
        out.push(...d.swings.map(s => swingLine(s, plies)), '');
    }

    // 4. Move list
    out.push('## Moves with evaluation after each move', '');
    out.push('```');
    out.push(...moveListLines(d));
    out.push('```', '');

    // 5. Optional verbose facts
    if (verbose) {
        out.push('## Per-position facts', '');
        out.push(verboseTable(d), '');
    }

    // Notes + PGN so the document stands alone
    out.push('## Notes for the reader', '');
    out.push('- Evaluations are in pawns from White\'s perspective: positive favours White, negative favours Black. `M3` means White mates in 3, `-M3` means Black mates in 3.');
    out.push('- All facts in this document are measurements produced by counting pieces and squares, not opinions. Interpretation is left to you.');
    out.push('- **Hanging:** a non-king piece the opponent could win material on by capturing first, according to a static exchange evaluation that follows recaptures and x-rays (pins are ignored).');
    out.push('- **Mobility:** number of legal moves a side has (for the side not on move, as if it were their turn).');
    out.push('- **Pawn structure:** isolated = no friendly pawn on adjacent files; doubled = pawns on a file holding 2+ friendly pawns; passed = no enemy pawn ahead on its own or adjacent files; backward = not isolated, no friendly pawn level or behind on adjacent files, and the square ahead is attacked by an enemy pawn; connected = a friendly pawn beside it or diagonally behind/ahead of it; islands = groups of neighbouring files containing friendly pawns.');
    out.push('- **King safety:** pawn shield = of the three files around the king, how many have a friendly pawn 1-2 ranks in front of it; open files = those files with no pawns at all; semi-open = no friendly pawn but an enemy pawn; attackers/defenders = distinct enemy/friendly non-king pieces attacking/guarding any square in the king\'s square or its neighbours.');
    out.push('- A forced mate is treated as roughly +/-100 pawns only when computing the size of a swing.');
    out.push('', '## Optional: pointing at the board', '');
    out.push('If it helps to show the person something on their board, end your reply with commands in ONE code block, one per line. They paste the block into the app\'s "Viewer commands" box. Plies are numbered as in the tables above (ply 1 = White\'s first move, 0 = start position).', '');
    out.push('```');
    out.push('show 24                   jump to the position after ply 24');
    out.push('show fen <fen>            display any position');
    out.push('arrows d4f5,e4e5          draw arrows (from-square then to-square)');
    out.push('highlight f5,e4           highlight squares');
    out.push('ghost f5N                 translucent piece: UPPERCASE = white, lowercase = black (f5N white knight, c6n black knight)');
    out.push('variation 12. Nf3 d5      play moves from the CURRENT position as a side line');
    out.push('clear                     remove arrows, highlights and ghosts');
    out.push('```');
    out.push('Moving to another position (show / variation) clears earlier arrows, so put `show` first and arrows after it.');
    out.push('', '## PGN', '', '```', d.game.pgn.trim(), '```', '');
    out.push(`_Generated ${d.generated_at} · dossier schema ${d.schema_version}_`, '');
    return out.join('\n');
}
