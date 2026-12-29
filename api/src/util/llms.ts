import fs from 'node:fs';
import path from 'node:path';

const docPath = path.join(import.meta.dirname, '..', 'llms.md');
const verifierPath = path.join(import.meta.dirname, '../../../sdk/verify.ts');

export const origin = process.env.RP_ID && process.env.RP_ID !== 'localhost' ? `https://${process.env.RP_ID}` : 'http://localhost:4466';

export const getLLMsDoc = (): Response => {
    const verifier = fs.readFileSync(verifierPath, 'utf-8');
    const doc = fs.readFileSync(docPath, 'utf-8')
        .replaceAll('{{origin}}', () => origin)
        .replace('{{verifier}}', () => verifier);

    return new Response(doc, { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
}
