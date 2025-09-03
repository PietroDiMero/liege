import { getDb } from '../db.js';

const sql = `
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  discord_id TEXT UNIQUE NOT NULL,
  username TEXT NOT NULL,
  global_name TEXT,
  avatar TEXT,
  role_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(role_id) REFERENCES roles(id)
);
`;

export async function migrate() {
  const db = await getDb();
  await db.exec(sql);
  console.log('Migrations OK');
}

// Exécuter seulement si lancé directement
if (process.argv[1] && process.argv[1].endsWith('migrate.js')) {
  migrate().then(()=> process.exit(0));
}
