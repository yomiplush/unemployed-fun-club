import path from 'node:path';
import { AppDb } from '../db';

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const visitsArg = argument('--visits');
const dbArg = argument('--db') ?? process.env.DB_PATH ?? 'var/mushoku.db';
if (!visitsArg || !/^\d+$/.test(visitsArg)) {
  console.error('usage: npm run db:seed -- --visits 775 [--db var/mushoku.db]');
  process.exit(1);
}
const visits = Number.parseInt(visitsArg, 10);
if (!Number.isSafeInteger(visits)) {
  console.error('visits must be a safe integer');
  process.exit(1);
}

const db = new AppDb(path.resolve(process.cwd(), dbArg));
db.seedVisits(visits);
console.log(`seeded visits_total=${visits} (receipts cleared) in ${path.resolve(process.cwd(), dbArg)}`);
db.close();
