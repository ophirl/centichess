// Shows the measured facts for the position currently on the board.
// Display only: all numbers come from src/analysis/facts.js.

const list = a => (a && a.length ? a.join(', ') : '–');

export class PositionFacts {
    /**
     * @param {Object} facts   result of buildGameFacts (or null)
     * @param {number} ply     index into facts.plies (0 = start position), or -1 if off the main line
     */
    static render(facts, ply) {
        const $box = $('.position-facts').empty();
        if (!facts) {
            $('<div>').addClass('move-info-placeholder').text('Facts appear after the game is analysed.').appendTo($box);
            return;
        }
        const $head = $('<div>').addClass('facts-head');
        const o = facts.opening;
        $head.append($('<div>').text(o && o.name ? `Opening: ${o.eco} ${o.name} (to ply ${o.ply_reached})` : 'Opening: not in table'));
        const ph = facts.phases;
        $head.append($('<div>').text(`Phases: opening ends ply ${ph.opening_end_ply ?? '–'}, middlegame ends ply ${ph.middlegame_end_ply ?? '–'}`));
        $box.append($head);

        const p = ply >= 0 ? facts.plies[ply] : null;
        if (!p) {
            $('<div>').addClass('move-info-placeholder').text('No facts for moves outside the main line.').appendTo($box);
            return;
        }

        const rows = [
            ['Ply', `${p.ply}${p.move_san ? ' · ' + p.move_san : ' · start'}`],
            ['Eval (White)', p.eval.mate !== null ? `mate ${p.eval.mate}` : (p.eval.cp ?? '–')],
            ['Engine best', p.eval.best_san || '–'],
            ['In check / capture available', `${p.flags.in_check ? 'yes' : 'no'} / ${p.flags.capture_available ? 'yes' : 'no'}`],
            ['Material W / B', `${p.flags.material.white} / ${p.flags.material.black}`],
            ['Mobility W / B', `${p.mobility.white ?? '–'} / ${p.mobility.black ?? '–'}`],
            ['Hanging W', list(p.hanging.white)],
            ['Hanging B', list(p.hanging.black)],
        ];
        for (const side of ['white', 'black']) {
            const s = p.pawn_structure[side], k = p.king_safety[side];
            const L = side === 'white' ? 'W' : 'B';
            rows.push([`Pawns ${L}`, `isolated ${list(s.isolated)} · doubled ${list(s.doubled)} · passed ${list(s.passed)} · backward ${list(s.backward)} · connected ${list(s.connected)} · islands ${s.islands}`]);
            rows.push([`King ${L}`, `shield ${k.pawn_shield} · open files ${list(k.open_files_toward_king)} · semi-open ${list(k.semi_open_files_toward_king)} · attackers ${k.attackers} · defenders ${k.defenders}`]);
        }
        if (p.candidates && p.candidates.length) {
            rows.push(['Top moves', p.candidates.map(c => `${c.san} (${c.mate !== null ? 'M' + c.mate : c.cp})`).join(', ')]);
        }
        const c = p.change_from_prev;
        if (c) {
            rows.push(['Swing', `${c.mover} lost ${c.loss_cp} cp. Mobility change W ${c.mobility_delta.white}, B ${c.mobility_delta.black}. Hanging added W ${list(c.hanging_added.white)}, B ${list(c.hanging_added.black)}. Pawn structure changed: ${list(c.pawn_structure_changed)}. King shield change W ${c.king_shield_delta.white}, B ${c.king_shield_delta.black}.`]);
        }

        const $table = $('<div>').addClass('facts-table');
        rows.forEach(([k, v]) => {
            $('<div>').addClass('facts-row')
                .append($('<span>').addClass('facts-key').text(k))
                .append($('<span>').addClass('facts-val').text(v))
                .appendTo($table);
        });
        $box.append($table);
    }
}
