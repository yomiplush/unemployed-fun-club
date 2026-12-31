import path from 'node:path';
import { AppDb } from '../db';

const dbArg = process.argv[2] ?? process.env.DB_PATH ?? 'var/mushoku.db';
const db = new AppDb(path.resolve(process.cwd(), dbArg));
const integrity = db.integrityCheck();
const visits = db.getVisitTotal();
const cheers = db.getCheers();
console.log(`db=${path.resolve(process.cwd(), dbArg)}`);
console.log(`integrity=${integrity}`);
console.log(`visits_total=${visits}`);
console.log(`cheers=${JSON.stringify(cheers.counts)} total=${cheers.total}`);
db.close();
if (integrity !== 'ok') process.exitCode = 1;
