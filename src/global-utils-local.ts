// Script-tag builds load the ES module engine that sits next to the script.
import type { Engine } from './engine/types';
import { SCRIPT_BASE } from './global-base';

const engine: Promise<{ default: Engine }> = import(/* @vite-ignore */ `${SCRIPT_BASE}utils.js`);
export default engine;
