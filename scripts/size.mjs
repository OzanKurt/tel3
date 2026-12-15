// Prints raw and gzip sizes of each entry including the chunks it imports statically.
import { readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

function closure(file, seen = new Set()) {
    if (seen.has(file)) return seen;
    seen.add(file);
    const code = readFileSync(file, 'utf8');
    for (const m of code.matchAll(/(?:^|[;}\s])(?:import|export)[^'"()]*?from\s*["'](\.[^"']+)["']|(?:^|[;}\s])import\s*["'](\.[^"']+)["']/g)) {
        closure(normalize(join(dirname(file), m[1] ?? m[2])), seen);
    }
    return seen;
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const entries = ['index.js', 'utils.js', 'utils-max.js', 'compat.js', 'element.js', 'frameworks/react.js', 'tel3.global.js', 'tel3-with-utils.global.js'];
console.log('entry (with static imports)        raw       gzip');
for (const e of entries) {
    const buf = Buffer.concat([...closure(join('dist', e))].map((f) => readFileSync(f)));
    console.log(`${e.padEnd(30)} ${kb(buf.length).padStart(9)} ${kb(gzipSync(buf).length).padStart(9)}`);
}
const flag = readFileSync(join('dist', 'chunks', (await import('node:fs')).readdirSync('dist/chunks').find((f) => /^tr-.*\.js$/.test(f))));
console.log(`one flag chunk (tr)            ${kb(flag.length).padStart(9)} ${kb(gzipSync(flag).length).padStart(9)}`);
