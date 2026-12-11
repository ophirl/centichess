// A tiny JSON Schema checker (draft-07 subset) so the exporter can validate its
// own output in the browser with no libraries and no network.
// Supports: $ref (#/definitions/..), type (string or list), enum, const,
// required, properties, additionalProperties (schema or false), items,
// minItems, minimum, pattern.

function typeOk(value, type) {
    switch (type) {
        case 'null': return value === null;
        case 'string': return typeof value === 'string';
        case 'boolean': return typeof value === 'boolean';
        case 'integer': return Number.isInteger(value);
        case 'number': return typeof value === 'number' && Number.isFinite(value);
        case 'array': return Array.isArray(value);
        case 'object': return value !== null && typeof value === 'object' && !Array.isArray(value);
        default: return false;
    }
}

export function validateAgainstSchema(value, schema, root = schema, path = '$') {
    const errors = [];
    if (schema.$ref) {
        const name = schema.$ref.replace('#/definitions/', '');
        const target = root.definitions && root.definitions[name];
        if (!target) return [`${path}: unknown $ref ${schema.$ref}`];
        return validateAgainstSchema(value, target, root, path);
    }
    if (schema.type !== undefined) {
        const types = Array.isArray(schema.type) ? schema.type : [schema.type];
        if (!types.some(t => typeOk(value, t))) {
            const got = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
            return [`${path}: expected ${types.join('|')}, got ${got}`];
        }
    }
    if (schema.const !== undefined && value !== schema.const) errors.push(`${path}: must equal ${JSON.stringify(schema.const)}`);
    if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: must be one of ${JSON.stringify(schema.enum)}`);
    if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: below minimum ${schema.minimum}`);
    if (typeof value === 'string' && schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: does not match ${schema.pattern}`);
    if (Array.isArray(value)) {
        if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: fewer than ${schema.minItems} items`);
        if (schema.items) value.forEach((v, i) => errors.push(...validateAgainstSchema(v, schema.items, root, `${path}[${i}]`)));
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        for (const key of schema.required || []) {
            if (!(key in value)) errors.push(`${path}: missing required field "${key}"`);
        }
        const props = schema.properties || {};
        for (const [key, v] of Object.entries(value)) {
            if (props[key]) errors.push(...validateAgainstSchema(v, props[key], root, `${path}.${key}`));
            else if (schema.additionalProperties === false) errors.push(`${path}: unexpected field "${key}"`);
            else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
                errors.push(...validateAgainstSchema(v, schema.additionalProperties, root, `${path}.${key}`));
            }
        }
    }
    return errors;
}
