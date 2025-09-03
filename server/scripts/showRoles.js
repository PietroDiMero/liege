import { getDb } from '../db.js';
(async () => {
  const db = await getDb();
  const rows = await db.all('SELECT id, code, name FROM roles ORDER BY id');
  console.table(rows);
  process.exit(0);
})();
