import { loadConfig } from '../config';
import { AppDb } from '../db';

const config = loadConfig();
const db = new AppDb(config.dbPath);
console.log(`initialized ${config.dbPath} (integrity: ${db.integrityCheck()})`);
db.close();
