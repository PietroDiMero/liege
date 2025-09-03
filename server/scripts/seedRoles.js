import { getDb } from '../db.js';

const roles = [
  { code:'F', name:'Fondateur' },
  { code:'CF', name:'Co-Fondateur' },
  { code:'A', name:'Administrateur' },
  { code:'M', name:'Modérateur' },
  { code:'H', name:'Helper' },
  { code:'S', name:'Support' }
];

const run = async () => {
  const db = await getDb();
  for(const r of roles){
    await db.run('INSERT OR IGNORE INTO roles(code,name) VALUES(?,?)', [r.code, r.name]);
  }
  console.log('Roles seed OK');
  process.exit(0);
};
run();
