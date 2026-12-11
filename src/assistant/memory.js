// The coach's notebook: one Markdown file in the GitHub repo (coach-memory/notes.md).
// Reading works without a token (the file is served with the site). Writing uses a
// GitHub token that is kept in this object's private field only (page memory), never stored.

export const NOTES_PATH = 'coach-memory/notes.md';
export const MAX_NOTE_CHARS = 300;
export const MAX_FILE_CHARS = 20000;
const API = 'https://api.github.com';

/** { owner, repo } from the page address (user.github.io/repo/), with a fallback. */
export function repoFromLocation(loc = globalThis.location) {
    try {
        const m = /^([a-z0-9-]+)\.github\.io$/i.exec(loc.hostname);
        const repo = loc.pathname.split('/').filter(Boolean)[0];
        if (m && repo && !repo.includes('.')) return { owner: m[1], repo };
    } catch { /* fall through */ }
    return { owner: 'ophirl', repo: 'centichess' };
}

export function validateNote(note) {
    const t = String(note || '').replace(/\s+/g, ' ').trim();
    if (!t) return { error: 'The note is empty.' };
    if (t.length > MAX_NOTE_CHARS) return { error: `Note too long (max ${MAX_NOTE_CHARS} characters). Make it shorter.` };
    if (/sk-ant-|ghp_|gho_|ghs_|github_pat_/i.test(t)) return { error: 'Notes must never contain keys or tokens.' };
    return { note: t };
}

export function appendToText(text, note, date = new Date().toISOString().slice(0, 10)) {
    const base = text && text.trim() ? text.replace(/\s+$/, '') + '\n' : '# Coach notes\n\nNotes the coach saved for itself. Edit or delete lines freely.\n\n';
    const out = `${base}- ${date}: ${note}\n`;
    if (out.length > MAX_FILE_CHARS) return { error: 'The notebook is full. Ask the person to tidy coach-memory/notes.md on GitHub.' };
    return { text: out };
}

const b64 = s => { const bytes = new TextEncoder().encode(s); let bin = ''; bytes.forEach(b => { bin += String.fromCharCode(b); }); return btoa(bin); };
const unb64 = s => { const bin = atob(s.replace(/\s/g, '')); return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))); };

export class Memory {
    #token = null;
    #fetch;
    #repo;
    text = '';
    sha = null;

    constructor({ fetchImpl, repo } = {}) {
        this.#fetch = fetchImpl || ((...a) => fetch(...a));
        this.#repo = repo || repoFromLocation();
    }

    get connected() { return !!this.#token; }
    setToken(t) { this.#token = String(t || '').trim() || null; }
    forgetToken() { this.#token = null; }

    #url() { return `${API}/repos/${this.#repo.owner}/${this.#repo.repo}/contents/${NOTES_PATH}`; }
    #headers() {
        return { Authorization: `Bearer ${this.#token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    }

    /** Loads the notes. Uses the API (fresh) when a token is set, otherwise the file served with the site. */
    async load() {
        try {
            if (this.#token) {
                const r = await this.#fetch(this.#url(), { headers: this.#headers() });
                if (r.status === 404) { this.text = ''; this.sha = null; return { ok: true }; }
                if (r.status === 401 || r.status === 403) return { ok: false, error: 'GitHub rejected the token (needs Contents: read and write for this repository).' };
                if (!r.ok) return { ok: false, error: `GitHub answered ${r.status}.` };
                const j = await r.json();
                this.text = unb64(j.content || ''); this.sha = j.sha || null;
                return { ok: true };
            }
            const r = await this.#fetch(`./${NOTES_PATH}`, { cache: 'no-cache' });
            this.text = r.ok ? await r.text() : '';
            this.sha = null;
            return { ok: true };
        } catch { return { ok: false, error: 'Could not reach GitHub.' }; }
    }

    /** Appends one note and commits it. Returns { ok } or { ok:false, error }. */
    async save(rawNote) {
        if (!this.#token) return { ok: false, error: 'Memory is not connected. The person must add a GitHub token in the Coach tab.' };
        const v = validateNote(rawNote);
        if (v.error) return { ok: false, error: v.error };
        for (let attempt = 0; attempt < 2; attempt++) {
            const loaded = await this.load();           // fresh text + sha, so we never overwrite newer notes
            if (!loaded.ok) return loaded;
            const next = appendToText(this.text, v.note);
            if (next.error) return { ok: false, error: next.error };
            let r;
            try {
                r = await this.#fetch(this.#url(), {
                    method: 'PUT',
                    headers: { ...this.#headers(), 'content-type': 'application/json' },
                    body: JSON.stringify({ message: 'Coach note', content: b64(next.text), ...(this.sha ? { sha: this.sha } : {}) }),
                });
            } catch { return { ok: false, error: 'Could not reach GitHub.' }; }
            if (r.status === 409 || r.status === 422) continue; // someone else changed it: reload and retry
            if (r.status === 401 || r.status === 403) return { ok: false, error: 'GitHub rejected the token (needs Contents: read and write for this repository).' };
            if (!r.ok) return { ok: false, error: `GitHub answered ${r.status}.` };
            const j = await r.json().catch(() => ({}));
            this.text = next.text; this.sha = j.content?.sha || null;
            return { ok: true, note: v.note };
        }
        return { ok: false, error: 'The notebook changed while saving. Try again.' };
    }
}
