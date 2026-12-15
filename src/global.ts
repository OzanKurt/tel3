/**
 * Script-tag build: exposes `window.Tel3` (the full API), `window.intlTelInput`
 * (the compat shim) and registers `<tel3-input>`. Flags load as images from
 * the `flags/` folder next to the script and the engine from `utils.js` next to
 * it, so a copy of `dist/` is all a page needs.
 */
import './global-setup';
import * as api from './index';
import intlTelInput from './compat';
import { Tel3Element } from './element';

const g = globalThis as unknown as Record<string, unknown>;
g.intlTelInput ??= intlTelInput;
export default { ...api, intlTelInput, Tel3Element };
