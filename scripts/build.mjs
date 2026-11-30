import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

async function readJson(path) {
    return JSON.parse(await readFile(new URL(path, root), 'utf8'));
}

const targets = ['chrome', 'firefox'];
const args = process.argv.slice(2);
const packageZip = args[0] === '--zip';
const [requestedTarget] = packageZip ? args.slice(1) : args;
if (args.length > (packageZip ? 2 : 1) || (requestedTarget && !targets.includes(requestedTarget))) {
    console.error('Usage: node scripts/build.mjs [--zip] [chrome|firefox]');
    process.exit(1);
}

const { displayName, version, description } = await readJson('package.json');
const base = await readJson('manifests/base.json');
const sourceFiles = {
    'background.js': 'src/background.js',
    'help.html': 'src/pages/help.html',
    'help.js': 'src/pages/help.js',
    'whats-new.html': 'src/pages/whats-new.html',
    'src/core.js': 'src/core.js',
    'src/content.js': 'src/content.js',
    'src/page-bridge.js': 'src/page-bridge.js',
    'src/styles.css': 'src/styles.css',
    'icons/icon16.png': 'src/icons/icon16.png',
    'icons/icon48.png': 'src/icons/icon48.png',
    'icons/icon128.png': 'src/icons/icon128.png',
    'icons/albatross.png': 'src/icons/albatross.png',
    'icons/raincoat.png': 'src/icons/raincoat.png',
    LICENSE: 'LICENSE',
};
const sharedFiles = Object.fromEntries(await Promise.all(
    Object.entries(sourceFiles).map(async ([path, source]) => [path, await readFile(new URL(source, root))]),
));
const zipSync = packageZip ? (await import('fflate')).zipSync : null;

for (const target of requestedTarget ? [requestedTarget] : targets) {
    const browserSettings = await readJson(`manifests/${target}.json`);
    const manifest = {
        ...base,
        name: displayName,
        version,
        description,
        ...browserSettings,
    };
    const files = {
        ...sharedFiles,
        'manifest.json': Buffer.from(JSON.stringify(manifest, null, 2) + '\n'),
    };

    const output = new URL(`build/${target}/`, root);
    await Promise.all(['./', 'icons/', 'src/'].map((path) => mkdir(new URL(path, output), { recursive: true })));
    await Promise.all(Object.entries(files).map(([path, bytes]) => writeFile(new URL(path, output), bytes)));
    console.log(`Built ${displayName} ${version} in build/${target}`);

    if (zipSync) {
        const archive = `build/forum-plus-v${version}-${target}.zip`;
        await writeFile(new URL(archive, root), zipSync(files));
        console.log(`Packaged ${archive}`);
    }
}
