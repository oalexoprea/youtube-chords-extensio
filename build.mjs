import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import * as esbuild from 'esbuild';

const root = import.meta.dirname;
const distDir = path.join(root, 'dist');
const publicDir = path.join(root, 'public');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, dstPath);
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

copyDir(publicDir, distDir);

await esbuild.build({
  entryPoints: [
    path.join(root, 'src/content.ts'),
    path.join(root, 'src/popup.ts'),
  ],
  outdir: distDir,
  bundle: true,
  format: 'iife',
  target: ['chrome114'],
  minify: true,
  sourcemap: false,
  define: {
    'process.env.NODE_ENV': '"production"',
  },
});

const manifest = JSON.parse(
  fs.readFileSync(path.join(distDir, 'manifest.json'), 'utf8')
);

const requiredAssets = [
  manifest.action?.default_popup,
  ...Object.values(manifest.icons || {}),
  ...Object.values(manifest.action?.default_icon || {}),
  ...(manifest.content_scripts || []).flatMap((cs) => [...(cs.js || []), ...(cs.css || [])]),
  ...(manifest.web_accessible_resources || []).flatMap((w) => w.resources || []),
].filter(Boolean);

for (const rel of requiredAssets) {
  const full = path.join(distDir, rel);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing manifest asset in dist/: ${rel}`);
  }
}

if (manifest.default_locale) {
  for (const locale of ['en', 'ro', 'fr']) {
    const locPath = path.join(distDir, '_locales', locale, 'messages.json');
    if (!fs.existsSync(locPath)) {
      throw new Error(`Missing locale file in dist/: _locales/${locale}/messages.json`);
    }
    const msgs = JSON.parse(fs.readFileSync(locPath, 'utf8'));
    const nameLen = msgs.extName?.message?.length ?? 0;
    const descLen = msgs.extDescription?.message?.length ?? 0;
    if (nameLen === 0 || nameLen > 75) {
      throw new Error(`Invalid extName length (${nameLen}) in locale ${locale}`);
    }
    if (descLen === 0 || descLen > 132) {
      throw new Error(`Invalid extDescription length (${descLen} > 132) in locale ${locale}`);
    }
  }
}

console.log('Chrome extension built successfully into dist/');

const zipName = `youtube-chords-extension-v${manifest.version}.zip`;
const zipOut = path.resolve(root, '..', zipName);

execSync(
  `rm -f "${zipOut}" && cd "${distDir}" && zip -r -q "${zipOut}" .`,
  { stdio: 'inherit' }
);
console.log(`Packaged archive: ${zipOut}`);
