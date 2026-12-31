import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { AppDb } from '../db';
import { loadConfig } from '../config';

const KEEP = 7;
const config = loadConfig();
const db = new AppDb(config.dbPath);
const backupDir = path.resolve(process.cwd(), process.env.BACKUP_DIR ?? 'var/backups');
mkdirSync(backupDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.join(backupDir, `mushoku-${stamp}.db`);
db.raw.prepare('VACUUM INTO ?').run(target);

const checkDb = new AppDb(target);
const integrity = checkDb.integrityCheck();
const visits = checkDb.getVisitTotal();
const cheers = checkDb.getCheers();
checkDb.close();
db.close();

if (integrity !== 'ok') {
  throw new Error(`backup integrity check failed: ${integrity}`);
}

const files = readdirSync(backupDir)
  .filter((name) => /^mushoku-.*\.db$/.test(name))
  .map((name) => ({ name, time: statSync(path.join(backupDir, name)).mtimeMs }))
  .sort((left, right) => right.time - left.time);
for (const old of files.slice(KEEP)) {
  rmSync(path.join(backupDir, old.name));
}

console.log(`backup ok: ${target}`);
console.log(`integrity=${integrity} visits=${visits} cheers=${JSON.stringify(cheers.counts)} total=${cheers.total}`);
console.log(`kept ${Math.min(files.length, KEEP)} backup(s) in ${backupDir}`);
