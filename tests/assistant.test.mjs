import assert from 'node:assert/strict';
import { buildSystem, boardContext, userMessage, trimHistory, buildRequestBody, splitReply, MODEL } from '../src/assistant/prompt.js';
import { SseParser, streamMessage, friendlyError } from '../src/assistant/anthropicClient.js';
import { sanToSpeech, SpokenTextFilter } from '../src/assistant/speech.js';

let n = 0; const t = (name, fn) => { fn(); n++; };
const ta = async (name, fn) => { await fn(); n++; };

t('prompt', () => {
  const sys = buildSystem('DOSSIER');
  assert.equal(sys[1].cache_control.type, 'ephemeral');
  assert.ok(sys[1].text.includes('DOSSIER'));
  assert.equal(MODEL, 'claude-sonnet-5-5');
  assert.match(boardContext({ ply: 6, san: 'Nf3', fen: 'x' }), /ply 6 \(Nf3\); FEN x/);
  assert.match(boardContext({ ply: -1, fen: 'x' }), /outside the main game/);
  const msgs = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: String(i) }));
  const tr = trimHistory(msgs);
  assert.ok(tr.length <= 12 && tr[0].role === 'user');
  const body = buildRequestBody({ dossierMarkdown: 'D', messages: [userMessage('hi', { ply: 0 })] });
  assert.equal(body.stream, true);
  assert.equal(body.thinking, undefined); assert.equal(body.temperature, undefined);
  assert.equal(body.output_config.effort, 'medium');
});

t('splitReply only reads fenced blocks', () => {
  const r = splitReply('Clear advantage for White.\n```viewer\nshow 6\narrows e2e4\n```');
  assert.equal(r.text, 'Clear advantage for White.');
  assert.equal(r.commands, 'show 6\narrows e2e4');
  assert.equal(splitReply('clear\nshow 3').commands, '');
  assert.equal(splitReply('Hi ```viewer\nshow 1').commands, 'show 1'); // unterminated
});

t('sse parser across chunks', () => {
  const p = new SseParser();
  const a = p.feed('event: x\ndata: {"type":"a"}\n\nevent: y\nda');
  const b = p.feed('ta: {"type":"b"}\n\n');
  assert.deepEqual(a.map(e => e.type), ['a']); assert.deepEqual(b.map(e => e.type), ['b']);
});

const sse = evs => evs.map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const fakeFetch = (status, bodyText, capture) => async (url, init) => {
  if (capture) capture.url = url, capture.init = init;
  const enc = new TextEncoder().encode(bodyText);
  // split into awkward chunks
  const chunks = [enc.slice(0, 17), enc.slice(17, 60), enc.slice(60)];
  let i = 0;
  return { ok: status < 400, status, json: async () => JSON.parse(bodyText),
    body: { getReader: () => ({ read: async () => i < chunks.length ? { done: false, value: chunks[i++] } : { done: true } }) } };
};

await ta('stream ok', async () => {
  const cap = {};
  const body = sse([
    { type: 'message_start', message: { usage: { input_tokens: 10, cache_read_input_tokens: 5, cache_creation_input_tokens: 2 } } },
    { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hello ' } },
    { type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'secret' } },
    { type: 'content_block_delta', delta: { type: 'text_delta', text: 'there.' } },
    { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 7 } },
  ]);
  const got = [];
  const r = await streamMessage({ apiKey: 'sk-test', body: { a: 1 }, onText: d => got.push(d), fetchImpl: fakeFetch(200, body, cap) });
  assert.equal(r.text, 'Hello there.'); assert.deepEqual(got, ['Hello ', 'there.']);
  assert.equal(r.stopReason, 'end_turn'); assert.deepEqual(r.usage, { input: 10, cacheRead: 5, cacheWrite: 2, output: 7 });
  assert.equal(cap.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(cap.init.headers['x-api-key'], 'sk-test');
  assert.equal(cap.init.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.ok(!cap.init.body.includes('sk-test'));
});

await ta('errors never contain key', async () => {
  for (const [st, kind] of [[401, 'auth'], [429, 'rate'], [529, 'server'], [400, 'bad']]) {
    try { await streamMessage({ apiKey: 'sk-SECRET', body: {}, fetchImpl: fakeFetch(st, JSON.stringify({ error: { message: 'x' } })) }); assert.fail(); }
    catch (e) { assert.equal(e.kind, kind); assert.ok(!e.message.includes('SECRET')); }
  }
  assert.equal(friendlyError(400, 'Your credit balance is too low')[1], 'credit');
  try { await streamMessage({ apiKey: 'k', body: {}, fetchImpl: async () => { throw new TypeError('x'); } }); assert.fail(); }
  catch (e) { assert.equal(e.kind, 'network'); }
});

t('sanToSpeech', () => {
  const c = { 'O-O': 'castles kingside', 'O-O-O+': 'castles queenside, check', Nf3: 'knight to f3', Bxe5: 'bishop takes e5',
    exd5: 'e takes d5', 'Qh5#': 'queen to h5, checkmate', e4: 'pawn to e4', 'e8=Q+': 'pawn to e8, promotes to queen, check',
    Nbd7: 'knight b to d7', 'Rxd1+': 'rook takes d1, check' };
  for (const [k, v] of Object.entries(c)) assert.equal(sanToSpeech(k), v, k);
});

t('SpokenTextFilter', () => {
  const f = new SpokenTextFilter(); const out = [];
  const feed = s => out.push(...f.push(s));
  ['You ', 'blundered. Next **sent', 'ence** here. ``', '`viewer\nshow 3\narr', 'ows e2e4\n`', '``', ' Tail text'].forEach(feed);
  out.push(...f.flush());
  assert.deepEqual(out, ['You blundered.', 'Next sentence here.', 'Tail text']);
  assert.ok(!out.join(' ').includes('show'));
  const g = new SpokenTextFilter(); const o2 = [...g.push('Eval is 1.5 pawns. ok'), ...g.flush()];
  assert.deepEqual(o2, ['Eval is 1.5 pawns.', 'ok']);
});
console.log(`assistant tests passed: ${n}`);
{
  const { engineLinesText, pvToText } = await import('../src/assistant/engineLines.js');
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
  assert.equal(pvToText(fen, ['d1h5', 'b8c6', 'f1c4']), '2. Qh5 Nc6 3. Bc4');
  const bf = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2';
  assert.equal(pvToText(bf, ['g8f6', 'b1c3']), '2... Nf6 3. Nc3');
  const txt = engineLinesText(fen, [{ id: 2, score: -20, type: 'cp', pv: ['g1f3'] }, { id: 1, score: 85, type: 'cp', pv: ['d1h5', 'b8c6'] }]);
  assert.match(txt, /1\) \+0\.85 \(White's view\): 2\. Qh5 Nc6/); assert.match(txt, /2\) -0\.20/);
  assert.equal(engineLinesText(fen, undefined), '');
  console.log('engine line tests passed');
}
{
  const { resolveToolInput, formatToolResult, gameOverText, TOOLS } = await import('../src/assistant/tools.js');
  const start = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
  const r = resolveToolInput({ moves: '2. Qh5 Nc6 3. Bc4', depth: 99 }, start);
  assert.deepEqual(r.played, ['Qh5', 'Nc6', 'Bc4']); assert.equal(r.depth, 16);
  assert.match(resolveToolInput({ moves: 'Qh7' }, start).error, /Illegal/);
  assert.match(resolveToolInput({ fen: 'garbage' }, start).error, /FEN/);
  assert.equal(resolveToolInput({}, start).fen, start);
  assert.equal(resolveToolInput({ fen: 'rnbqkbnr/pppp1ppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' }, start).depth, 12);
  assert.match(gameOverText('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'), /Checkmate: Black/);
  const txt = formatToolResult({ fen: start, played: [], depth: 12, lines: [{ id: 1, score: 30, type: 'cp', pv: ['g1f3', 'b8c6'] }] });
  assert.match(txt, /White to move\. Depth 12/); assert.match(txt, /1\) \+0\.30 .*2\. Nf3 Nc6/);
  assert.equal(TOOLS[0].name, 'evaluate_position');
  assert.equal(trimHistory([{ role: 'user', content: [{ type: 'tool_result' }] }, { role: 'user', content: 'q' }]).length, 1);

  // tool_use + thinking blocks survive streaming intact
  const ev = (o) => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`;
  const body = [
    { type: 'message_start', message: { usage: { input_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'SIG' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Checking.' } },
    { type: 'content_block_stop', index: 1 },
    { type: 'content_block_start', index: 2, content_block: { type: 'tool_use', id: 'tu_1', name: 'evaluate_position', input: {} } },
    { type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: '{"moves":' } },
    { type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: '"Qh5"}' } },
    { type: 'content_block_stop', index: 2 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 5 } },
  ].map(ev).join('');
  const fetchImpl = async () => { const enc = new TextEncoder().encode(body); let d = false; return { ok: true, status: 200, body: { getReader: () => ({ read: async () => d ? { done: true } : (d = true, { done: false, value: enc }) }) } }; };
  const res = await streamMessage({ apiKey: 'k', body: {}, fetchImpl });
  assert.equal(res.stopReason, 'tool_use');
  assert.deepEqual(res.content[0], { type: 'thinking', thinking: '', signature: 'SIG' });
  assert.deepEqual(res.content[2], { type: 'tool_use', id: 'tu_1', name: 'evaluate_position', input: { moves: 'Qh5' } });
  console.log('tool tests passed');
}
{
  const { Memory, validateNote, appendToText, repoFromLocation } = await import('../src/assistant/memory.js');
  assert.deepEqual(repoFromLocation({ hostname: 'ophirl.github.io', pathname: '/centichess/index.html' }), { owner: 'ophirl', repo: 'centichess' });
  assert.deepEqual(repoFromLocation({ hostname: 'localhost', pathname: '/x/' }), { owner: 'ophirl', repo: 'centichess' });
  assert.ok(validateNote('x'.repeat(301)).error); assert.ok(validateNote('  ').error); assert.ok(validateNote('my key sk-ant-abc').error);
  assert.equal(validateNote(' prefers  short answers ').note, 'prefers short answers');
  assert.match(appendToText('', 'hello', '2026-01-02').text, /# Coach notes[\s\S]*- 2026-01-02: hello\n$/);
  assert.ok(appendToText('x'.repeat(20000), 'y').error);

  // fake GitHub
  let file = null, sha = 0, calls = [], conflictOnce = false;
  const gh = async (url, init = {}) => {
    calls.push({ url, init });
    const j = o => ({ ok: true, status: 200, json: async () => o, text: async () => '' });
    if (!String(url).startsWith('https://api.github.com')) return file ? { ok: true, status: 200, text: async () => file } : { ok: false, status: 404, text: async () => '' };
    if ((init.method || 'GET') === 'GET') return file === null ? { ok: false, status: 404 } : j({ content: Buffer.from(file).toString('base64'), sha: 's' + sha });
    if (conflictOnce) { conflictOnce = false; return { ok: false, status: 409 }; }
    const body = JSON.parse(init.body); file = Buffer.from(body.content, 'base64').toString('utf8'); sha++;
    return j({ content: { sha: 's' + sha } });
  };
  const m = new Memory({ fetchImpl: gh, repo: { owner: 'o', repo: 'r' } });
  assert.match((await m.save('x')).error, /not connected/);
  assert.equal((await m.load()).ok, true); assert.equal(m.text, '');
  m.setToken('ghp_TESTTOKEN');
  assert.equal((await m.save('Likes concise answers — ünïcode ✓')).ok, true);
  assert.match(file, /Likes concise answers — ünïcode ✓/);
  conflictOnce = true;
  assert.equal((await m.save('second')).ok, true);
  assert.equal((file.match(/^- /gm) || []).length, 2);
  const put = calls.filter(c => c.init.method === 'PUT').pop();
  assert.ok(put.url.startsWith('https://api.github.com/repos/o/r/contents/coach-memory/notes.md'));
  assert.ok(put.init.headers.Authorization.includes('ghp_TESTTOKEN') && !put.url.includes('ghp_') && !put.init.body.includes('ghp_'));
  m.forgetToken();
  assert.equal(m.connected, false);
  const ro = new Memory({ fetchImpl: gh, repo: { owner: 'o', repo: 'r' } }); await ro.load();
  assert.match(ro.text, /second/); // read without token via the served file
  assert.ok(buildSystem('D', 'NOTES')[2].text.includes('NOTES') && !buildSystem('D', 'NOTES')[2].cache_control && buildSystem('D', '').length === 2);
  console.log('memory tests passed');
}

// voice ranking
{
    const { rankVoices } = await import('../src/assistant/speech.js');
    const r = rankVoices([
        { name: 'eSpeak English', lang: 'en-US', localService: true },
        { name: 'Google US English', lang: 'en-US', localService: false },
        { name: 'Microsoft Aria Online (Natural)', lang: 'en-US', localService: false },
        { name: 'Amelie', lang: 'fr-FR' },
    ], 'en-US');
    if (r[0].name !== 'Microsoft Aria Online (Natural)' || r[1].name !== 'Google US English' || r.length !== 3) throw new Error('voice ranking wrong: ' + r.map(v => v.name));
    console.log('voice ranking ok');
}

// position_facts tool
{
    const { resolveToolInput, formatFactsResult, TOOLS } = await import('../src/assistant/tools.js');
    if (!TOOLS.some(t => t.name === 'position_facts')) throw new Error('facts tool missing');
    const r = resolveToolInput({ moves: 'e4 e5 Qh5' }, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    const out = formatFactsResult(r);
    if (!/After e4 e5 Qh5: Black to move/.test(out) || !/"hanging"/.test(out) || !/"king_safety"/.test(out)) throw new Error('facts result wrong: ' + out.slice(0, 200));
    console.log('facts tool ok');
}

// thinking blocks from earlier turns are dropped (their signature binds to the old prefix)
{
    const { stripThinking } = await import('../src/assistant/prompt.js');
    const out = stripThinking([
        { role: 'user', content: 'q' },
        { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: 'a' }] },
        { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'y' }] },
        { role: 'assistant', content: 'plain' },
    ]);
    if (out[1].content.length !== 1 || out[1].content[0].type !== 'text') throw new Error('thinking not stripped');
    if (out[2].content[0].text !== '(no reply)') throw new Error('empty assistant message not repaired');
    if (out[3].content !== 'plain' || out[0].content !== 'q') throw new Error('other messages changed');
    console.log('stripThinking ok');
}
