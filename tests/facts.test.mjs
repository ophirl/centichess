// Run with: node tests/facts.test.mjs
import { Chess } from '../libs/chess.js';
import { positionFacts, buildGameFacts, identifyOpening } from '../src/analysis/facts.js';

let fails = 0;
const eq = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`);
    if (!ok) fails++;
};
const f = fen => positionFacts(new Chess(fen));

// Start position
let s = f('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
eq('start mobility', s.mobility, { white: 20, black: 20 });
eq('start material', s.flags.material, { white: 39, black: 39 });
eq('start hanging', s.hanging, { white: [], black: [] });
eq('start islands', [s.pawn_structure.white.islands, s.pawn_structure.black.islands], [1, 1]);
eq('start shield', [s.king_safety.white.pawn_shield, s.king_safety.black.pawn_shield], [3, 3]);
eq('start no open files', s.king_safety.white.open_files_toward_king, []);
eq('start flags', [s.flags.in_check, s.flags.capture_available], [false, false]);

// Undefended knight attacked by a bishop: Black Nf6 hanging to Bg5? (Bg5 attacks f6, defended by e7/g7 pawns -> SEE: B takes N (3), pawn takes B (3) -> net 0, not hanging)
s = f('rnbqkb1r/pppppppp/5n2/6B1/8/8/PPPPPPPP/RN1QKBNR b KQkq - 0 1');
eq('defended knight not hanging', s.hanging.black, []);
// Undefended black bishop on c5 attacked by white bishop on b4? use simple: white queen attacks undefended black rook
s = f('4k3/8/8/3r4/8/8/8/3QK3 w - - 0 1');
eq('rook and queen attack each other (queen guarded by king, still loses to rook)', s.hanging, { white: ['d1'], black: ['d5'] });
// pawn attacks defended knight: knight loses to pawn (SEE>0)
s = f('4k3/8/4p3/3N4/8/8/8/4K3 b - - 0 1');
eq('piece attacked by pawn counted', s.hanging.white, ['d5']);

// Pawn structure: white pawns a2,a3 (doubled), c5 passed? black pawn on h7 only
s = f('4k3/7p/8/2P5/8/P7/P7/4K3 w - - 0 1');
const ps = s.pawn_structure.white;
eq('doubled', ps.doubled.sort(), ['a2', 'a3']);
eq('isolated', ps.isolated.sort(), ['a2', 'a3', 'c5']);
eq('passed', ps.passed.sort(), ['a2', 'a3', 'c5']);
eq('islands', ps.islands, 2);
// connected + backward: white pawns d4,e3? black pawn on c5 attacks d4... use b2 backward: white b2,c4,... black pawn d... simple known case
s = f('4k3/8/8/8/2p1p3/1P6/P1P5/4K3 w - - 0 1');
eq('connected pawns', s.pawn_structure.white.connected.sort(), ['a2', 'b3', 'c2']);
// backward pawn: white c2 behind b3? c2 supported by b3? b3 is ahead of c2 so c2 has no support from behind; stop square c3 attacked by black pawn? none here
eq('not backward without stop-square attack', s.pawn_structure.white.backward, []);
s = f('4k3/8/3p4/8/2P5/8/P1P5/4K3 w - - 0 1'); // black d6 attacks c5... stop square of c4 is c5 attacked by d6
eq('backward c4? has a2 behind? no adjacent pawns level or behind except none->backward', s.pawn_structure.white.backward, []);
s = f('4k3/8/3p4/8/2P5/1P6/8/4K3 w - - 0 1');
eq('c4 supported by b3 not backward', s.pawn_structure.white.backward, []);
s = f('4k3/8/3p4/8/1PP5/8/8/4K3 w - - 0 1');
eq('b4 c4 side by side: none backward', s.pawn_structure.white.backward, []);
s = f('4k3/8/3p4/8/2P5/8/PP6/4K3 w - - 0 1');
eq('c4 backward? b2 behind so supportable -> not backward', s.pawn_structure.white.backward, []);
s = f('4k3/8/3p4/8/1P1P4/8/8/4K3 w - - 0 1'); // white pawns b4,d4; black d6 -> c5? black pawn on b5/d5? none
eq('control', s.pawn_structure.white.backward, []);
s = f('4k3/8/8/1p1p4/2P5/8/8/4K3 w - - 0 1'); // black b5,d5 both attack c4's... stop square c5 attacked by... pawns b6/d6 needed
eq('control2', s.pawn_structure.white.backward, []);
s = f('4k3/8/1p1p4/8/2P5/8/8/4K3 w - - 0 1'); // stop square c5 attacked by b6,d6; c4 isolated -> not backward
eq('isolated is not backward', s.pawn_structure.white.backward, []);
s = f('4k3/8/1p1p4/8/2P1P3/8/8/4K3 w - - 0 1'); // e4 is on c-file? c4 has no pawns on b/d; e4 on e. c4 isolated.
eq('control3', s.pawn_structure.white.backward, []);
s = f('4k3/8/1p6/8/1P1P4/8/8/4K3 w - - 0 1'); // b4 has d? no. b4 isolated-ish (a,c empty)
eq('control4', s.pawn_structure.white.backward, []);
s = f('4k3/8/1p6/8/2P5/1P6/8/4K3 w - - 0 1'); // c4 has b3 behind -> supportable
eq('control5', s.pawn_structure.white.backward, []);
s = f('4k3/8/1p6/8/1P6/2P5/8/4K3 w - - 0 1'); // b4 is ahead of c3: c3 pawn: adjacent-file b4 is ahead -> c3 backward if stop c4 attacked by black pawn b5/d5 -> none
eq('control6', s.pawn_structure.white.backward, []);
s = f('4k3/8/8/1p6/1P6/2P5/8/4K3 w - - 0 1'); // black b5 attacks c4 -> c3 backward
eq('c3 backward (b4 ahead, c4 attacked by b5)', s.pawn_structure.white.backward, ['c3']);

// King safety
s = f('6k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1');
eq('shield 3', s.king_safety.white.pawn_shield, 3);
s = f('6k1/5ppp/8/8/8/8/8/6K1 w - - 0 1');
eq('shield 0 + semi-open files', [s.king_safety.white.pawn_shield, s.king_safety.white.semi_open_files_toward_king.length === 0, s.king_safety.white.open_files_toward_king], [0, false, []]);
eq('black semi/open: files f,g,h have own pawns', s.king_safety.black.pawn_shield, 3);
s = f('6k1/8/8/8/8/8/8/6K1 w - - 0 1');
eq('bare kings: open files f g h', s.king_safety.white.open_files_toward_king, ['f', 'g', 'h']);

// check + mate
s = f('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
eq('in check', s.flags.in_check, true);
eq('mobility when mated', s.mobility.white, 0);

// Opening lookup
eq('opening Caro-Kann', identifyOpening(['e4', 'c6']).eco, 'B10');
const op = identifyOpening(['e4', 'c6', 'd4', 'd5', 'e5']);
eq('Caro advance', [op.eco, op.name, op.ply_reached], ['B12', 'Caro-Kann Defense: Advance Variation', 5]);

// Whole game incl. swing diff with fake evals (white blunders queen)
const sans = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'];
const fakeLines = sans.map(() => []);
fakeLines.unshift([]);
const g = buildGameFacts({ sans, lines: fakeLines });
eq('ply count', g.plies.length, 8);
eq('mate eval at end', [g.plies[7].eval.mate, g.plies[7].eval.mate_giver], [0, 'white']);
eq('ply0 move null', [g.plies[0].move_san, g.plies[0].change_from_prev], [null, null]);

// swing diff: evals +50 then white drops to -300 after ply 1
const lines = [[{ id: 1, score: 50, type: 'cp', pv: ['e2e4'], depth: 10 }], [{ id: 1, score: -300, type: 'cp', pv: ['e7e5'], depth: 10 }]];
const g2 = buildGameFacts({ sans: ['a3'], lines });
eq('swing recorded', [g2.plies[1].change_from_prev.mover, g2.plies[1].change_from_prev.loss_cp], ['white', 350]);
eq('best_san from pv', g2.plies[0].eval.best_san, 'e4');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
