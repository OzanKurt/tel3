// Script-tag builds load the ES module engine that sits next to the script.
// A thenable, so nothing is fetched until an instance actually asks for the engine.
import type { Engine } from './engine/types';
import { SCRIPT_BASE } from './global-base';

const engine: PromiseLike<Engine> = {
    then: (ok, fail) => import(/* @vite-ignore */ `${SCRIPT_BASE}utils.js`).then((m: { default: Engine }) => m.default).then(ok, fail),
};
export default engine;
