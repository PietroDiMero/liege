import { getDb } from '../db.js';

// Script pour ajouter le rôle de base (code 'U') si absent
(async () => {
  const db = await getDb();
  const existing = await db.get('SELECT id FROM roles WHERE code=?', ['U']);
  if(existing){
    console.log('Rôle U déjà présent');
  } else {
    await db.run('INSERT INTO roles(code,name) VALUES(?,?)', ['U','Utilisateur']);
    console.log('Rôle U inséré');
  }
  process.exit(0);
})();
