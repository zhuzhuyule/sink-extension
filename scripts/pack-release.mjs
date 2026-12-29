import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const version = pkg.version;
const releasesDir = path.join(ROOT, 'releases');

function assertManifestClean(distDir, target) {
  const manifestPath = path.join(distDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing built manifest: ${manifestPath}`);
  }
  const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (m.version !== version) {
    throw new Error(`${target} manifest version ${m.version} !== package.json ${version}`);
  }
  if (m.manifest_version !== 3) {
    throw new Error(`${target} manifest_version must be 3`);
  }
  if (m.host_permissions && m.host_permissions.length > 0) {
    throw new Error(
      `${target} manifest must not declare broad required host_permissions: ${JSON.stringify(m.host_permissions)}`
    );
  }
  if (!Array.isArray(m.optional_host_permissions) || m.optional_host_permissions.length === 0) {
    throw new Error(`${target} manifest must declare optional_host_permissions`);
  }
  if (Array.isArray(m.permissions) && m.permissions.includes('tabs')) {
    throw new Error(`${target} manifest must not declare broad 'tabs' permission`);
  }
  for (const iconFile of Object.values(m.icons || {})) {
    const full = path.join(distDir, String(iconFile));
    if (!fs.existsSync(full)) {
      throw new Error(`${target} missing icon asset: ${iconFile}`);
    }
  }
  console.log(`✓ Verified ${target} manifest v${m.version} (${distDir})`);
}

function zipDir(srcDir, outZip) {
  if (fs.existsSync(outZip)) fs.unlinkSync(outZip);
  execFileSync('zip', ['-r', '-q', outZip, '.', '-x', '*.DS_Store', '*.map'], {
    cwd: srcDir,
    stdio: 'inherit',
  });
  const sizeKb = (fs.statSync(outZip).size / 1024).toFixed(1);
  console.log(`✓ Packed ${path.relative(ROOT, outZip)} (${sizeKb} KB)`);
}

function zipSource(outZip) {
  if (fs.existsSync(outZip)) fs.unlinkSync(outZip);
  execFileSync(
    'zip',
    [
      '-r',
      '-q',
      outZip,
      '.',
      '-x',
      '.git/*',
      '.git',
      'node_modules/*',
      'sink-tool/*',
      'sink-tool-firefox/*',
      'releases/*',
      'coverage/*',
      '*.zip',
      '*.pem',
      '*.DS_Store',
      '**/.DS_Store',
    ],
    {
      cwd: ROOT,
      stdio: 'inherit',
    }
  );
  const sizeKb = (fs.statSync(outZip).size / 1024).toFixed(1);
  console.log(`✓ Packed ${path.relative(ROOT, outZip)} (${sizeKb} KB)`);
}

const chromeDir = path.join(ROOT, 'sink-tool');
const firefoxDir = path.join(ROOT, 'sink-tool-firefox');

assertManifestClean(chromeDir, 'chrome');
assertManifestClean(firefoxDir, 'firefox');

fs.mkdirSync(releasesDir, { recursive: true });

zipDir(chromeDir, path.join(releasesDir, `sink-extension-chrome-v${version}.zip`));
zipDir(firefoxDir, path.join(releasesDir, `sink-extension-firefox-v${version}.zip`));
zipSource(path.join(releasesDir, `sink-extension-source-v${version}.zip`));
