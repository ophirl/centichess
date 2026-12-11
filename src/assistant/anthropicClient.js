// Direct browser -> Anthropic Messages API streaming client.
// The API key is passed in per call and is never stored or logged here.

export const API_URL = 'https://api.anthropic.com/v1/messages';

export class ApiError extends Error {
    constructor(message, kind) { super(message); this.kind = kind; }
}

export function friendlyError(status, apiMessage = '') {
    const m = String(apiMessage || '');
    if (status === 401) return ['Anthropic rejected the key. Check it and enter it again.', 'auth'];
    if (status === 403) return ['This key is not allowed to do that.', 'auth'];
    if (status === 429) return ['Too many requests or a spend limit was reached. Wait a bit and try again.', 'rate'];
    if (status === 400 && /credit balance/i.test(m)) return ['The account has no credit left. Add credit in the Anthropic Console.', 'credit'];
    if (status === 400) return ['Anthropic could not process the request.' + (m ? ' ' + m : ''), 'bad'];
    if (status === 413) return ['The game dossier is too large to send.', 'bad'];
    if (status === 529 || status >= 500) return ['Anthropic is busy or down. Try again in a moment.', 'server'];
    return [`Unexpected response (${status}).`, 'unknown'];
}

/** Incremental SSE parser. feed(chunk) returns parsed events. */
export class SseParser {
    constructor() { this.buf = ''; }
    feed(chunk) {
        this.buf += chunk;
        const events = [];
        let i;
        while ((i = this.buf.search(/\r?\n\r?\n/)) !== -1) {
            const raw = this.buf.slice(0, i);
            this.buf = this.buf.slice(i).replace(/^\r?\n\r?\n/, '');
            const data = raw.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
            if (!data) continue;
            try { events.push(JSON.parse(data)); } catch { /* ignore malformed */ }
        }
        return events;
    }
}

/**
 * Streams a reply. Resolves { text, stopReason, usage, content } (content = raw blocks, to be sent back unchanged).
 * onText(delta) is called for each piece of text.
 */
export async function streamMessage({ apiKey, body, signal, onText, fetchImpl }) {
    const doFetch = fetchImpl || ((...a) => fetch(...a));
    let res;
    try {
        res = await doFetch(API_URL, {
            method: 'POST',
            signal,
            headers: {
                'content-type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true',
            },
            body: JSON.stringify(body),
        });
    } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        throw new ApiError('Could not reach Anthropic. Check your internet connection.', 'network');
    }

    if (!res.ok) {
        let msg = '';
        try { msg = (await res.json())?.error?.message || ''; } catch { /* ignore */ }
        const [text, kind] = friendlyError(res.status, msg);
        throw new ApiError(text, kind);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const parser = new SseParser();
    let text = '', stopReason = null;
    const blocks = [];
    const usage = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };

    const handle = ev => {
        if (ev.type === 'message_start') {
            const u = ev.message?.usage || {};
            usage.input = u.input_tokens || 0;
            usage.cacheRead = u.cache_read_input_tokens || 0;
            usage.cacheWrite = u.cache_creation_input_tokens || 0;
        } else if (ev.type === 'content_block_start') {
            const b = { ...ev.content_block };
            if (b.type === 'tool_use') { b._json = ''; b.input = {}; }
            blocks[ev.index] = b;
        } else if (ev.type === 'content_block_delta') {
            const b = blocks[ev.index];
            const d = ev.delta || {};
            if (d.type === 'text_delta') {
                text += d.text;
                if (b) b.text = (b.text || '') + d.text;
                onText && onText(d.text);
            } else if (d.type === 'input_json_delta' && b) b._json += d.partial_json || '';
            else if (d.type === 'thinking_delta' && b) b.thinking = (b.thinking || '') + (d.thinking || '');
            else if (d.type === 'signature_delta' && b) b.signature = (b.signature || '') + (d.signature || '');
        } else if (ev.type === 'content_block_stop') {
            const b = blocks[ev.index];
            if (b && b.type === 'tool_use') {
                try { b.input = b._json ? JSON.parse(b._json) : {}; } catch { b.input = {}; }
                delete b._json;
            }
        } else if (ev.type === 'message_delta') {
            if (ev.delta?.stop_reason) stopReason = ev.delta.stop_reason;
            if (ev.usage?.output_tokens != null) usage.output = ev.usage.output_tokens;
        } else if (ev.type === 'error') {
            const [t, kind] = friendlyError(ev.error?.type === 'overloaded_error' ? 529 : 500, ev.error?.message);
            throw new ApiError(t, kind);
        }
    };

    for (;;) {
        let chunk;
        try {
            chunk = await reader.read();
        } catch (e) {
            if (e && e.name === 'AbortError') throw e;
            throw new ApiError('The connection dropped mid-reply.', 'network');
        }
        if (chunk.done) break;
        for (const ev of parser.feed(decoder.decode(chunk.value, { stream: true }))) handle(ev);
    }
    return { text, stopReason, usage, content: blocks.filter(Boolean) };
}
