/**
 * Phone engine on libphonenumber-js "min" metadata: formatting, as-you-type,
 * length-based validation and mobile example placeholders. Load it lazily:
 * `createTel3(input, { loadUtils: () => import('@ozankurt/tel3/utils') })`.
 */
import metadata from 'libphonenumber-js/metadata.min.json';
import examples from 'libphonenumber-js/examples.mobile.json';
import { createEngine } from './engine/create';

const engine = createEngine(metadata, examples, false);
export default engine;
export { engine };
