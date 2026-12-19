/**
 * Phone layout for After Hours rule 1, "the board is always there":
 * - On the Coach tab the whole board fits above the move buttons, also on small phones
 *   (before, a 360x640 phone had the move buttons over the board's bottom rows).
 * - Summary, Games and Settings pull their panel up: the board shrinks to a thumbnail at the top
 *   instead of scrolling away, so tapping a tab shows that tab at once. Tapping the thumbnail goes
 *   back to the Coach tab and the full board.
 * - On a tablet held upright (656-1280px wide) the board shrinks just enough for the tab buttons
 *   (Coach, Summary, Games, Settings) to show above the fixed move buttons; before, the move
 *   buttons covered them until the page was scrolled.
 * - On a desktop (wider than 1280px) the board shrinks when the window is too short for it and
 *   the player bar under it; before, a 1440x900 laptop showed the board's bottom rank cut off.
 * Sideways tablets and other screens up to 1280px wide are left alone.
 */

export const PHONE_QUERY = '(max-width: 655px)';
export const TABLET_QUERY = '(min-width: 656px) and (max-width: 1280px) and (orientation: portrait)';
export const DESKTOP_QUERY = '(min-width: 1281px)';

/** The board's normal size (--board-scale in style.css) and the smallest a tablet fit may make it. */
export const TABLET_MAX_SCALE = 80;
export const TABLET_MIN_SCALE = 50;

/** Smallest full board as a share of the screen width: below this a scrolled board reads better. */
export const MIN_BOARD_SHARE = 0.6;
/** A board this share of the width or more keeps the move chips and graph in view under it. */
export const GOOD_BOARD_SHARE = 0.72;

/**
 * Largest board (px) that fits between its top edge and the fixed bars at the bottom, keeping the
 * player bar under it in view. Never smaller than MIN_BOARD_SHARE of the screen width.
 * @param {{viewportHeight:number, viewportWidth:number, boardTop:number, below:number, bottomBars:number, gap?:number}} m
 */
export function boardFit({ viewportHeight, viewportWidth, boardTop, below, bottomBars, gap = 6 }) {
    const room = Math.floor(viewportHeight - bottomBars - boardTop - below - gap);
    return Math.max(Math.round(viewportWidth * MIN_BOARD_SHARE), room);
}

/**
 * --board-scale (percent of the smaller screen side) for an upright tablet, so the board, the
 * player bar and the tab buttons under it all sit above the fixed move buttons.
 * @param {{viewportHeight:number, viewportWidth:number, boardTop:number, after:number, bottomBars:number, gap?:number}} m
 *   after: from the board's bottom edge to the tab buttons' bottom edge (does not change with the board's size)
 */
export function tabletScale({ viewportHeight, viewportWidth, boardTop, after, bottomBars, gap = 8 }) {
    const vmin = Math.min(viewportWidth, viewportHeight);
    if (!vmin) return TABLET_MAX_SCALE;
    const room = viewportHeight - bottomBars - boardTop - after - gap;
    const scale = Math.floor((room * 100) / vmin);
    return Math.min(TABLET_MAX_SCALE, Math.max(TABLET_MIN_SCALE, scale));
}

/** The panel is pulled up (thumbnail board) on every phone tab except the Coach. */
export function panelUpFor(tab, isPhone) {
    return !!isPhone && !!tab && tab !== 'coach';
}

/**
 * Height from the board's bottom edge to the bottom of what should stay in view with it: the board
 * card's edge, the player bar, and on the Rooster Club Review screen the move chips and the
 * evaluation graph too (they keep their room only while the board stays at least MIN_BOARD_SHARE
 * of the screen; past that the page scrolls). Measured, so it does not depend on the board's size.
 */
export function belowBoard(board, plate, upTo = 3) {
    const boardBottom = board.getBoundingClientRect().bottom;
    let lowest = boardBottom;
    const parts = [plate, document.getElementById('move-strip'), document.querySelector('.chess-container > .game-graph')].slice(0, upTo);
    for (const el of parts) {
        if (!el || !el.offsetParent) continue;
        const r = el.getBoundingClientRect();
        if (r.top < boardBottom - 1) continue;
        lowest = Math.max(lowest, r.bottom + (parseFloat(getComputedStyle(el).marginBottom) || 0));
    }
    return Math.max(0, Math.round(lowest - boardBottom));
}

export class PhoneLayout {
    static init() {
        if (PhoneLayout.started) return;
        PhoneLayout.started = true;
        PhoneLayout.media = window.matchMedia(PHONE_QUERY);
        PhoneLayout.tablet = window.matchMedia(TABLET_QUERY);
        PhoneLayout.desktop = window.matchMedia(DESKTOP_QUERY);

        // The thumbnail is one button: it never starts a piece drag, it brings the board back
        const box = document.querySelector('.chess-box');
        if (box) {
            const block = e => {
                if (!document.body.classList.contains('panel-up')) return;
                e.preventDefault();
                e.stopPropagation();
            };
            ['pointerdown', 'mousedown', 'touchstart'].forEach(t => box.addEventListener(t, block, { capture: true, passive: false }));
            box.addEventListener('click', e => {
                if (!document.body.classList.contains('panel-up')) return;
                block(e);
                document.querySelector('.tab-button[data-tab="coach"]')?.click();
            }, { capture: true });
            box.addEventListener('keydown', e => {
                if (!document.body.classList.contains('panel-up') || (e.key !== 'Enter' && e.key !== ' ')) return;
                block(e);
                document.querySelector('.tab-button[data-tab="coach"]')?.click();
            });
        }

        const refit = () => PhoneLayout.fit();
        window.addEventListener('resize', refit);
        window.visualViewport?.addEventListener('resize', refit);
        PhoneLayout.media.addEventListener?.('change', () => PhoneLayout.setTab(PhoneLayout.tab));
        PhoneLayout.tablet.addEventListener?.('change', refit);
        PhoneLayout.desktop.addEventListener?.('change', refit);
        if ('ResizeObserver' in window) {
            const ro = new ResizeObserver(refit);
            ['#coach-stage', '.header', '.tab-buttons', '.move-strip'].forEach(sel => { const el = document.querySelector(sel); if (el) ro.observe(el); });
        }
        PhoneLayout.setTab(document.querySelector('.tab-button.active')?.dataset.tab || 'coach');
    }

    /** Called on every tab change. */
    static setTab(tab) {
        PhoneLayout.tab = tab;
        // The Rooster Club layout moves the graph and the engine line with the tab (RoosterClub.js)
        document.dispatchEvent(new CustomEvent('knightshift:tab', { detail: { tab } }));
        const up = panelUpFor(tab, PhoneLayout.media?.matches);
        const body = document.body;
        const changed = body.classList.contains('panel-up') !== up;
        body.classList.toggle('panel-up', up);
        const box = document.querySelector('.chess-box');
        if (box) {
            if (up) {
                box.setAttribute('role', 'button');
                box.setAttribute('tabindex', '0');
                box.setAttribute('aria-label', 'Show the full board');
            } else {
                box.removeAttribute('role');
                box.removeAttribute('tabindex');
                box.removeAttribute('aria-label');
            }
        }
        PhoneLayout.fit();
        // The board keeps its square size from the last window resize: tell it the size changed
        if (changed) requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    }

    /** Sets --board-fit (px) for the full board on phones, and --board-scale on upright tablets. */
    static fit() {
        const root = document.documentElement;
        PhoneLayout.fitTablet();
        if (!PhoneLayout.media?.matches || document.body.classList.contains('panel-up')) {
            root.style.removeProperty('--board-fit');
            return;
        }
        const box = document.querySelector('.chess-box');
        const nav = document.querySelector('.tab-buttons');
        const bar = document.querySelector('.bottom-content');
        const plate = document.querySelector('.nameplate.bottom');
        if (!box || !nav) return;
        // Measured at the top of the page; the bars are fixed, so their height is what counts.
        // The move buttons are hidden while a game is analysed: keep their room anyway.
        const barH = bar && bar.offsetHeight ? bar.offsetHeight : 76;
        // Rooster Club: the tabs sit at the top, so only a tab bar at the bottom takes room down there
        const navAtBottom = nav.getBoundingClientRect().top > window.innerHeight / 2;
        const board = document.getElementById('chessboard') || box;
        // Keep the graph and then the move chips in view too, unless that would shrink the board
        // below GOOD_BOARD_SHARE of the width (small phones): then they come after a short scroll.
        let fitPx = 0;
        for (const upTo of [3, 2, 1]) {
            fitPx = boardFit({
                viewportHeight: window.visualViewport?.height || window.innerHeight,
                viewportWidth: window.innerWidth,
                boardTop: board.getBoundingClientRect().top + window.scrollY,
                below: belowBoard(board, plate, upTo),
                bottomBars: (navAtBottom ? nav.offsetHeight : 0) + barH,
                gap: 16, // one spacing step above the dock, so the graph's edge never touches it
            });
            if (fitPx >= window.innerWidth * GOOD_BOARD_SHARE) break;
        }
        const value = `${fitPx}px`;
        if (root.style.getPropertyValue('--board-fit') !== value) {
            root.style.setProperty('--board-fit', value);
            requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        }
    }

    /**
     * Upright tablet: shrink --board-scale until the tab buttons clear the fixed move buttons.
     * Desktop: shrink it until the board and the player bar under it fit in the window.
     */
    static fitTablet() {
        const root = document.documentElement;
        const board = document.querySelector('#chessboard');
        const nav = document.querySelector('.tab-buttons');
        const bar = document.querySelector('.bottom-content');
        const plate = document.querySelector('.nameplate.bottom');
        const tablet = PhoneLayout.tablet?.matches;
        const desktop = PhoneLayout.desktop?.matches;
        if ((!tablet && !desktop) || !board || (tablet && !nav)) {
            if (root.style.getPropertyValue('--board-scale')) {
                root.style.removeProperty('--board-scale');
                requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
            }
            return;
        }
        const b = board.getBoundingClientRect();
        // Tablet: down to the tab buttons, above the fixed move bar. Desktop: down to the player bar.
        const endOf = tablet ? nav : (plate && plate.offsetParent ? plate : board);
        const scale = tabletScale({
            viewportHeight: window.visualViewport?.height || window.innerHeight,
            viewportWidth: window.innerWidth,
            boardTop: b.top + window.scrollY,
            after: Math.max(0, endOf.getBoundingClientRect().bottom - b.bottom),
            bottomBars: tablet ? (bar && bar.offsetHeight ? bar.offsetHeight : 76) : 0,
            gap: tablet ? 8 : 12,
        });
        const value = String(scale);
        if (root.style.getPropertyValue('--board-scale') !== value) {
            root.style.setProperty('--board-scale', value);
            requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        }
    }
}
