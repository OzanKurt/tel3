/**
 * Phone engine on libphonenumber-js "max" metadata: everything in `utils` plus
 * precise per-type validation and getNumberType(). Larger; use it when you need
 * to tell mobile from fixed-line numbers.
 */
import metadata from 'libphonenumber-js/max/metadata';
import examples from 'libphonenumber-js/examples.mobile.json';
import { createEngine } from './engine/create';

const engine = createEngine(metadata, examples, true);
export default engine;
export { engine };
