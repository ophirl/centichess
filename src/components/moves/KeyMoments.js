import { Classification } from "../../classification/MoveClassifier.js";

// Move types worth jumping to. Reads the classification already stored on each node.
const KEY_TYPES = [Classification.BRILLIANT.type, Classification.MISTAKE.type, Classification.BLUNDER.type];

export class KeyMoments {
    /** Mainline nodes classified as brilliant, mistake or blunder, in game order. */
    static list(moveTree) {
        if (!moveTree?.mainline) return [];
        return moveTree.mainline.filter(n => n.classification && KEY_TYPES.includes(n.classification));
    }

    /** The next key moment after the current position, wrapping to the first one. */
    static next(moveTree) {
        const all = KeyMoments.list(moveTree);
        if (!all.length) return null;
        const cur = moveTree.getNodeIndex(moveTree.currentNode);
        return all.find(n => moveTree.getNodeIndex(n) > cur) || all[0];
    }

    /** Adds the button to a container; nothing is added if the game has no key moments. */
    static appendButton($container, moveTree) {
        const count = KeyMoments.list(moveTree).length;
        if (!count) return;
        $("<button>").addClass("key-moments-btn").attr({ type: "button", "aria-label": `Jump to next key moment (${count} in this game)` })
            .text(`Key moments (${count}) →`)
            .appendTo($container);
    }
}
