import { getDb } from '../db.js';
(async () => {
  const db = await getDb();
  const tables = await db.all(`SELECT name, sql FROM sqlite_master WHERE type='table' ORDER BY name`);
  for(const t of tables){
    console.log(`\nTable: ${t.name}\n${t.sql}\n`);
  }
  process.exit(0);
})();
