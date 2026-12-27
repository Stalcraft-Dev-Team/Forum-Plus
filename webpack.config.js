const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const ZipPlugin = require('zip-webpack-plugin');
const { buildBundles, SOURCE_ROOT } = require('./scripts/bundles.cjs');
const { name, displayName, version, description } = require('./package.json');

const outputDirectories = { chrome: 'build', firefox: 'build-firefox' };
const assets = {
    'assets/whats-new-7tv.gif': 'assets/whats-new-7tv.gif',
    'node_modules/hls.js/dist/hls.light.min.js': 'src/hls.light.min.js',
    'node_modules/hls.js/LICENSE': 'hls-LICENSE.txt',
    'src/pages/profile-reader.html': 'profile-reader.html',
    'src/pages/profile-reader.js': 'profile-reader.js',
    'src/pages/help.html': 'help.html',
    'src/pages/help.js': 'help.js',
    'src/pages/whats-new.html': 'whats-new.html',
    'src/pages/permissions.html': 'permissions.html',
    'src/pages/permissions.js': 'permissions.js',
    'src/icons/icon16.png': 'icons/icon16.png',
    'src/icons/icon48.png': 'icons/icon48.png',
    'src/icons/icon128.png': 'icons/icon128.png',
    'src/icons/albatross.png': 'icons/albatross.png',
    'src/icons/raincoat.png': 'icons/raincoat.png',
    LICENSE: 'LICENSE',
};

// Emits src/core.js, src/content.js, src/page-bridge.js and src/styles.css built from
// src/modules/extension/ (see scripts/bundles.cjs).
class ExtensionBundlesPlugin {
    constructor(test = false) {
        this.test = test;
    }

    apply(compiler) {
        const { Compilation, sources } = compiler.webpack;
        compiler.hooks.thisCompilation.tap('ExtensionBundlesPlugin', (compilation) => {
            compilation.hooks.processAssets.tap(
                { name: 'ExtensionBundlesPlugin', stage: Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL },
                () => {
                    const workerFiles = [SOURCE_ROOT + '/core/profile-music-url.ts', 'src/background.js'];
                    const worker = workerFiles.map(file => {
                        compilation.fileDependencies.add(path.resolve(__dirname, file));
                        return readFileSync(path.resolve(__dirname, file), 'utf8').replace(/\r\n/g, '\n');
                    });
                    compilation.emitAsset('background.js', new sources.RawSource("'use strict';\n" + worker.join('\n')));
                    compilation.contextDependencies.add(path.join(__dirname, SOURCE_ROOT));
                    for (const bundle of buildBundles(__dirname, { test: this.test })) {
                        compilation.emitAsset(bundle.out, new sources.RawSource(bundle.contents));
                    }
                },
            );
        });
    }
}

function buildManifest(base, browser) {
    const manifest = {
        ...JSON.parse(base.toString('utf8')),
        ...JSON.parse(readFileSync(path.join(__dirname, 'manifests', `${browser}.json`), 'utf8')),
        name: displayName,
        version,
        description,
    };

    if (browser === 'firefox') {
        const envFile = path.join(__dirname, '.env');
        if (existsSync(envFile)) process.loadEnvFile(envFile);
        const amoId = process.env.AMO_ID?.trim();
        if (amoId) manifest.browser_specific_settings.gecko.id = amoId;
    }

    return JSON.stringify(manifest, null, 2) + '\n';
}

module.exports = ({ browser = 'chrome', test = false } = {}) => {
    require('./scripts/prepare-release.cjs').prepareRelease(__dirname);
    if (!Object.hasOwn(outputDirectories, browser)) {
        throw new Error(`Unknown browser: ${browser}`);
    }

    return {
        context: __dirname,
        mode: 'production',
        // Scripts are copied as is; the four bundles come from ExtensionBundlesPlugin.
        entry: {},
        output: {
            path: path.resolve(__dirname, outputDirectories[browser]),
            clean: true,
        },
        optimization: { minimize: false },
        devtool: false,
        stats: 'errors-warnings',
        plugins: [
            new ExtensionBundlesPlugin(Boolean(test)),
            new CopyWebpackPlugin({
                patterns: [
                    ...Object.entries(assets).map(([from, to]) => ({
                        from, to, toType: 'file',
                        // Windows checkout and the AMO source archive must produce identical files.
                        ...(/\.(?:js|html)$/.test(from) || from === 'LICENSE'
                            ? { transform: data => data.toString('utf8').replace(/\r\n/g, '\n') }
                            : {}),
                    })),
                    { from: 'src/setting-examples/*.{png,gif}', to: 'setting-examples/[name][ext]' },
                    {
                        from: 'manifests/base.json',
                        to: 'manifest.json',
                        transform: (base) => buildManifest(base, browser),
                    },
                ],
            }),
            new ZipPlugin({ filename: `${name}-v${version}-${browser}.zip` }),
        ],
    };
};
