// Voice coach tab. The API key lives only in a private field of this object (memory of
// this page); it is never written to storage, the URL, the DOM after entry, or logs.

import { DossierPanel } from '../components/report/DossierPanel.js';
import { dossierToMarkdown } from '../analysis/dossier.js';
import { buildRequestBody, userMessage, splitReply } from './prompt.js';
import { streamMessage } from './anthropicClient.js';
import { engineLinesText } from './engineLines.js';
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

    constructor(chessUI) {
        this.#chessUI = chessUI;
        this.#bind();
        this.#refreshUi();
    }

    onGameLoaded() {
        this.#cancelAll();
        this.#messages = [];
        this.#dossierCache = { id: null, md: null };
        $('#coach-log').empty();
        this.#status('');
    }

    #bind() {
        $('#coach-use-key').on('click', () => {
            const el = $('#coach-key');
            const v = String(el.val() || '').trim();
            el.val('');
            if (!v) return this.#status('Paste your key first.', true);
            this.#key = v;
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

    #engineText() {
        try {
            const node = this.#chessUI.moveTree.currentNode;
            const fen = node.move?.after || node.fen;
            return engineLinesText(fen, node.evaluatedMove?.lines);
        } catch { return ''; }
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
        const history = [...this.#messages, userMessage(question, ctx, this.#engineText())];
        const bubble = this.#bubble('coach', '…');
        const ac = this.#abort = new AbortController();
        const speakOn = () => $('#coach-speak').prop('checked') && this.#speaker.supported;
        const filter = new SpokenTextFilter();
        let shown = '';
        this.#status('Thinking…');

        try {
            const body = buildRequestBody({ dossierMarkdown: md, messages: history });
            const res = await streamMessage({
                apiKey: this.#key, body, signal: ac.signal,
                onText: d => {
                    shown += d;
                    bubble.text(splitReply(shown).text || '…');
                    if (speakOn()) filter.push(d).forEach(s => this.#speaker.speak(s));
                },
            });
            if (speakOn()) filter.flush().forEach(s => this.#speaker.speak(s));

            if (res.stopReason === 'refusal') {
                bubble.text('The model declined to answer that. Try rephrasing.');
                this.#status('Declined.', true);
            } else {
                const { text, commands } = splitReply(res.text);
                bubble.text(text || '(no reply)');
                this.#messages = [...history, { role: 'assistant', content: res.text || '(no reply)' }];
                let note = '';
                if (commands) {
                    const r = this.#chessUI.commands.run(commands);
                    note = r.applied ? ` Showed ${r.applied} thing${r.applied === 1 ? '' : 's'} on the board.` : '';
                    if (r.errors && r.errors.length) note += ` ${r.errors.length} board command(s) ignored.`;
                }
                const u = res.usage;
                this.#status(`Tokens: ${u.input} in, ${u.cacheRead} cached, ${u.output} out.${note}`);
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
