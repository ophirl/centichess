// Run with: node tests/commands.test.mjs
import { parseCommands, normalizeFen, snippetToSan } from '../src/commands/parser.js';

let fails = 0;
const eq = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`);
    if (!ok) fails++;
};
const strip = r => ({ commands: r.commands.map(({ line, text, ...c }) => c), errors: r.errors.map(e => e.message) });
const p = s => strip(parseCommands(s));

eq('show ply', p('show 24'), { commands: [{ cmd: 'show', ply: 24 }], errors: [] });
eq('show 0', p('show 0').commands[0].ply, 0);
eq('case-insensitive', p('SHOW 5').commands[0].ply, 5);
eq('show fen', p('show fen rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1').commands[0].cmd, 'show_fen');
eq('short fen gets completed', normalizeFen('8/8/8/4k3/8/8/4K3/8 w'), '8/8/8/4k3/8/8/4K3/8 w - - 0 1');
eq('bad fen rejected', p('show fen not-a-fen').errors.length, 1);
eq('arrows', p('arrows d4f5,e4e5').commands[0].arrows, [{ from: 'd4', to: 'f5' }, { from: 'e4', to: 'e5' }]);
eq('arrows with spaces and dash', p('arrows d4-f5 e4>e5').commands[0].arrows.length, 2);
eq('arrow to same square rejected', p('arrows d4d4').errors.length, 1);
eq('bad arrow rejected', p('arrows d4z9').errors.length, 1);
eq('highlight', p('highlight e4,D5').commands[0].squares, ['e4', 'd5']);
eq('ghost white knight', p('ghost f5N').commands[0].ghosts, [{ square: 'f5', color: 'w', type: 'n' }]);
eq('ghost black knight + list', p('ghost c6n,e4P').commands[0].ghosts.map(g => g.color + g.type), ['bn', 'wp']);
eq('ghost bad piece', p('ghost f5X').errors.length, 1);
eq('variation strips numbers', p('variation 12. Nf3 d5 13. c4').commands[0].moves, ['Nf3', 'd5', 'c4']);
eq('variation black-first move number', p('variation 12... d5 13. c4').commands[0].moves, ['d5', 'c4']);
eq('variation comments/nags', snippetToSan('1. e4 {best} e5 $1 2. Nf3!? Nc6 1-0'), ['e4', 'e5', 'Nf3', 'Nc6']);
eq('variation nested rejected', p('variation e4 (d4) e5').errors.length, 1);
eq('clear', p('clear').commands[0].cmd, 'clear');
eq('multiple lines + semicolons', p('show 24\narrows d4f5; highlight f5').commands.map(c => c.cmd), ['show', 'arrows', 'highlight']);
eq('unknown command reported, others still run', p('foo bar\nshow 3'), { commands: [{ cmd: 'show', ply: 3 }], errors: ['unknown command "foo"'] });
eq('line numbers in errors', parseCommands('show 1\nnope').errors[0].line, 2);
eq('blank/comment lines ignored', p('\n# note\n// note\nshow 2\n').commands.length, 1);
eq('only fenced lines read when fences present', p('Here is what to do:\nshow me the position\n```\nshow 7\narrows e2e4\n```\nHope it helps').commands.map(c => c.cmd), ['show', 'arrows']);
eq('fence with language tag', p('```viewer\nshow 7\n```').commands.length, 1);
eq('bullet/backtick prefixes', p('- `show 9`').commands[0].ply, 9);
eq('show needs argument', p('show').errors.length, 1);
eq('show text rejected', p('show me').errors.length, 1);
eq('empty input', p(''), { commands: [], errors: [] });
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
