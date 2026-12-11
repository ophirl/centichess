// The dossier contract (schema_version "1.0") as a JSON Schema.
// SINGLE SOURCE OF TRUTH: dossier.schema.json at the repo root is generated
// from this file (`node tools/generate-schema.mjs`) and a test fails if the
// two ever differ. Contract fields are `required`; extra fields we emit are
// declared but optional. Existing fields must never be renamed or retyped.

const nullableInt = { type: ['integer', 'null'] };
const nullableNum = { type: ['number', 'null'] };
const nullableStr = { type: ['string', 'null'] };
const square = { type: 'string', pattern: '^[a-h][1-8]$' };
const squareList = { type: 'array', items: square };
const sidePair = (inner) => ({
    type: 'object', required: ['white', 'black'],
    properties: { white: inner, black: inner },
});
const sideSquares = sidePair(squareList);
const sideInt = sidePair({ type: 'integer' });

export const dossierSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Chess game dossier',
    type: 'object',
    required: ['schema_version', 'generated_at', 'engine', 'game', 'opening', 'phases', 'plies', 'swings'],
    properties: {
        schema_version: { const: '1.0' },
        generated_at: { type: 'string' },
        engine: {
            type: 'object',
            required: ['name', 'version', 'depth', 'threads', 'hash_mb', 'eval_perspective'],
            properties: {
                name: { type: 'string' },
                version: { type: 'string' },
                depth: { type: 'integer' },
                threads: { type: 'integer' },
                hash_mb: { type: 'integer' },
                eval_perspective: { const: 'white' },
            },
        },
        game: {
            type: 'object',
            required: ['pgn', 'headers', 'moves_san', 'moves_uci', 'result', 'user_side'],
            properties: {
                pgn: { type: 'string' },
                headers: { type: 'object', additionalProperties: { type: 'string' } },
                moves_san: { type: 'array', items: { type: 'string' } },
                moves_uci: { type: 'array', items: { type: 'string' } },
                result: { type: 'string' },
                user_side: { enum: ['white', 'black', null] },
            },
        },
        opening: {
            type: 'object',
            required: ['eco', 'name', 'ply_reached'],
            properties: { eco: nullableStr, name: nullableStr, ply_reached: nullableInt },
        },
        phases: {
            type: 'object',
            required: ['opening_end_ply', 'middlegame_end_ply', 'method'],
            properties: { opening_end_ply: nullableInt, middlegame_end_ply: nullableInt, method: { type: 'string' } },
        },
        plies: { type: 'array', items: { $ref: '#/definitions/ply' } },
        swings: { type: 'array', items: { $ref: '#/definitions/swing' } },
    },
    definitions: {
        evalSimple: {
            type: 'object', required: ['cp', 'mate'],
            properties: { cp: nullableNum, mate: nullableInt },
        },
        ply: {
            type: 'object',
            required: ['ply', 'fen', 'move_san', 'move_uci', 'eval', 'flags', 'mobility', 'hanging', 'pawn_structure', 'king_safety', 'change_from_prev'],
            properties: {
                ply: { type: 'integer', minimum: 0 },
                fen: { type: 'string' },
                move_san: nullableStr,
                move_uci: nullableStr,
                eval: {
                    type: 'object', required: ['cp', 'mate', 'best_uci', 'best_san'],
                    properties: {
                        cp: nullableNum, mate: nullableInt, best_uci: nullableStr, best_san: nullableStr,
                        mate_giver: { enum: ['white', 'black'] },
                    },
                },
                flags: {
                    type: 'object', required: ['in_check', 'capture_available', 'material'],
                    properties: {
                        in_check: { type: 'boolean' },
                        capture_available: { type: 'boolean' },
                        material: sideInt,
                    },
                },
                mobility: sidePair({ type: ['integer', 'null'] }),
                hanging: sideSquares,
                pawn_structure: sidePair({
                    type: 'object', required: ['isolated', 'doubled', 'passed', 'backward', 'islands'],
                    properties: {
                        isolated: squareList, doubled: squareList, passed: squareList, backward: squareList,
                        connected: squareList, islands: { type: 'integer', minimum: 0 },
                    },
                }),
                king_safety: sidePair({
                    type: 'object', required: ['pawn_shield', 'open_files_toward_king', 'attackers', 'defenders'],
                    properties: {
                        pawn_shield: { type: 'integer', minimum: 0 },
                        open_files_toward_king: { type: 'array', items: { type: 'string', pattern: '^[a-h]$' } },
                        semi_open_files_toward_king: { type: 'array', items: { type: 'string', pattern: '^[a-h]$' } },
                        attackers: { type: 'integer', minimum: 0 },
                        defenders: { type: 'integer', minimum: 0 },
                    },
                }),
                candidates: {
                    type: 'array',
                    items: {
                        type: 'object', required: ['uci', 'san', 'cp', 'mate'],
                        properties: { uci: { type: 'string' }, san: nullableStr, cp: nullableNum, mate: nullableInt },
                    },
                },
                change_from_prev: {
                    type: ['object', 'null'],
                    required: ['mover', 'loss_cp', 'mobility_delta', 'hanging_added', 'pawn_structure_changed', 'king_shield_delta'],
                    properties: {
                        mover: { enum: ['white', 'black'] },
                        loss_cp: { type: 'number', minimum: 0 },
                        mobility_delta: sideInt,
                        hanging_added: sideSquares,
                        hanging_removed: sideSquares,
                        pawn_structure_changed: { type: 'array', items: { type: 'string' } },
                        king_shield_delta: sideInt,
                        king_attackers_delta: sideInt,
                    },
                },
            },
        },
        swing: {
            type: 'object',
            required: ['ply', 'move_number', 'side', 'move_san', 'eval_before', 'eval_after', 'engine_preferred_uci', 'engine_preferred_san', 'loss_cp', 'is_user_move'],
            properties: {
                ply: { type: 'integer', minimum: 1 },
                move_number: { type: 'integer', minimum: 1 },
                side: { enum: ['white', 'black'] },
                move_san: { type: 'string' },
                eval_before: { $ref: '#/definitions/evalSimple' },
                eval_after: { $ref: '#/definitions/evalSimple' },
                engine_preferred_uci: nullableStr,
                engine_preferred_san: nullableStr,
                loss_cp: { type: 'number', minimum: 100 },
                is_user_move: { type: 'boolean' },
                fen_before: { type: 'string' },
            },
        },
    },
};
