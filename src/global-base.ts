// Folder the script-tag build was loaded from. Flags and the engine are served
// from there too, so nothing comes from a third-party CDN.
const script = typeof document !== 'undefined' ? (document.currentScript as HTMLScriptElement | null) : null;
export const SCRIPT_BASE = script?.src ? new URL('.', script.src).href : '';
