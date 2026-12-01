/**
 * npm run env:init
 *
 * - No .env yet:  creates it from .env.example and fills the secrets with
 *                 random values.
 * - .env exists:  adds only the keys that are new in .env.example (run this
 *                 after pulling a new phase). Existing values are never changed.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const examplePath = path.join(root, '.env.example');
const envPath = path.join(root, '.env');

// Keys that get a random value when they are empty
const GENERATED = {
  JWT_ACCESS_SECRET: () => crypto.randomBytes(48).toString('hex'),
  JWT_REFRESH_SECRET: () => crypto.randomBytes(48).toString('hex'),
  INTERNAL_SERVICE_TOKEN: () => crypto.randomBytes(48).toString('hex'),
  ADMIN_PASSWORD: () => `Admin@${crypto.randomBytes(6).toString('hex')}`,
};

/** "KEY=value" line -> fill in a generated value if the key needs one and is empty */
function fillLine(line, generatedNow) {
  const match = line.match(/^([A-Z0-9_]+)=\s*$/);
  if (match && GENERATED[match[1]]) {
    generatedNow.push(match[1]);
    return `${match[1]}=${GENERATED[match[1]]()}`;
  }
  return line;
}

const exampleLines = fs.readFileSync(examplePath, 'utf8').split(/\r?\n/);
const generatedNow = [];

if (!fs.existsSync(envPath)) {
  fs.writeFileSync(envPath, exampleLines.map((line) => fillLine(line, generatedNow)).join('\n'));
  console.log('Created backend/.env from backend/.env.example');
} else {
  const current = fs.readFileSync(envPath, 'utf8');
  const existingKeys = new Set([...current.matchAll(/^([A-Z0-9_]+)=/gm)].map((m) => m[1]));
  const missing = exampleLines.filter((line) => {
    const key = line.match(/^([A-Z0-9_]+)=/)?.[1];
    return key && !existingKeys.has(key);
  });

  if (missing.length === 0) {
    console.log('backend/.env is up to date - nothing changed.');
    process.exit(0);
  }
  const added = missing.map((line) => fillLine(line, generatedNow));
  fs.writeFileSync(envPath, `${current.trimEnd()}\n\n# ---- added by npm run env:init ----\n${added.join('\n')}\n`);
  console.log(`Added ${added.length} new key(s) to backend/.env: ${added.map((l) => l.split('=')[0]).join(', ')}`);
}

if (generatedNow.length > 0) console.log(`Generated random values for: ${generatedNow.join(', ')}`);
if (generatedNow.includes('ADMIN_PASSWORD')) console.log('Your admin password is in backend/.env (ADMIN_PASSWORD).');
