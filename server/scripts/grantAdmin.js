// Usage: node server/scripts/grantAdmin.js <discord_id> <role_code>
// role_code: F | CF | A | M | H | S
import { getDb } from '../db.js';

async function run(){
  const [,, discordId, roleCode] = process.argv;
  if(!discordId || !roleCode){
    console.error('Usage: node server/scripts/grantAdmin.js <discord_id> <role_code>');
    process.exit(1);
  }
  const db = await getDb();
  const role = await db.get('SELECT id FROM roles WHERE code=?', [roleCode]);
  if(!role){
    console.error('Rôle inconnu:', roleCode);
    process.exit(1);
  }
  const user = await db.get('SELECT * FROM users WHERE discord_id=?', [discordId]);
  if(!user){
    console.error('Utilisateur inconnu, connecte-toi une première fois via OAuth.');
    process.exit(1);
  }
  await db.run('UPDATE users SET role_id=? WHERE id=?', [role.id, user.id]);
  console.log(`Rôle ${roleCode} attribué à l’utilisateur id=${user.id} (discord_id=${discordId}).`);
  process.exit(0);
}
run();
