// Speech helpers. The pure parts (sanToSpeech, SpokenTextFilter) are unit-tested in node;
// Speaker and Listener wrap the browser's Web Speech API.

const PIECES = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };

/** "Nxf3+" -> "knight takes f3, check". */
export function sanToSpeech(san) {
    let s = String(san).trim();
    if (/^(O-O-O|0-0-0)/.test(s)) return 'castles queenside' + suffix(s);
    if (/^(O-O|0-0)/.test(s)) return 'castles kingside' + suffix(s);
    const check = suffix(s);
    s = s.replace(/[+#]+$/, '');
    let promo = '';
    const pm = s.match(/=([NBRQ])$/);
    if (pm) { promo = `, promotes to ${PIECES[pm[1]]}`; s = s.slice(0, -2); }
    let who = 'pawn';
    if (/^[NBRQK]/.test(s)) { who = PIECES[s[0]]; s = s.slice(1); }
    const capture = s.includes('x');
    s = s.replace('x', '');
    const dest = s.slice(-2);
    const from = s.slice(0, -2);
    if (who === 'pawn' && capture) return `${from} takes ${dest}${promo}${check}`;
    return `${who}${from ? ' ' + from : ''}${capture ? ' takes' : ' to'} ${dest}${promo}${check}`;
}
function suffix(s) { return s.endsWith('#') ? ', checkmate' : s.endsWith('+') ? ', check' : ''; }

/**
 * Streaming filter: takes text chunks, drops fenced code (even if the fence is split
 * across chunks), strips markdown, and returns complete sentences ready to speak.
 */
export class SpokenTextFilter {
    constructor() { this.buf = ''; this.inFence = false; }
    push(chunk) {
        this.buf += chunk;
        let out = '';
        for (;;) {
            if (this.inFence) {
                const i = this.buf.indexOf('```');
                if (i === -1) { this.buf = this.buf.endsWith('`') || this.buf.endsWith('``') ? this.buf.slice(this.buf.search(/`+$/)) : ''; break; }
                this.buf = this.buf.slice(i + 3); this.inFence = false;
            } else {
                const i = this.buf.indexOf('```');
                if (i === -1) {
                    const m = this.buf.match(/`{1,2}$/);
                    const keep = m ? m[0].length : 0;
                    out += this.buf.slice(0, this.buf.length - keep);
                    this.buf = keep ? this.buf.slice(-keep) : '';
                    break;
                }
                out += this.buf.slice(0, i);
                this.buf = this.buf.slice(i + 3); this.inFence = true;
            }
        }
        this.pending = (this.pending || '') + out;
        return this._sentences(false);
    }
    flush() { this.buf = ''; return this._sentences(true); }
    _sentences(final) {
        const res = [];
        let t = this.pending || '';
        let m;
        while ((m = t.match(/^([\s\S]*?[.!?])(\s+|$)/)) && (final || m[2] !== '' )) {
            const s = clean(m[1]); if (s) res.push(s);
            t = t.slice(m[0].length);
        }
        if (final) { const s = clean(t); if (s) res.push(s); t = ''; }
        this.pending = t;
        return res;
    }
}
function clean(s) {
    return s.replace(/[*_#>~`]+/g, '').replace(/\s+/g, ' ').trim();
}

export class Speaker {
    constructor() { this.synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null; }
    get supported() { return !!this.synth; }
    speak(text) {
        if (!this.synth || !text) return;
        try {
            const u = new SpeechSynthesisUtterance(text);
            u.rate = 1.0;
            this.synth.speak(u);
        } catch { /* speech failure must never break the reply */ }
    }
    cancel() { if (this.synth) this.synth.cancel(); }
}

export function listenErrorMessage(code) {
    switch (code) {
        case 'not-allowed': case 'service-not-allowed': return 'Microphone is blocked. Allow it for this site in the browser settings.';
        case 'no-speech': return "I didn't hear anything. Tap the mic and try again.";
        case 'audio-capture': return 'No microphone found.';
        case 'network': return 'Speech recognition needs an internet connection.';
        case 'aborted': return '';
        default: return `Speech recognition problem (${code}).`;
    }
}

export class Listener {
    constructor() {
        const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
        this.SR = SR || null;
        this.rec = null;
    }
    get supported() { return !!this.SR; }
    /** onResult(finalText), onEnd(), onError(message), onInterim(text) */
    start({ onResult, onInterim, onEnd, onError }) {
        if (!this.SR) { onError && onError('Speech recognition is not available in this browser. Type your question instead.'); onEnd && onEnd(); return; }
        const rec = this.rec = new this.SR();
        rec.lang = navigator.language || 'en-US';
        rec.interimResults = true;
        rec.continuous = false;
        rec.maxAlternatives = 1;
        let finalText = '';
        rec.onresult = e => {
            let interim = '';
            for (let i = e.resultIndex; i < e.results.length; i++) {
                const r = e.results[i];
                if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
            }
            onInterim && onInterim(finalText + interim);
        };
        rec.onerror = e => { const m = listenErrorMessage(e.error); if (m && onError) onError(m); };
        rec.onend = () => { this.rec = null; if (finalText.trim() && onResult) onResult(finalText.trim()); onEnd && onEnd(); };
        try { rec.start(); } catch (e) { onError && onError('Could not start the microphone.'); onEnd && onEnd(); }
    }
    stop() { if (this.rec) try { this.rec.stop(); } catch { /* ignore */ } }
    abort() { if (this.rec) try { this.rec.abort(); } catch { /* ignore */ } }
}
