import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

async function readJson(path) {
    return JSON.parse(await readFile(new URL(path, root), 'utf8'));
}

const targets = ['chrome', 'firefox'];
const [requestedTarget] = process.argv.slice(2);
if (process.argv.length > 3 || (requestedTarget && !targets.includes(requestedTarget))) {
    console.error('Usage: node scripts/build.mjs [chrome|firefox]');
    process.exit(1);
}

const { displayName, version, description } = await readJson('package.json');
const base = await readJson('manifests/base.json');

for (const target of requestedTarget ? [requestedTarget] : targets) {
    const browserSettings = target === 'firefox' ? await readJson('manifests/firefox.json') : {};
    const manifest = {
        ...base,
        name: displayName,
        version,
        description,
        ...browserSettings,
    };

    const output = new URL(`build/${target}/`, root);
    await mkdir(output, { recursive: true });
    await Promise.all([
        copyFile(new URL('src/popup.html', root), new URL('popup.html', output)),
        copyFile(new URL('src/popup.css', root), new URL('popup.css', output)),
        copyFile(new URL('LICENSE', root), new URL('LICENSE', output)),
    ]);
    await writeFile(new URL('manifest.json', output), JSON.stringify(manifest, null, 2) + '\n');
    console.log(`Built Forum Plus ${version} in build/${target}`);
}
