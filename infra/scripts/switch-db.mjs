#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..', '..');
const prismaDir = path.join(rootDir, 'apps', 'api', 'prisma');

const target = (process.argv[2] ?? '').trim().toLowerCase();
if (target !== 'mysql' && target !== 'postgres' && target !== 'postgresql') {
  console.error('Usage: node infra/scripts/switch-db.mjs <mysql|postgres>');
  process.exit(1);
}

const isMysql = target === 'mysql';
const sourceSchema = path.join(
  prismaDir,
  isMysql ? 'schema.mysql.prisma' : 'schema.prisma',
);
const activeSchema = path.join(prismaDir, 'schema.prisma');
const pgBackup = path.join(prismaDir, 'schema.postgresql.prisma');

if (!fs.existsSync(sourceSchema)) {
  console.error(`Missing schema template: ${sourceSchema}`);
  process.exit(1);
}

if (isMysql) {
  const current = fs.readFileSync(activeSchema, 'utf8');
  if (current.includes('provider = "postgresql"') && !fs.existsSync(pgBackup)) {
    fs.writeFileSync(pgBackup, current, 'utf8');
  }
  fs.copyFileSync(sourceSchema, activeSchema);
  console.log('[Sunbun DB] Switched apps/api/prisma/schema.prisma to MySQL provider.');
  console.log(
    '[Sunbun DB] Set DATABASE_URL="mysql://user:password@localhost:3306/sunbun" in .env, then run:',
  );
  console.log('            npm.cmd run prisma:generate && npx.cmd --workspace=@sunbun/api prisma db push');
} else {
  const pgSource = fs.existsSync(pgBackup) ? pgBackup : activeSchema;
  const content = fs.readFileSync(pgSource, 'utf8');
  if (!content.includes('provider = "postgresql"')) {
    console.error('[Sunbun DB] Could not locate PostgreSQL schema backup at schema.postgresql.prisma.');
    process.exit(1);
  }
  fs.copyFileSync(pgSource, activeSchema);
  console.log('[Sunbun DB] Switched apps/api/prisma/schema.prisma to PostgreSQL provider.');
}

try {
  execSync('npx.cmd --workspace=@sunbun/api prisma generate', {
    cwd: rootDir,
    stdio: 'inherit',
  });
} catch {
  console.warn('[Sunbun DB] Warning: prisma generate exited non-zero; check DATABASE_URL before connecting.');
}
