'use strict';

// Builds the four extension scripts from src/modules/extension/ (see bundles.json there):
//   src/core.js        = core/*.ts          (one shared scope, wrapped in an IIFE)
//   src/content.js     = esbuild IIFE of plugins/pluginLoader.ts + content/**/*.ts (one shared scope, IIFE)
//   src/page-bridge.js = page-bridge/*.ts   (one shared scope, IIFE)
//   src/styles.css     = styles/*.css
// The order of files is the order in bundles.json. Files of a script are not modules: they are
// consecutive pieces of the same scope that were cut at top-level statement boundaries, so a name
// declared in one file is visible in the files after and before it without import.
// The joined script is compiled with esbuild (TypeScript loader), so a file may use TS syntax.
// Line endings are normalised to LF so the output is identical on every OS.

const fs = require('node:fs');
const path = require('node:path');
const { buildSync, transformSync } = require('esbuild');

const SOURCE_ROOT = path.join('src', 'modules', 'extension');
const SCRIPT_KINDS = ['core', 'content', 'pageBridge'];

const lf = (text) => text.replace(/\r\n?/g, '\n');

function readManifest(rootDir) {
    return JSON.parse(fs.readFileSync(path.join(rootDir, SOURCE_ROOT, 'bundles.json'), 'utf8'));
}

// Flattens manifest items: a string is a file, an object wraps its files in open/close text.
function collectFiles(items, out = []) {
    for (const item of items) {
        if (typeof item === 'string') out.push(item);
        else collectFiles(item.files, out);
    }
    return out;
}

function readSource(rootDir, rel) {
    const file = path.join(rootDir, SOURCE_ROOT, rel);
    if (!fs.existsSync(file)) throw new Error(`bundles.json lists a missing file: ${rel}`);
    return lf(fs.readFileSync(file, 'utf8'));
}

function assemble(rootDir, items) {
    return items
        .map((item) => (typeof item === 'string'
            ? readSource(rootDir, item)
            : item.open + assemble(rootDir, item.files) + item.close))
        .join('\n');
}

// Every .ts/.css file under the source folders must be listed, otherwise it silently never ships.
function checkNothingUnlisted(rootDir, manifest) {
    const listed = new Set();
    for (const kind of SCRIPT_KINDS) collectFiles(manifest[kind].files, []).forEach((f) => listed.add(f));
    manifest.styles.files.forEach((f) => listed.add(f));
    const base = path.join(rootDir, SOURCE_ROOT);
    const unlisted = [];
    const walk = (dir) => {
        for (const entry of fs.readdirSync(path.join(base, dir), { withFileTypes: true })) {
            const rel = path.posix.join(dir.split(path.sep).join('/'), entry.name);
            if (entry.isDirectory()) walk(rel);
            else if (/\.(ts|css)$/.test(entry.name) && !listed.has(rel)) unlisted.push(rel);
        }
    };
    for (const dir of ['core', 'content', 'page-bridge', 'styles']) walk(dir);
    if (unlisted.length) throw new Error(`Not listed in bundles.json: ${unlisted.join(', ')}`);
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
        // Keep Cyrillic as is: escaping it as \uXXXX adds ~160 KB and makes the shipped code unreadable.
        charset: 'utf8',
        minify: false,
        sourcemap: false,
        logLevel: 'silent',
    });
    return lf(result.outputFiles[0].text);
}

// Test builds (`npm run buildChrome:test`, `--env test`) enable features that are not
// released yet; ordinary builds get `__FP_TEST_BUILD__ = false`.
function buildDefines(options) {
    return { __FP_TEST_BUILD__: options?.test ? 'true' : 'false' };
}

function compileScript(code, label, defines) {
    try {
        return lf(transformSync(code, { loader: 'ts', target: 'es2020', charset: 'utf8', minify: false, sourcemap: false, logLevel: 'silent', define: defines }).code);
    } catch (error) {
        throw new Error(`${label}: ${error.errors?.map((e) => `${e.text} (${e.location?.line}:${e.location?.column})`).join('; ') || error.message}`);
    }
}

// Returns [{ out, files, contents }] for every bundle.
function buildBundles(rootDir, options = {}) {
    const manifest = readManifest(rootDir);
    checkNothingUnlisted(rootDir, manifest);
    const defines = buildDefines(options);
    const result = [];

    for (const kind of SCRIPT_KINDS) {
        const spec = manifest[kind];
        const script = compileScript(spec.open + assemble(rootDir, spec.files) + spec.close, spec.out, defines);
        const plugins = spec.plugins ? bundlePlugins(rootDir, spec.plugins) : '';
        result.push({ out: spec.out, files: collectFiles(spec.files), contents: (plugins ? plugins + '\n' : '') + script });
    }

    const css = manifest.styles.files.map((rel) => readSource(rootDir, rel)).join('\n');
    transformSync(css, { loader: 'css', logLevel: 'silent' }); // syntax check only, the CSS ships as written
    result.push({ out: manifest.styles.out, files: manifest.styles.files, contents: css });
    return result;
}

module.exports = { buildBundles, SOURCE_ROOT };

// node scripts/bundles.cjs <outDir> — writes the bundles without webpack.
if (require.main === module) {
    const rootDir = path.resolve(__dirname, '..');
    const outDir = path.resolve(process.argv[2] || path.join(rootDir, 'build-bundles'));
    for (const bundle of buildBundles(rootDir, { test: process.argv.includes('--test') })) {
        const file = path.join(outDir, bundle.out);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, bundle.contents);
        console.log(path.relative(rootDir, file), bundle.contents.length);
    }
}
