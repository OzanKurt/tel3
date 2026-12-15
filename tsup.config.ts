import { defineConfig } from 'tsup';
import type { Plugin } from 'esbuild';
import { fileURLToPath } from 'node:url';

const src = (p: string): string => fileURLToPath(new URL(`./src/${p}`, import.meta.url));

/** Script-tag builds: flags as files next to the script, engine next to it unless bundled. */
const globalPlugin = (bundleUtils: boolean): Plugin => ({
    name: 'tel3-global',
    setup(build) {
        build.onResolve({ filter: /loaders\.generated$/ }, () => ({ path: src('flags/loaders.none.ts') }));
        // utils-max always loads on demand from next to the script; utils too unless bundled.
        build.onResolve({ filter: /^\.\/utils-max$/ }, () => ({ path: src('global-utils-max-local.ts') }));
        if (!bundleUtils) build.onResolve({ filter: /^\.\/utils$/ }, () => ({ path: src('global-utils-local.ts') }));
    },
});

const shared = { target: 'es2021', sourcemap: true, minify: true, noExternal: ['libphonenumber-js'] } as const;

export default defineConfig([
    {
        ...shared,
        entry: {
            index: 'src/index.ts',
            utils: 'src/utils.ts',
            'utils-max': 'src/utils-max.ts',
            compat: 'src/compat.ts',
            element: 'src/element.ts',
            'i18n/en': 'src/i18n/en.ts',
            'i18n/tr': 'src/i18n/tr.ts',
            'i18n/de': 'src/i18n/de.ts',
            'i18n/fr': 'src/i18n/fr.ts',
            'i18n/es': 'src/i18n/es.ts',
            'frameworks/react': 'src/frameworks/react.tsx',
            'frameworks/vue': 'src/frameworks/vue.ts',
            'frameworks/alpine': 'src/frameworks/alpine.ts',
            'frameworks/svelte': 'src/frameworks/svelte.ts',
            'frameworks/jquery': 'src/frameworks/jquery.ts',
        },
        format: ['esm'],
        dts: true,
        splitting: true,
        clean: true,
        external: ['react', 'react/jsx-runtime', 'vue'],
        esbuildOptions(o) {
            o.chunkNames = 'chunks/[name]-[hash]';
        },
    },
    {
        ...shared,
        entry: { tel3: 'src/global.ts' },
        format: ['iife'],
        globalName: 'Tel3',
        footer: { js: 'Tel3=Tel3.default;' },
        esbuildPlugins: [globalPlugin(false)],
    },
    {
        ...shared,
        entry: { 'tel3-with-utils': 'src/global-with-utils.ts' },
        format: ['iife'],
        globalName: 'Tel3',
        footer: { js: 'Tel3=Tel3.default;' },
        esbuildPlugins: [globalPlugin(true)],
    },
]);
