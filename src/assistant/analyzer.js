// Runs Stockfish in the browser for the coach. One worker, one search at a time, cached.

import { Engine } from '../evaluation/Engine.js';

const TIMEOUT_MS = 45000;

export class Analyzer {
    #engine = null;
    #chain = Promise.resolve();
    #cache = new Map();
    #engineType;

    constructor(getEngineType) { this.#engineType = getEngineType || (() => 'stockfish-17-lite'); }

    /** Starts the engine early so the first question does not pay the loading time. */
    warm() {
        if (this.#engine) return;
        this.#engine = new Engine({ engineType: this.#engineType() });
        this.#engine.multiPV = 2; // 2 lines are enough for the coach and noticeably faster than 3
        this.#engine.worker.postMessage('setoption name MultiPV value 2');
    }

    evaluate(fen, depth) {
        const key = `${fen}|${depth}`;
        if (this.#cache.has(key)) return Promise.resolve(this.#cache.get(key));
        const run = async () => {
            this.warm();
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
