// Script-tag builds have no code splitting, so they show flags as <img> files
// served next to the script (dist/flags/{iso2}.svg).
export const FLAG_LOADERS: Record<string, () => Promise<{ default: string }>> = {};
