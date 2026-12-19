/**
 * Rooster Club layout (Dec 2026): what the phone screen needs beyond CSS.
 * - A big round mic in the middle of the bottom dock. With the coach set up it is the coach's own mic
 *   button (and turns red while listening); without a key it opens the coach's key field.
 * - The evaluation graph sits under the board on the Review (coach) tab, like Chess.com's Game Review,
 *   and goes back to the top of the Report (summary) tab there. One canvas, moved between the two.
 * - Empty clocks ("--:--" when the game has no clock times) are hidden instead of shown.
 * - The engine line ("which engine is analysing") moves from the page header to the Settings tab.
 * - While the board shows a line or position that is not the game (the coach's "show me" lines), a
 *   banner over the top player bar says so, with "Back to game" (the owner asked "did he actually
 *   play it in the game?" in the coach reports of Dec 19). It covers the player bar, so nothing moves.
 * - body[data-tab] names the open tab, for the CSS.
 * Wider screens keep their layout: only the graph's place and the clocks apply there.
 */
import { PHONE_QUERY } from './PhoneLayout.js';

export function isEmptyClock(text) {
    const t = String(text || '').trim();
    return !t || /^-+:-+$/.test(t);
}

/** Where the graph belongs: under the board on the phone's Review tab, else on the Report tab. */
export function graphHomeFor(tab, isPhone) {
    return isPhone && (tab || 'coach') === 'coach' ? 'board' : 'report';
}

/** Room above the setup card: at least 24px, and enough to start it 16px below the dock's top edge. */
export function reviewGap(contentBottom, dockTop) {
    return Math.max(24, Math.ceil(dockTop - contentBottom + 16));
}

export class RoosterClub {
    static init() {
        if (RoosterClub.started || typeof document === 'undefined') return;
        RoosterClub.started = true;
        RoosterClub.media = window.matchMedia(PHONE_QUERY);
        RoosterClub.addDockMic();
        RoosterClub.watchClocks();
        RoosterClub.addLineBanner();
        document.addEventListener('knightshift:tab', e => RoosterClub.setTab(e.detail?.tab));
        RoosterClub.media.addEventListener?.('change', () => RoosterClub.setTab(RoosterClub.tab));
        // The coach's setup card under the Review screen starts below the dock line
        const gap = () => requestAnimationFrame(() => RoosterClub.updateReviewGap());
        window.addEventListener('resize', gap);
        if ('ResizeObserver' in window) {
            const box = document.querySelector('.chess-container');
            if (box) new ResizeObserver(gap).observe(box);
        }
        // The engine line is added by the coach after start-up
        [500, 2000, 5000].forEach(ms => setTimeout(() => RoosterClub.placeBadge(), ms));
    }

    static setTab(tab) {
        RoosterClub.tab = tab || 'coach';
        document.body.dataset.tab = RoosterClub.tab;
        RoosterClub.placeGraph();
        RoosterClub.placeBadge();
        requestAnimationFrame(() => RoosterClub.updateReviewGap());
    }

    /**
     * Phone Review tab: what is under the board (the coach's setup card) starts just below the dock,
     * so the first screen ends cleanly at the dock instead of showing a card cut off behind it.
     */
    static updateReviewGap() {
        const body = document.body;
        const box = document.querySelector('.chess-container');
        const dock = document.querySelector('.bottom-content');
        if (!RoosterClub.media?.matches || !box || !dock) { body.style.removeProperty('--rc-review-gap'); return; }
        const contentBottom = box.getBoundingClientRect().bottom + window.scrollY;
        const dockTop = (window.visualViewport?.height || window.innerHeight) - dock.offsetHeight;
        const value = `${reviewGap(contentBottom, dockTop)}px`;
        if (body.style.getPropertyValue('--rc-review-gap') !== value) body.style.setProperty('--rc-review-gap', value);
    }

    static placeGraph() {
        const graph = document.querySelector('.game-graph');
        if (!graph) return;
        const before = graph.parentElement;
        const home = graphHomeFor(RoosterClub.tab, RoosterClub.media?.matches);
        if (home === 'board') {
            const strip = document.getElementById('move-strip');
            const box = document.querySelector('.chess-container');
            if (graph.parentElement !== box && box) {
                if (strip) strip.after(graph); else box.appendChild(graph);
            }
            graph.classList.add('on-board');
        } else {
            const head = document.querySelector('#summary-tab .eval-card-head');
            const tab = document.getElementById('summary-tab');
            if (graph.parentElement !== tab && tab) {
                if (head) head.after(graph); else tab.prepend(graph);
            }
            graph.classList.remove('on-board');
        }
        // The graph sizes its canvas on a resize: tell it the place changed
        if (graph.parentElement !== before) requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    }

    static placeBadge() {
        const badge = document.getElementById('engine-badge');
        if (!badge) return;
        const phone = RoosterClub.media?.matches;
        const settings = document.getElementById('settings-tab');
        const header = document.querySelector('.header');
        if (phone && settings && badge.parentElement !== settings) settings.prepend(badge);
        else if (!phone && header && badge.parentElement !== header) header.appendChild(badge);
    }

    static addDockMic() {
        const controls = document.querySelector('.bottom-content .controls');
        if (!controls || document.getElementById('dock-mic')) return;
        const mic = document.createElement('button');
        mic.id = 'dock-mic';
        mic.type = 'button';
        mic.className = 'dock-mic';
        mic.setAttribute('aria-label', 'Talk to the coach');
        mic.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/></svg>';
        const back = document.getElementById('backward');
        if (back) back.after(mic); else controls.appendChild(mic);

        mic.addEventListener('click', () => {
            const ready = document.getElementById('coach-controls');
            const coachMic = document.getElementById('coach-mic');
            if (ready && !ready.hidden && coachMic) {
                coachMic.click();
                return;
            }
            // No key yet: open the Review tab at the key field
            document.querySelector('.tab-button[data-tab="coach"]')?.click();
            const key = document.getElementById('coach-key');
            if (key) {
                key.scrollIntoView({ block: 'center', behavior: 'smooth' });
                setTimeout(() => key.focus({ preventScroll: true }), 300);
            }
        });

        const coachMic = document.getElementById('coach-mic');
        const ready = document.getElementById('coach-controls');
        const mirror = () => {
            mic.classList.toggle('live', !!coachMic?.classList.contains('live'));
            mic.classList.toggle('needs-key', !!ready?.hidden);
            const label = ready?.hidden ? 'Set up the coach' : (coachMic?.getAttribute('aria-label') || 'Talk to the coach');
            if (mic.getAttribute('aria-label') !== label) mic.setAttribute('aria-label', label);
        };
        mirror();
        if ('MutationObserver' in window) {
            const mo = new MutationObserver(mirror);
            if (coachMic) mo.observe(coachMic, { attributes: true, attributeFilter: ['class', 'aria-label'] });
            if (ready) mo.observe(ready, { attributes: true, attributeFilter: ['hidden'] });
        }
    }

    static addLineBanner() {
        const plate = document.querySelector('.nameplate.top');
        const back = document.getElementById('cmd-back');
        if (!plate || !back || document.getElementById('line-banner')) return;
        const banner = document.createElement('div');
        banner.id = 'line-banner';
        banner.className = 'line-banner';
        banner.setAttribute('role', 'status');
        banner.hidden = true;
        const text = document.createElement('span');
        text.textContent = 'Showing a line, not the game';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Back to game';
        btn.addEventListener('click', () => back.click());
        banner.append(text, btn);
        plate.appendChild(banner);
        const sync = () => { banner.hidden = back.hidden; };
        sync();
        if ('MutationObserver' in window) new MutationObserver(sync).observe(back, { attributes: true, attributeFilter: ['hidden'] });
    }

    static watchClocks() {
        document.querySelectorAll('.clock').forEach(clock => {
            const time = clock.querySelector('.clock-time');
            if (!time) return;
            const update = () => clock.classList.toggle('is-empty', isEmptyClock(time.textContent));
            update();
            if ('MutationObserver' in window) new MutationObserver(update).observe(time, { childList: true, characterData: true, subtree: true });
        });
    }
}
