// Small extras on the player nameplates: an accuracy line and a WON tag.
// Values come from the existing game analysis and the game result; if one is not
// available its element is simply not created.

export class Nameplates {
    static clear() {
        $('.np-accuracy, .np-won').remove();
    }

    static winnerOf(result) {
        if (result === '1-0') return 'white';
        if (result === '0-1') return 'black';
        return null;
    }

    static render(analysis, game) {
        Nameplates.clear();
        const winner = Nameplates.winnerOf(game?.result);
        for (const side of ['white', 'black']) {
            const $profile = $(`#${side}-name`).closest('.profile');
            if (!$profile.length) continue;
            if (side === winner) {
                $('<span>').addClass('np-won').text('WON').insertAfter($(`#${side}-name`));
            }
            const acc = analysis?.[side]?.accuracy;
            if (typeof acc === 'number' && Number.isFinite(acc) && acc > 0) {
                $('<p>').addClass('np-accuracy').text(`${(acc * 100).toFixed(1)}% accuracy`).appendTo($profile);
            }
        }
    }
}
