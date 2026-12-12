// Voice coach tab. The API key lives only in a private field of this object (memory of
// this page); it is never written to storage, the URL, the DOM after entry, or logs.

import { DossierPanel } from '../components/report/DossierPanel.js';
import { dossierToMarkdown } from '../analysis/dossier.js';
import { buildRequestBody, userMessage, splitReply, trimHistory, stripThinking } from './prompt.js';
import { streamMessage } from './anthropicClient.js';
import { engineLinesText } from './engineLines.js';
import { TOOLS, MAX_TOOL_ROUNDS, resolveToolInput, gameOverText, formatToolResult, formatFactsResult } from './tools.js';
import { Analyzer } from './analyzer.js';
import { Memory } from './memory.js';
import { Speaker, Listener, SpokenTextFilter } from './speech.js';

export class Coach {
    #key = null;
    #chessUI;
    #messages = [];
    #abort = null;
    #busy = false;
    #dossierCache = { id: null, md: null };
    #speaker = new Speaker();
    #listener = new Listener();
    #listening = false;
    #memory = new Memory();
    #boardReport = '';
    #analyzer = null;

    constructor(chessUI) {
        this.#chessUI = chessUI;
        this.#bind();
        this.#refreshUi();
        this.#loadMemory();
    }

    onGameLoaded() {
        this.#cancelAll();
        this.#messages = [];
        this.#dossierCache = { id: null, md: null };
        this.#boardReport = '';
        $('#coach-log').empty();
        this.#status('');
    }

    async #loadMemory() {
        const r = await this.#memory.load();
        this.#memStatus(r.ok ? this.#memSummary() : r.error, !r.ok);
    }

    #memSummary() {
        const n = (this.#memory.text.match(/^- /gm) || []).length;
        return `Notebook: ${n} note${n === 1 ? '' : 's'}${this.#memory.connected ? ' (can save)' : ' (read only: add a GitHub token to let the coach save notes)'}.`;
    }

    #memStatus(text, isError = false) { $('#coach-mem-status').text(text).toggleClass('error', !!isError); }

    #bind() {
        $('#coach-use-token').on('click', async () => {
            const el = $('#coach-token');
            const v = String(el.val() || '').trim();
            el.val('');
            if (!v) return this.#memStatus('Paste the GitHub token first.', true);
            this.#memory.setToken(v);
            const r = await this.#memory.load();
            if (!r.ok) { this.#memory.forgetToken(); return this.#memStatus(r.error, true); }
            $('#coach-token-row').prop('hidden', true);
            $('#coach-forget-token').prop('hidden', false);
            this.#memStatus(this.#memSummary());
        });
        $('#coach-forget-token').on('click', async () => {
            this.#memory.forgetToken();
            $('#coach-token').val('');
            $('#coach-token-row').prop('hidden', false);
            $('#coach-forget-token').prop('hidden', true);
            await this.#loadMemory();
        });
        $('#coach-view-notes').on('click', () => {
            const box = $('#coach-notes-view');
            box.text(this.#memory.text || '(no notes yet)').prop('hidden', !box.prop('hidden'));
        });
        $('#coach-use-key').on('click', () => {
            const el = $('#coach-key');
            const v = String(el.val() || '').trim();
            el.val('');
            if (!v) return this.#status('Paste your key first.', true);
            this.#key = v;
            try { this.#getAnalyzer().warm(); } catch { /* engine is optional */ }
            this.#refreshUi();
            this.#status('Key is held in memory for this tab only.');
        });
        $('#coach-forget-key').on('click', () => {
            this.#cancelAll();
            this.#key = null;
            $('#coach-key').val('');
            this.#refreshUi();
            this.#status('Key forgotten.');
        });
        $('#coach-mic').on('click', () => this.#toggleMic());
        $('#coach-send').on('click', () => this.#sendTyped());
        $('#coach-text').on('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.#sendTyped(); } });
        $('#coach-stop').on('click', () => { this.#cancelAll(); this.#status('Stopped.'); });
        $('#coach-reset').on('click', () => { this.#cancelAll(); this.#messages = []; $('#coach-log').empty(); this.#status('New conversation.'); });
        const fillVoices = (list, cur) => {
            const sel = $('#coach-voice').empty();
            list.forEach(v => sel.append($('<option>').val(v.name).text(`${v.name} (${v.lang})`)));
            if (cur) sel.val(cur.name);
            $('#coach-voice-row').prop('hidden', list.length < 1);
        };
        this.#speaker.onVoices = fillVoices; fillVoices(this.#speaker.voices, this.#speaker.voice);
        $('#coach-voice').on('change', e => this.#speaker.setVoice(e.target.value));
        $('#coach-voice-test').on('click', () => { this.#speaker.cancel(); this.#speaker.speak('Knight to f3, a calm developing move. How does this voice sound?'); });
        $('#coach-speak').on('change', () => { if (!$('#coach-speak').prop('checked')) this.#speaker.cancel(); });
        if (!this.#listener.supported) $('#coach-mic').prop('disabled', true).attr('title', 'Speech recognition is not available in this browser');
    }

    #refreshUi() {
        const has = !!this.#key;
        $('#coach-key-row').prop('hidden', has);
        $('#coach-forget-key').prop('hidden', !has);
        $('#coach-controls').prop('hidden', !has);
    }

    #status(text, isError = false) { $('#coach-status').text(text).toggleClass('error', !!isError); }

    #bubble(role, text) {
        const b = $('<div>').addClass('coach-msg ' + role).text(text);
        $('#coach-log').append(b);
        const log = document.getElementById('coach-log');
        log.scrollTop = log.scrollHeight;
        return b;
    }

    #cancelAll() {
        if (this.#abort) this.#abort.abort();
        this.#abort = null;
        this.#speaker.cancel();
        if (this.#analyzer) this.#analyzer.stop();
        if (this.#listening) this.#listener.abort();
        this.#listening = false;
        this.#busy = false;
        $('#coach-mic').removeClass('active');
    }

    #toggleMic() {
        if (this.#listening) { this.#listener.stop(); return; }
        // barge-in: stop speaking / stop an in-flight reply
        this.#speaker.cancel();
        if (this.#abort) { this.#abort.abort(); this.#abort = null; this.#busy = false; }
        this.#listening = true;
        $('#coach-mic').addClass('active');
        this.#status('Listening…');
        this.#listener.start({
            onInterim: t => this.#status('Heard: ' + t),
            onResult: t => this.ask(t),
            onError: m => this.#status(m, true),
            onEnd: () => { this.#listening = false; $('#coach-mic').removeClass('active'); },
        });
    }

    #sendTyped() {
        const v = String($('#coach-text').val() || '').trim();
        if (!v) return;
        $('#coach-text').val('');
        this.ask(v);
    }

    #dossierMarkdown() {
        const ui = this.#chessUI;
        const id = `${ui.game?.pgn}|${ui.getUserSide()}`;
        if (this.#dossierCache.id === id) return this.#dossierCache.md;
        const made = DossierPanel.make();
        if (!made.dossier) return null;
        // memoized: the dossier footer has a timestamp, and the prompt cache needs identical bytes
        const md = dossierToMarkdown(made.dossier, { verbose: true });
        this.#dossierCache = { id, md };
        return md;
    }

    #boardCtx() {
        const ui = this.#chessUI;
        const node = ui.moveTree.currentNode;
        const idx = ui.moveTree.getNodeIndex(node);
        return { ply: idx, san: node.san, fen: node.move?.after || node.fen || ui.board.fen() };
    }

    /** What the app tells the model next turn, since it cannot see the board. */
    #makeReport(commands, r) {
        const b = this.#chessUI.board;
        const marks = `${b.arrows?.length ?? 0} arrow(s) and ${b.highlights?.length ?? 0} highlighted square(s) are now on the board`;
        const bad = r.errors && r.errors.length ? ` Rejected: ${r.errors.join(' | ')}.` : '';
        return `[Your last board commands: ${r.applied} applied.${bad} ${marks}.]`;
    }

    #engineText() {
        try {
            const node = this.#chessUI.moveTree.currentNode;
            const fen = node.move?.after || node.fen;
            return engineLinesText(fen, node.evaluatedMove?.lines);
        } catch { return ''; }
    }

    #getAnalyzer() {
        return this.#analyzer ||= new Analyzer(() => this.#chessUI.settingsMenu.getSettingValue('engineType') || 'stockfish-17-lite');
    }

    async #runTool(call, round) {
        const fail = text => ({ type: 'tool_result', tool_use_id: call.id, content: text, is_error: true });
        if (call.name === 'save_note') {
            const r = await this.#memory.save(call.input?.note);
            if (!r.ok) { this.#bubble('note', `Could not save note: ${r.error}`); return fail(r.error); }
            this.#bubble('note', `📝 Saved note: ${r.note}`);
            this.#memStatus(this.#memSummary());
            return { type: 'tool_result', tool_use_id: call.id, content: 'Saved.' };
        }
        if (call.name === 'position_facts') {
            try {
                const node = this.#chessUI.moveTree.currentNode;
                const r = resolveToolInput(call.input, node.move?.after || node.fen);
                if (r.error) return fail(r.error);
                return { type: 'tool_result', tool_use_id: call.id, content: formatFactsResult(r) };
            } catch { return fail('Could not measure that position.'); }
        }
        if (call.name !== 'evaluate_position') return fail('Unknown tool.');
        if (round >= MAX_TOOL_ROUNDS) return fail('Engine check limit reached for this question. Answer with what you already know.');
        try {
            const node = this.#chessUI.moveTree.currentNode;
            const current = node.move?.after || node.fen;
            const r = resolveToolInput(call.input, current);
            if (r.error) return fail(r.error);
            const over = gameOverText(r.fen);
            if (over) return { type: 'tool_result', tool_use_id: call.id, content: over };
            this.#getAnalyzer();
            const lines = await this.#analyzer.evaluate(r.fen, r.depth);
            return { type: 'tool_result', tool_use_id: call.id, content: formatToolResult({ ...r, lines }) };
        } catch (e) {
            if (e && e.name === 'AbortError') throw e;
            return fail('The engine could not evaluate that position right now.');
        }
    }

    async ask(question) {
        if (!this.#key) return this.#status('Enter your key first.', true);
        if (this.#busy) return this.#status('Still answering. Tap Stop first.', true);
        const md = this.#dossierMarkdown();
        if (!md) return this.#status('Analyse a game first.', true);

        this.#busy = true;
        this.#speaker.cancel();
        this.#bubble('user', question);
        const ctx = this.#boardCtx();
        const extra = [this.#boardReport, this.#engineText()].filter(Boolean).join('\n');
        this.#boardReport = '';
        const turnStart = [userMessage(question, ctx, extra)];
        let msgs = [...stripThinking(trimHistory(this.#messages, 10)), ...turnStart];
        const bubble = this.#bubble('coach', '…');
        const ac = this.#abort = new AbortController();
        const speakOn = () => $('#coach-speak').prop('checked') && this.#speaker.supported;
        const filter = new SpokenTextFilter();
        let shown = '';
        const usage = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
        this.#status('Thinking…');

        try {
            for (let round = 0; ; round++) {
                const body = buildRequestBody({ dossierMarkdown: md, messages: msgs, tools: TOOLS, memoryText: this.#memory.text });
                const res = await streamMessage({
                    apiKey: this.#key, body, signal: ac.signal,
                    onText: d => {
                        shown += d;
                        bubble.text(splitReply(shown).text || '…');
                        if (speakOn()) filter.push(d).forEach(s => this.#speaker.speak(s));
                    },
                });
                for (const k of Object.keys(usage)) usage[k] += res.usage[k] || 0;
                if (res.text) { shown += ' '; if (speakOn()) filter.push(' '); }
                const assistantMsg = { role: 'assistant', content: res.content.length ? res.content : [{ type: 'text', text: '(no reply)' }] };

                if (res.stopReason === 'tool_use') {
                    const calls = res.content.filter(b => b.type === 'tool_use');
                    const results = [];
                    for (const call of calls) {
                        this.#status('Checking with the engine…');
                        results.push(await this.#runTool(call, round));
                    }
                    msgs = [...msgs, assistantMsg, { role: 'user', content: results }];
                    this.#status('Thinking…');
                    if (round > MAX_TOOL_ROUNDS + 1) throw new Error('Too many engine checks in one question.');
                    continue;
                }

                if (speakOn()) filter.flush().forEach(s => this.#speaker.speak(s));
                if (res.stopReason === 'refusal') {
                    bubble.text('The model declined to answer that. Try rephrasing.');
                    this.#status('Declined.', true);
                } else {
                    const { text, commands } = splitReply(shown);
                    bubble.text(text || '(no reply)');
                    this.#messages = [...msgs, assistantMsg];
                    let note = '';
                    if (commands) {
                        const r = await this.#chessUI.commands.run(commands);
                        this.#boardReport = this.#makeReport(commands, r);
                        note = r.applied ? ` Showed ${r.applied} thing${r.applied === 1 ? '' : 's'} on the board.` : '';
                        if (r.errors && r.errors.length) note += ` ${r.errors.length} board command(s) ignored.`;
                    }
                    this.#status(`Tokens: ${usage.input} in, ${usage.cacheRead} cached, ${usage.output} out.${note}`);
                }
                break;
            }
        } catch (e) {
            if (e && e.name === 'AbortError') { /* user stopped */ }
            else { bubble.text('Could not get an answer.'); this.#status(e.message || 'Something went wrong.', true); }
        } finally {
            this.#busy = false;
            this.#abort = null;
        }
    }
}
