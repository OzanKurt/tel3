/** Script-tag build with the engine bundled in: no network request for utils. */
import api from './global';
import { setEngine } from './core/Tel3';
import utils from './utils';

setEngine(utils);
export default api;
