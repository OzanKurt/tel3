// Compiles the Angular directive with ngc (partial mode) and points its core
// imports at the main bundle, so Angular apps share one copy of tel3.
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

rmSync('.angular-out', { recursive: true, force: true });
execSync('npx ngc -p tsconfig.angular.json', { stdio: 'inherit' });
const from = '.angular-out/frameworks/angular';
const to = 'dist/frameworks/angular';
mkdirSync(to, { recursive: true });
for (const f of readdirSync(from)) {
    const code = readFileSync(`${from}/${f}`, 'utf8')
        .replace(/'\.\.\/\.\.\/(core\/Tel3|types)'/g, "'../../index.js'")
        .replace(/from '\.\/tel3\.directive'/g, "from './tel3.directive.js'");
    writeFileSync(`${to}/${f}`, code);
}
rmSync('.angular-out', { recursive: true, force: true });
console.log('angular: ok');
