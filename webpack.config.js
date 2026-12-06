const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const ZipPlugin = require('zip-webpack-plugin');
const { name, displayName, version, description } = require('./package.json');

const outputDirectories = { chrome: 'build', firefox: 'build-firefox' };
const assets = {
    'src/background.js': 'background.js',
    'src/pages/help.html': 'help.html',
    'src/pages/help.js': 'help.js',
    'src/pages/whats-new.html': 'whats-new.html',
    'src/pages/permissions.html': 'permissions.html',
    'src/pages/permissions.js': 'permissions.js',
    'src/core.js': 'src/core.js',
    'src/content.js': 'src/content.js',
    'src/page-bridge.js': 'src/page-bridge.js',
    'src/styles.css': 'src/styles.css',
    'src/icons/icon16.png': 'icons/icon16.png',
    'src/icons/icon48.png': 'icons/icon48.png',
    'src/icons/icon128.png': 'icons/icon128.png',
    'src/icons/albatross.png': 'icons/albatross.png',
    'src/icons/raincoat.png': 'icons/raincoat.png',
    LICENSE: 'LICENSE',
};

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

module.exports = ({ browser = 'chrome' } = {}) => {
    if (!Object.hasOwn(outputDirectories, browser)) {
        throw new Error(`Unknown browser: ${browser}`);
    }

    return {
        context: __dirname,
        mode: 'production',
        // content.js is an imported bundle. Keep it and the other scripts byte-for-byte.
        entry: {},
        output: {
            path: path.resolve(__dirname, outputDirectories[browser]),
            clean: true,
        },
        optimization: { minimize: false },
        devtool: false,
        stats: 'errors-warnings',
        plugins: [
            new CopyWebpackPlugin({
                patterns: [
                    ...Object.entries(assets).map(([from, to]) => ({ from, to, toType: 'file' })),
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
