#!/usr/bin/env node
/* Regenerates integrity.json from the buyer build.
   Run after any change to buyer/: node tools/make-integrity.mjs */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const PROTECTED = ['manifest.json', 'background.js', 'gate.js', 'popup.html', 'popup.js', 'config.js', 'updater.html', 'updater.js', 'updater-page.js', 'updater-config.js'];
const files = {};
for (const path of PROTECTED) {
  const bytes = await readFile(new URL('../buyer/' + path, import.meta.url));
  files[path] = createHash('sha256').update(bytes).digest('hex');
}
const manifest = JSON.parse(await readFile(new URL('../buyer/manifest.json', import.meta.url), 'utf8'));
const out = {
  version: manifest.version,
  generatedAt: new Date().toISOString(),
  note: 'Buyer files must match these hashes or the notifier refuses to unlock.',
  files
};
await writeFile(new URL('../integrity.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log('integrity.json written for version ' + manifest.version + ' (' + PROTECTED.length + ' files).');
