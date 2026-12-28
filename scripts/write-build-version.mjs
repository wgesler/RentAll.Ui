import fs from 'fs';
import path from 'path';

const assetsDir = path.join(process.cwd(), 'src', 'assets');
const outPath = path.join(assetsDir, 'build-version.json');

fs.mkdirSync(assetsDir, { recursive: true });

const payload = {
  version: process.env.RENTALL_VERSION || 'local',
  build: new Date().toISOString(),
  commit: process.env.GITHUB_SHA || 'local',
  shortCommit: process.env.GITHUB_SHA?.slice(0, 8) || 'local',
  branch: process.env.GITHUB_REF_NAME || 'local',
  workflow: process.env.GITHUB_WORKFLOW || 'local',
  buildNumber: process.env.GITHUB_RUN_NUMBER || 'local',
  environment: process.env.DEPLOY_ENVIRONMENT || 'local'
};

fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

console.log('Build information:', payload);