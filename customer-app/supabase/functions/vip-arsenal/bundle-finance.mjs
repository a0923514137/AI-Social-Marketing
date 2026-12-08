import {readFile, writeFile} from 'node:fs/promises';

const source = process.argv[2];
if (!source) throw new Error('Pass the path to the original finance.html.');

const html = await readFile(source);
if (html.byteLength !== 78068) throw new Error('finance.html must be 78,068 bytes.');

const payload = html.toString('base64');
await writeFile(
  new URL('./finance-payload.mjs', import.meta.url),
  `export const readFinance = () => Uint8Array.from(atob("${payload}"), byte => byte.charCodeAt(0));\n`,
);
