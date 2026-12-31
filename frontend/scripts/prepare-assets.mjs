// Materialize browser dependencies at build time. An intact cache works offline.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const fonts = join(root, 'public/vendor/fonts');
await mkdir(join(fonts, 'files'), { recursive: true });

// Keep Fontsource's unicode ranges and Intercept's existing CSS family names.
let css = '';
for (const [pkg, styles] of [
  ['@fontsource-variable/saira', ['index']],
  ['@fontsource-variable/kode-mono', ['index']],
  ['@fontsource/saira-condensed', ['100', '200', '300', '400', '500', '600', '700', '800', '900']],
]) {
  const source = join(root, 'node_modules', pkg);
  await copyFile(join(source, 'LICENSE'), join(fonts, pkg.split('/')[1] + '-LICENSE.txt'));
  for (const style of styles) {
    const faces = await readFile(join(source, style + '.css'), 'utf8');
    for (const [, file] of faces.matchAll(/url\(\.\/(files\/[\w-]+\.woff2)\)/g)) {
      await copyFile(join(source, file), join(fonts, file));
    }
    css += faces.replaceAll(" Variable'", "'") + '\n';
  }
}
await writeFile(join(fonts, 'fonts.css'), css);

const model = 'standard_v3_3';
const destination = join(root, 'public/vendor/magika', model);
await mkdir(destination, { recursive: true });
const files = {
  'config.min.json': 'ae24c742205358f6ff6dfd5facb6743fb69743dbba8373e73da58ff0cbd695db',
  'model.json': 'd6d04589239670e2fd0dc3f9ccd5f5a4b1b3b7bea7ee72298cbbb1eee52181f2',
  'group1-shard1of1.bin': '6845b20533c637e1235dadca576dfa12b6dbf91bb81db64f34b78394be661a0e',
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
for (const [file, digest] of Object.entries(files)) {
  const path = join(destination, file);
  if (existsSync(path) && sha256(await readFile(path)) === digest) continue;
  const response = await globalThis.fetch('https://google.github.io/magika/models/' + model + '/' + file, {
    signal: globalThis.AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error('Magika download failed for ' + file + ': ' + response.status);
  const bytes = await response.arrayBuffer();
  if (sha256(new Uint8Array(bytes)) !== digest) throw new Error('Magika checksum mismatch for ' + file);
  await writeFile(path, new Uint8Array(bytes));
}
