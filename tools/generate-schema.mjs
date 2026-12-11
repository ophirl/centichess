// Regenerates dossier.schema.json from src/analysis/dossierSchema.js.
// Usage: node tools/generate-schema.mjs
import { writeFileSync } from 'node:fs';
import { dossierSchema } from '../src/analysis/dossierSchema.js';
const out = new URL('../dossier.schema.json', import.meta.url);
writeFileSync(out, JSON.stringify(dossierSchema, null, 2) + '\n');
console.log('wrote dossier.schema.json');
