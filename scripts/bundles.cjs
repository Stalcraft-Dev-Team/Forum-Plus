'use strict';

// Builds the four extension scripts from src/modules/extension/ the same way the upstream
// Forum+ project does (scripts/build.mjs there):
//   src/core.js        = core/*.js concatenated in name order
//   src/content.js     = esbuild IIFE of plugins/pluginLoader.ts + content/*.js concatenated
//   src/page-bridge.js = page-bridge/*.js concatenated
//   src/styles.css     = styles/*.css concatenated
// Concatenated parts are normalised to LF; .gitattributes keeps the .ts sources LF too, so the
// output is identical on every OS.

const fs = require('node:fs');
const path = require('node:path');
const { buildSync, transformSync } = require('esbuild');

const SOURCE_ROOT = path.join('src', 'modules', 'extension');

const BUNDLES = [
    { dir: 'core', out: 'src/core.js', ext: '.js', loader: 'js' },
    { dir: 'content', out: 'src/content.js', ext: '.js', loader: 'js', pluginEntry: 'plugins/pluginLoader.ts' },
    { dir: 'styles', out: 'src/styles.css', ext: '.css', loader: 'css' },
    { dir: 'page-bridge', out: 'src/page-bridge.js', ext: '.js', loader: 'js' },
];

const lf = (text) => text.replace(/\r\n?/g, '\n');

function readParts(absDir, ext) {
    return fs
        .readdirSync(absDir)
        .filter((name) => name.endsWith(ext))
        .sort()
        .map((name) => ({ file: path.join(absDir, name), text: lf(fs.readFileSync(path.join(absDir, name), 'utf8')) }));
}

function bundlePlugins(rootDir, relEntry) {
    const result = buildSync({
        entryPoints: [path.join(rootDir, SOURCE_ROOT, relEntry)],
        absWorkingDir: rootDir,
        bundle: true,
        write: false,
        format: 'iife',
        platform: 'browser',
        target: 'es2020',
        minify: false,
        sourcemap: false,
        logLevel: 'silent',
    });
    return lf(result.outputFiles[0].text);
}

// Returns [{ out, files, contents }] for every bundle.
function buildBundles(rootDir) {
    return BUNDLES.map((spec) => {
        const absDir = path.join(rootDir, SOURCE_ROOT, spec.dir);
        const parts = readParts(absDir, spec.ext);
        if (parts.length === 0) throw new Error(`No ${spec.ext} sources in ${absDir}`);
        const plugin = spec.pluginEntry ? bundlePlugins(rootDir, spec.pluginEntry) : '';
        const contents = (plugin ? plugin + '\n' : '') + parts.map((p) => p.text).join('');
        // Syntax check of the joined result: parts share closures, so a lone part is not valid.
        transformSync(contents, { loader: spec.loader, minify: false, target: spec.loader === 'js' ? 'es2020' : undefined, logLevel: 'silent' });
        return { out: spec.out, files: parts.map((p) => p.file), contents };
    });
}

module.exports = { buildBundles, SOURCE_ROOT };

// node scripts/bundles.cjs <outDir> — writes the bundles without webpack.
if (require.main === module) {
    const rootDir = path.resolve(__dirname, '..');
    const outDir = path.resolve(process.argv[2] || path.join(rootDir, 'build-bundles'));
    for (const bundle of buildBundles(rootDir)) {
        const file = path.join(outDir, bundle.out);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, bundle.contents);
        console.log(path.relative(rootDir, file), bundle.contents.length);
    }
}
