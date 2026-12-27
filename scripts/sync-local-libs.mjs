import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const threeLibs = path.join(root, 'node_modules', 'three', 'examples', 'jsm', 'libs');
const outLibs = path.join(root, 'public', 'libs');

const copyDir = (src, dest) => {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
};

copyDir(path.join(threeLibs, 'draco'), path.join(outLibs, 'draco'));
copyDir(path.join(threeLibs, 'basis'), path.join(outLibs, 'basis'));

console.log('Synced local Draco and Basis decoders into public/libs/');
