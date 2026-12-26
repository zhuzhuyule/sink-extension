import * as fs from 'fs';
import * as path from 'path';
import { createManifest, type BrowserTarget } from '../src/manifest';
import colorLog from './color-log';

export default function makeManifest(target: BrowserTarget, outDir: string) {
  return {
    name: 'make-manifest',
    closeBundle() {
      if (!fs.existsSync(outDir)) {
        fs.mkdirSync(outDir, { recursive: true });
      }

      const manifestPath = path.resolve(outDir, 'manifest.json');
      const manifest = createManifest(target);

      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

      colorLog(
        `\nManifest (${target}) written cleanly to: ${manifestPath}`,
        'success'
      );
    },
  };
}
