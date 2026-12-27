import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const TOKEN = process.env.VERCEL_TOKEN;
if (!TOKEN) {
  console.error('VERCEL_TOKEN is not set');
  process.exit(1);
}

const DIST_DIR = path.join(process.cwd(), 'dist');
const PROJECT_NAME = 'mobeen-drive-open-world';

function walkFiles(dir, base = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walkFiles(abs, rel));
    else out.push({ abs, rel });
  }
  return out;
}

async function uploadFile(absPath) {
  const buf = fs.readFileSync(absPath);
  const sha = crypto.createHash('sha1').update(buf).digest('hex');
  const res = await fetch('https://api.vercel.com/v2/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/octet-stream',
      'x-vercel-digest': sha,
      'Content-Length': String(buf.length),
    },
    body: buf,
  });
  if (!res.ok && res.status !== 409) {
    const txt = await res.text();
    throw new Error(`Upload failed (${res.status}) for ${absPath}: ${txt}`);
  }
  return { sha, size: buf.length };
}

async function main() {
  const files = walkFiles(DIST_DIR);
  console.log(`Uploading ${files.length} production files from dist/ to Vercel...`);
  const manifest = [];
  for (const f of files) {
    const { sha, size } = await uploadFile(f.abs);
    manifest.push({ file: f.rel, sha, size });
  }

  // Create production deployment
  const depRes = await fetch('https://api.vercel.com/v13/deployments?forceNew=1', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: PROJECT_NAME,
      target: 'production',
      files: manifest,
      projectSettings: {
        framework: null,
        buildCommand: null,
        outputDirectory: '.',
      },
      routes: [
        { handle: 'filesystem' },
        { src: '/(.*)', dest: '/index.html' },
      ],
    }),
  });
  const dep = await depRes.json();
  if (!depRes.ok) {
    throw new Error(`Deployment API error (${depRes.status}): ${JSON.stringify(dep)}`);
  }

  console.log(`Deployment created: id=${dep.id}, url=https://${dep.url}, state=${dep.readyState}`);

  // Poll until READY
  let finalDep = dep;
  for (let i = 0; i < 40; i++) {
    if (finalDep.readyState === 'READY' || finalDep.readyState === 'ERROR' || finalDep.readyState === 'CANCELED') break;
    await new Promise((r) => setTimeout(r, 2000));
    const check = await fetch(`https://api.vercel.com/v13/deployments/${dep.id}`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    finalDep = await check.json();
  }

  if (finalDep.readyState !== 'READY') {
    throw new Error(`Deployment did not reach READY state: ${finalDep.readyState}`);
  }

  const aliasList = finalDep.alias || [];
  const primaryUrl = aliasList.length > 0 ? `https://${aliasList[0]}` : `https://${finalDep.url}`;
  console.log(`VERCEL_LIVE_URL=${primaryUrl}`);
  console.log(`VERCEL_DEPLOYMENT_URL=https://${finalDep.url}`);
  console.log(`VERCEL_ALIASES=${JSON.stringify(aliasList)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
