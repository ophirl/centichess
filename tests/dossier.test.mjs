// Run with: node tests/dossier.test.mjs
import { readFileSync } from 'node:fs';
import { dossierSchema } from '../src/analysis/dossierSchema.js';
import { buildGameFacts } from '../src/analysis/facts.js';
import { buildDossier, validateDossier, dossierToMarkdown, fmtEval } from '../src/analysis/dossier.js';

let fails = 0;
const ok = (name, cond, extra = '') => { console.log(cond ? 'ok  ' : 'FAIL', name, cond ? '' : extra); if (!cond) fails++; };

// 1. schema file in sync with its source
const onDisk = JSON.parse(readFileSync(new URL('../dossier.schema.json', import.meta.url), 'utf8'));
ok('dossier.schema.json is in sync (run: node tools/generate-schema.mjs)', JSON.stringify(onDisk) === JSON.stringify(dossierSchema));

// 2. a small game with believable engine lines (White's perspective)
const sans = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'];
const evals = [20, 25, 30, 40, 30, -250, null]; // after plies 0..5 as cp; ply 6 = after Nf6 (mate in 1)
const L = (score, pv, type = 'cp') => [{ id: 1, depth: 14, score, type, pv }];
const lines = [
    L(20, ['e2e4']),            // start
    L(25, ['e7e5']),            // after e4
    L(30, ['g1f3']),            // after e5
    L(-150, ['g8f6']),          // after Qh5?!  (white loses 1.8 pawns)
    L(40, ['d2d4']),            // after Nc6
    L(50, ['d7d5']),            // after Bc4
    L(1, ['h5f7'], 'mate'),     // after Nf6 (mate in 1 for white)
    [],                         // checkmate
];
const facts = buildGameFacts({ sans, lines });
const pgn = '[Event "Test"]\n[Site "?"]\n[Date "2026.12.08"]\n[White "Alice"]\n[Black "Bob"]\n[Result "1-0"]\n[WhiteElo "755"]\n[BlackElo "726"]\n[TimeControl "600"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0';
const d = buildDossier({ pgn, facts, engineLabel: 'Stockfish 17 Lite', depth: 14, userSide: 'white', generatedAt: '2026-12-11T00:00:00Z' });

const errs = validateDossier(d);
ok('valid dossier passes validation', errs.length === 0, JSON.stringify(errs));
ok('schema_version 1.0', d.schema_version === '1.0');
ok('engine split', d.engine.name === 'Stockfish' && d.engine.version === '17 Lite' && d.engine.depth === 14);
ok('headers parsed', d.game.headers.White === 'Alice' && d.game.headers.WhiteElo === '755' && d.game.headers.TimeControl === '600');
ok('moves uci', d.game.moves_uci[0] === 'e2e4' && d.game.moves_uci.length === 7);
ok('plies = moves + 1', d.plies.length === 8);
ok('three swings, largest first (Nf6 allows mate, Nc6 and Qh5 each drop ~1.8-1.9)', d.swings.length === 3 && d.swings[0].move_san === 'Nf6' && d.swings[0].loss_cp === 9949 && d.swings[1].move_san === 'Nc6' && d.swings[2].move_san === 'Qh5', JSON.stringify(d.swings.map(s => [s.move_san, s.loss_cp])));
const qh5 = d.swings.find(s => s.move_san === 'Qh5');
ok('Qh5 swing is white, user move, loss 180, engine preferred Nf3', qh5.side === 'white' && qh5.is_user_move === true && qh5.loss_cp === 180 && qh5.engine_preferred_san === 'Nf3', JSON.stringify(qh5));
ok('mate after-eval kept as mate', d.swings[0].eval_after.mate === 1 && d.swings[0].eval_after.cp === null);
const dBlack = buildDossier({ pgn, facts, engineLabel: 'Stockfish 17 Lite', depth: 14, userSide: 'black' });
ok('is_user_move follows user_side', dBlack.swings.find(s => s.move_san === 'Qh5').is_user_move === false && dBlack.swings.find(s => s.move_san === 'Nf6').is_user_move === true);
const dNone = buildDossier({ pgn, facts, engineLabel: 'Stockfish 17 Lite', depth: 14, userSide: null });
ok('null user_side allowed', dNone.game.user_side === null && validateDossier(dNone).length === 0);

// 3. validator really rejects bad data
const bad1 = JSON.parse(JSON.stringify(d)); bad1.plies[1].eval.cp = '25';
ok('string eval rejected', validateDossier(bad1).length > 0);
const bad2 = JSON.parse(JSON.stringify(d)); bad2.schema_version = '2.0';
ok('wrong version rejected', validateDossier(bad2).length > 0);
const bad3 = JSON.parse(JSON.stringify(d)); delete bad3.swings;
ok('missing array rejected', validateDossier(bad3).length > 0);
const bad4 = JSON.parse(JSON.stringify(d)); bad4.plies[2].eval.cp = 10; bad4.plies[2].eval.mate = 3;
ok('cp and mate together rejected', validateDossier(bad4).length > 0);
const bad5 = JSON.parse(JSON.stringify(d)); bad5.plies[1].hanging.white = ['z9'];
ok('bad square rejected', validateDossier(bad5).length > 0);

// 4. JSON round-trips (no undefined / functions)
ok('JSON round trip', JSON.stringify(JSON.parse(JSON.stringify(d))) === JSON.stringify(d));

// 5. markdown
const md = dossierToMarkdown(d);
const order = ['# Chess game dossier', '## Game summary', '## Swing list', '## Moves with evaluation after each move'].map(s => md.indexOf(s));
ok('markdown sections present in order', order.every(i => i >= 0) && order.every((v, i) => i === 0 || v > order[i - 1]), JSON.stringify(order));
ok('markdown has players/ratings/result/time/date/opening', ['Alice (755)', 'Bob (726)', '1-0', '600', '2026.12.08', 'C20'].every(s => md.includes(s)));
ok('markdown has swing line with engine preferred', md.includes('Engine preferred: Nf3'));
ok('markdown documents the viewer commands', md.includes('## Optional: pointing at the board') && md.includes('arrows d4f5,e4e5') && md.includes('ghost f5N'));
ok('markdown has PGN', md.includes('1. e4 e5 2. Qh5'));
ok('markdown non-verbose has no fact table', !md.includes('| Ply |'));
ok('markdown verbose has fact table', dossierToMarkdown(d, { verbose: true }).includes('| Ply |'));
ok('markdown has your/opponent split', md.includes('### Your swings'));
ok('fmtEval', fmtEval({ cp: 130, mate: null }) === '+1.30' && fmtEval({ cp: -360, mate: null }) === '-3.60' && fmtEval({ cp: null, mate: -2 }) === '-M2' && fmtEval({ cp: 0, mate: null }) === '0.00');

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
