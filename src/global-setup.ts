// Runs before any other script-tag module so <tel3-input> elements upgraded
// during import already see the local flag folder.
import { Tel3 } from './core/Tel3';
import { SCRIPT_BASE } from './global-base';

Tel3.defaults.flagUrl = `${SCRIPT_BASE}flags/{iso2}.svg`;
