// Buttons that export the current game's dossier (Markdown to paste into an AI
// chat, or JSON for programs). All work happens in the browser.

import { buildDossier, validateDossier, dossierToMarkdown } from '../../analysis/dossier.js';

const safe = s => String(s || '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');

export class DossierPanel {
    static chessUI = null;

    static bind(chessUI) {
        DossierPanel.chessUI = chessUI;
        DossierPanel.setEnabled(false);
        $('#dossier-copy-md').on('click', () => DossierPanel.run('copy-md'));
        $('#dossier-dl-md').on('click', () => DossierPanel.run('dl-md'));
        $('#dossier-dl-json').on('click', () => DossierPanel.run('dl-json'));
    }

    static setEnabled(on) {
        $('.dossier-panel .dossier-buttons button').prop('disabled', !on);
        DossierPanel.status(on ? '' : 'Available after a game has been analysed.');
    }

    static status(text, isError = false) {
        $('.dossier-panel .dossier-status').text(text).toggleClass('error', !!isError);
    }

    /** Builds + validates the dossier. Returns { dossier } or { errors }. */
    static make() {
        const ui = DossierPanel.chessUI;
        if (!ui || !ui.facts || !ui.game) return { errors: ['No analysed game yet.'] };
        const dossier = buildDossier({
            pgn: ui.game.pgn,
            facts: ui.facts,
            engineLabel: ui.dossierInfo?.engineLabel,
            depth: ui.dossierInfo?.depth,
            userSide: ui.getUserSide(),
        });
        const errors = validateDossier(dossier);
        return errors.length ? { errors } : { dossier };
    }

    static fileBase(dossier) {
        const h = dossier.game.headers;
        const date = (h.Date || '').replace(/\./g, '-').replace(/\?/g, '');
        return `dossier-${safe(h.White) || 'white'}-vs-${safe(h.Black) || 'black'}${date ? '-' + safe(date) : ''}`;
    }

    static download(filename, text, mime) {
        const url = URL.createObjectURL(new Blob([text], { type: mime }));
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    static async copy(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (e) {
            // Fallback: show the text so it can be long-pressed and copied by hand.
            const $ta = $('#dossier-fallback').val(text).prop('hidden', false);
            $ta[0].focus(); $ta[0].select();
            return false;
        }
    }

    static async run(action) {
        const { dossier, errors } = DossierPanel.make();
        if (errors) {
            console.error('Dossier validation failed:', errors);
            DossierPanel.status(`Dossier failed validation, nothing exported. ${errors.slice(0, 3).join(' | ')}`, true);
            return;
        }
        const verbose = $('#dossier-verbose').is(':checked');
        const base = DossierPanel.fileBase(dossier);
        $('#dossier-fallback').prop('hidden', true);
        if (action === 'dl-json') {
            DossierPanel.download(`${base}.json`, JSON.stringify(dossier, null, 2), 'application/json');
            DossierPanel.status('JSON downloaded.');
        } else if (action === 'dl-md') {
            DossierPanel.download(`${base}.md`, dossierToMarkdown(dossier, { verbose }), 'text/markdown');
            DossierPanel.status('Markdown downloaded.');
        } else {
            const copied = await DossierPanel.copy(dossierToMarkdown(dossier, { verbose }));
            DossierPanel.status(copied ? 'Markdown copied. Paste it into your AI chat.' : 'Could not copy automatically. Press and hold the text below, choose Select all, then Copy.');
        }
    }
}
