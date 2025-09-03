import { getDb } from '../db.js';

const run = async () => {
  const db = await getDb();
  const rows = await db.all(`SELECT u.id, u.discord_id, u.username, u.global_name, u.avatar, r.code as role_code, r.name as role_name, u.created_at
    FROM users u LEFT JOIN roles r ON r.id = u.role_id ORDER BY u.id DESC`);
  if(!rows.length){
    console.log('Aucun utilisateur.');
    return;
  }
  console.table(rows.map(r => ({
    id: r.id,
    discord: r.discord_id,
    username: r.username,
    global: r.global_name,
    role: r.role_code || '-',
    created: r.created_at
  })));
};
run().then(()=>process.exit(0));
