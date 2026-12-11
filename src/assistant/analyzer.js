// Runs Stockfish in the browser for the coach. One worker, one search at a time, cached.

import { Engine } from '../evaluation/Engine.js';

const TIMEOUT_MS = 45000;

export class Analyzer {
    #engine = null;
    #chain = Promise.resolve();
    #cache = new Map();
    #engineType;

    constructor(getEngineType) { this.#engineType = getEngineType || (() => 'stockfish-17-lite'); }

    evaluate(fen, depth) {
        const key = `${fen}|${depth}`;
        if (this.#cache.has(key)) return Promise.resolve(this.#cache.get(key));
        const run = async () => {
            if (!this.#engine) this.#engine = new Engine({ engineType: this.#engineType() });
            let timer;
            const timeout = new Promise((_, rej) => { timer = setTimeout(() => { try { this.#engine.abort(); } catch { /* ignore */ } rej(new Error('timeout')); }, TIMEOUT_MS); });
            try {
                let lines = await Promise.race([this.#engine.evaluate(fen, depth), timeout]);
                if (!lines || !lines.length) lines = await Promise.race([this.#engine.evaluate(fen, depth), timeout]);
                if (lines && lines.length) this.#cache.set(key, lines);
                return lines || [];
            } finally { clearTimeout(timer); }
        };
        const p = this.#chain.then(run, run);
        this.#chain = p.catch(() => {});
        return p;
    }

    stop() { try { this.#engine && this.#engine.abort(); } catch { /* ignore */ } }
}
