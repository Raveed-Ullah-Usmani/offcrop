import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../extension/', import.meta.url));
const manifest = JSON.parse(await readFile(join(source, 'manifest.json'), 'utf8'));
const output = fileURLToPath(new URL(`../dist/${manifest.version}/`, import.meta.url));
await mkdir(output, { recursive: true });

for (const browser of ['chrome', 'firefox']) {
  const staging = await mkdtemp(join(output, `.offcrop-${browser}-`));
  const archive = join(staging, `offcrop-${manifest.version}-${browser}.zip`);
  const packageDirectory = join(staging, 'extension');
  const browserManifest = structuredClone(manifest);

  if (browser === 'chrome') {
    delete browserManifest.background.scripts;
    delete browserManifest.browser_specific_settings;
  } else {
    delete browserManifest.background.service_worker;
    delete browserManifest.minimum_chrome_version;
  }

  try {
    await cp(source, packageDirectory, { recursive: true });
    await writeFile(join(packageDirectory, 'manifest.json'), JSON.stringify(browserManifest, null, 2) + '\n');
    const background = browserManifest.background.scripts ?? [browserManifest.background.service_worker];
    const files = ['manifest.json', ...Object.values(browserManifest.icons), ...background,
      ...browserManifest.content_scripts.flatMap(({ js, css }) => [...js, ...css])];
    execFileSync('zip', ['-q', '-X', archive, ...new Set(files)], { cwd: packageDirectory });
    const destination = join(output, `offcrop-${manifest.version}-${browser}.zip`);
    await rename(archive, destination);
    console.log(destination);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
