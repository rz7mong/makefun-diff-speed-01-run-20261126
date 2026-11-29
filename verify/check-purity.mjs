// Purity check: run() must touch nothing outside its input — no file, env,
// clock, random or network access. Reads solve.js as text and fails on any
// banned token. Usage: node verify/check-purity.mjs
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../solve.js', import.meta.url), 'utf8');
const banned = ['writeFile', 'readFile', 'process.env', 'Math.random', 'Date.now', 'fetch(', 'require(', 'import('];
const found = banned.filter((t) => src.includes(t));
if (found.length > 0) {
  console.log(`FAIL purity: solve.js touches ${found.join(', ')}`);
  process.exit(1);
}
console.log('ALL PASS');
