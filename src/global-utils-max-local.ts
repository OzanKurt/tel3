// Script-tag builds: `utils="max"` (number types) loads utils-max.js from next to the script, on demand.
import type { Engine } from './engine/types';
import { SCRIPT_BASE } from './global-base';

const engine: PromiseLike<Engine> = {
    then: (ok, fail) => import(/* @vite-ignore */ `${SCRIPT_BASE}utils-max.js`).then((m: { default: Engine }) => m.default).then(ok, fail),
};
export default engine;
