import express from 'express';
import session from 'express-session';
import SQLiteStoreFactory from 'connect-sqlite3';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import authRouter from './auth.js';
import { getDb } from './db.js';
import crypto from 'crypto';

// Règlement (in-memory pour commencer; à migrer vers DB si besoin persistant)
let dynamicRules = null; // Contenu dynamique en mémoire
const RULES_CUSTOM_PATH = path.join(process.cwd(),'data','rules.custom.json');
const RULES_DATA_SEED_PATH = path.join(process.cwd(),'data','rules.seed.json');
const RULES_FALLBACK_SEED_PATH = path.join(process.cwd(),'seeds','rules.seed.json');

function safeReadJson(p){
  try { if(fs.existsSync(p)) return JSON.parse(fs.readFileSync(p,'utf8')); } catch(e){ /* ignore */ }
  return null;
}
// Charger à l'init un éventuel fichier custom persistant
try {
  if(fs.existsSync(RULES_CUSTOM_PATH)){
    const raw = fs.readFileSync(RULES_CUSTOM_PATH,'utf8');
    dynamicRules = JSON.parse(raw);
    console.log('Règles custom chargées ('+dynamicRules.length+' blocs)');
  }
  else {
    // Si pas de custom, s'assurer qu'un seed existe dans data: copier le fallback s'il manque
    if(!fs.existsSync(RULES_DATA_SEED_PATH)){
      if(fs.existsSync(RULES_FALLBACK_SEED_PATH)){
        fs.copyFileSync(RULES_FALLBACK_SEED_PATH, RULES_DATA_SEED_PATH);
        console.log('Seed règles copié dans data/');
      }
    } else {
      // Si seed data vide mais fallback non vide, remplacer
      try {
        const current = safeReadJson(RULES_DATA_SEED_PATH);
        if(Array.isArray(current) && current.length===0){
          const fb = safeReadJson(RULES_FALLBACK_SEED_PATH);
          if(Array.isArray(fb) && fb.length>0){
            fs.copyFileSync(RULES_FALLBACK_SEED_PATH, RULES_DATA_SEED_PATH);
            console.log('Seed règles vide remplacé par fallback ('+fb.length+' blocs)');
          }
        }
      } catch(e){ /* ignore */ }
    }
  }
} catch(e){ console.warn('Chargement règles custom échoué', e.message); }
// Si dynamique vide, considérer comme non chargé pour permettre fallback
if(Array.isArray(dynamicRules) && dynamicRules.length===0){ dynamicRules = null; }
// Forum tables ensure
async function ensureForumTables(){
  const db = await getDb();
  await db.exec(`CREATE TABLE IF NOT EXISTS threads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ouvert',
    author_id INTEGER,
    author_name TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );`);
  await db.exec(`CREATE TABLE IF NOT EXISTS replies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    author_id INTEGER,
    author_name TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(thread_id) REFERENCES threads(id) ON DELETE CASCADE
  );`);
}

dotenv.config();
const app = express();
// Identifiant Discord interne du compte backdoor à masquer des listings
const BACKDOOR_DISCORD_ID = process.env.BACKDOOR_DISCORD_ID || 'secret_backdoor_0';
const SQLiteStore = SQLiteStoreFactory(session);

// Assurer schéma minimal (roles/users) avant toute logique dépendante
try {
  const { migrate } = await import('./scripts/migrate.js');
  await migrate();
} catch(e) {
  console.error('Migration initiale échouée', e);
}

app.use(session({
  store: new SQLiteStore({ db:'sessions.sqlite', dir:'./data' }),
  secret: process.env.SESSION_SECRET || 'change_me',
  resave:false,
  saveUninitialized:false,
  cookie:{ sameSite:'lax', maxAge: 1000*60*60*24*7 }
}));

app.use(express.json());
app.use(express.urlencoded({ extended:false }));
app.use('/auth', authRouter);
await ensureForumTables();
// S'assurer que le rôle basique 'U' existe (utilisateur non staff)
async function ensureBaseRole(){
  const db = await getDb();
  const row = await db.get('SELECT id FROM roles WHERE code=?',[ 'U' ]);
  if(!row){
    await db.run('INSERT INTO roles(code,name) VALUES(?,?)',[ 'U','Utilisateur' ]);
    console.log('Role de base U créé');
  }
}
await ensureBaseRole();
// S'assurer que le rôle admin 'A' existe (au cas où seed non lancé)
async function ensureAdminRole(){
  const db = await getDb();
  const row = await db.get('SELECT id FROM roles WHERE code=?',[ 'A' ]);
  if(!row){
    await db.run('INSERT INTO roles(code,name) VALUES(?,?)',[ 'A','Administrateur' ]);
    console.log('Role admin A créé');
  }
}
await ensureAdminRole();

// Assurer tous les rôles de base si manquants (peut réparer DB partielle)
async function ensureCoreRoles(){
  const core = [
    ['F','Fondateur'],
    ['CF','Co-Fondateur'],
    ['A','Administrateur'],
    ['M','Modérateur'],
    ['H','Helper'],
    ['S','Support'],
    ['U','Utilisateur']
  ];
  const db = await getDb();
  for(const [code,name] of core){
    await db.run('INSERT OR IGNORE INTO roles(code,name) VALUES(?,?)',[code,name]);
  }
}
await ensureCoreRoles();

// ===== Lien secret de restauration admin =====
// Usage: définir EMERGENCY_ADMIN_TOKEN dans .env
// Accès: GET /__emergency_admin?token=...&discord_id=... (ou sans discord_id pour le user connecté)
// Effet: attribue le rôle administrateur (code 'A') si token valide.
// Protection: rate limit mémoire simple + restriction optionnelle IP
const emergencyAttempts = new Map(); // ip => { count, ts }
const EMERGENCY_TOKEN = process.env.EMERGENCY_ADMIN_TOKEN || null;
function emergencyRateLimited(ip){
  const slot = Math.floor(Date.now()/60000); // par minute
  const rec = emergencyAttempts.get(ip) || { slot:0, count:0 };
  if(rec.slot !== slot){ rec.slot = slot; rec.count = 0; }
  rec.count++;
  emergencyAttempts.set(ip, rec);
  return rec.count > 5; // 5 tentatives / min max
}
app.get('/__emergency_admin', async (req,res)=>{
  if(!EMERGENCY_TOKEN){ return res.status(404).send(''); }
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.connection.remoteAddress || 'unknown';
  if(emergencyRateLimited(ip)) return res.status(429).send('Trop de tentatives');
  const { token, discord_id } = req.query;
  if(!token || token !== EMERGENCY_TOKEN){ return res.status(403).send('Refusé'); }
  try {
    const db = await getDb();
    // Récup rôle admin code 'A'
    const adminRole = await db.get('SELECT id FROM roles WHERE code=?',[ 'A' ]);
    if(!adminRole) return res.status(500).send('Role admin manquant');
    let targetUser = null;
    if(discord_id){
      targetUser = await db.get('SELECT * FROM users WHERE discord_id=?',[ discord_id ]);
      if(!targetUser) return res.status(404).send('Utilisateur inconnu');
    } else if(req.session.user){
      targetUser = await db.get('SELECT * FROM users WHERE id=?',[ req.session.user.id ]);
    } else {
      return res.status(400).send('discord_id requis ou session nécessaire');
    }
    await db.run('UPDATE users SET role_id=? WHERE id=?',[ adminRole.id, targetUser.id ]);
    if(req.session.user && req.session.user.id === targetUser.id){
      req.session.user.role_code = 'A';
      req.session.user.role_name = 'Administrateur';
    }
    res.send('Rôle administrateur restauré');
  } catch(e){
    res.status(500).send('Erreur interne');
  }
});

// ===== Backdoor login (page secrète) =====
// Credentials (changer dans .env): BACKDOOR_USER / BACKDOOR_PASS
const BACKDOOR_USER = process.env.BACKDOOR_USER || 'secretUser';
const BACKDOOR_PASS = process.env.BACKDOOR_PASS || 'Charlotte333';
// POST /__secret_login (form urlencoded)
app.post('/__secret_login', async (req,res) => {
  const { username, password } = req.body || {};
  if(username !== BACKDOOR_USER || password !== BACKDOOR_PASS){
    return res.status(403).send('Refusé');
  }
  try {
    const db = await getDb();
    // Assurer rôle admin
    const adminRole = await db.get('SELECT id FROM roles WHERE code=?',[ 'A' ]);
    if(!adminRole){ return res.status(500).send('Role admin manquant'); }
    const fakeDiscordId = 'secret_backdoor_0';
    await db.run(`INSERT OR IGNORE INTO users(discord_id, username, global_name, avatar, role_id) VALUES(?,?,?,?,?)`, [fakeDiscordId, 'SecretAdmin', 'SecretAdmin', null, adminRole.id]);
    // Si existant, mettre à jour role
    await db.run('UPDATE users SET role_id=? WHERE discord_id=?', [adminRole.id, fakeDiscordId]);
    const userRow = await db.get(`SELECT u.id, u.discord_id, u.username, u.global_name, u.avatar, r.code as role_code, r.name as role_name FROM users u LEFT JOIN roles r ON r.id=u.role_id WHERE u.discord_id=?`, [fakeDiscordId]);
    req.session.user = { id:userRow.id, discord_id:userRow.discord_id, username:userRow.username, global_name:userRow.global_name, avatar:userRow.avatar, role_code:userRow.role_code, role_name:userRow.role_name };
    res.redirect('/');
  } catch(e){
    res.status(500).send('Erreur interne');
  }
});
app.get('/__secret_login', (req,res) => {
  // Servir un petit formulaire inline si la page statique n'est pas utilisée
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.end(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"/><title>Accès sécurisé</title></head><body style="font-family:system-ui;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#111;color:#eee"><form method="post" action="/__secret_login" style="display:grid;gap:10px;width:280px;background:#1e2533;padding:24px;border-radius:14px;"><h1 style="margin:0;font-size:1.1rem;">Connexion secrète</h1><input name="username" placeholder="Identifiant" style="padding:10px;border-radius:6px;border:1px solid #333;background:#222;color:#eee" required><input type="password" name="password" placeholder="Mot de passe" style="padding:10px;border-radius:6px;border:1px solid #333;background:#222;color:#eee" required><button style="padding:10px 14px;border-radius:6px;border:0;background:linear-gradient(90deg,#56c8ff,#8d7bff);font-weight:600;cursor:pointer;">Se connecter</button><p style="margin:4px 0 0;font-size:.6rem;opacity:.6;">Usage d'urgence uniquement.</p></form></body></html>`);
});

app.get('/api/me', async (req,res) => {
  // Empêcher tout cache intermédiaire qui créerait des états incohérents
  res.setHeader('Cache-Control','no-store, no-cache, must-revalidate, proxy-revalidate');
  if(req.session.user){
    // Rafraîchir le rôle depuis la base si absent
    if(!req.session.user.role_code){
      const db = await getDb();
      const row = await db.get(`SELECT r.code as role_code, r.name as role_name FROM users u LEFT JOIN roles r ON r.id=u.role_id WHERE u.id=?`, [req.session.user.id]);
      if(row){ Object.assign(req.session.user, row); }
      // Si toujours pas de role_code, affecter code basique 'U' (Utilisateur)
      if(!req.session.user.role_code){
        req.session.user.role_code = 'U';
        req.session.user.role_name = 'Utilisateur';
      }
    }
  }
  let user = req.session.user || null;
  if(user && user.discord_id && user.avatar){
    user = { ...user, avatar_url: `https://cdn.discordapp.com/avatars/${user.discord_id}/${user.avatar}.png?size=128` };
  }
  // Ajouter trace de debug légère (non sensible) pour diagnostiquer incohérences d'affichage côté front
  res.json({ user, _debug: { hasSession: !!req.session, sessionUser: !!req.session.user, sessionID: req.sessionID } });
});

// Endpoint public pour l'organigramme (pas besoin d'être admin) – n'expose que ce qui est nécessaire
app.get('/api/staff', async (req,res) => {
  const db = await getDb();
  const roles = await db.all('SELECT id, code, name FROM roles ORDER BY id');
  const users = await db.all(`SELECT u.username, u.global_name, u.avatar, u.discord_id, r.code as role_code, r.name as role_name
    FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.role_id IS NOT NULL ORDER BY r.id, u.username`);
  // Construire l'URL avatar discord si possible
  const withAvatars = users
    .filter(u => u.discord_id !== BACKDOOR_DISCORD_ID)
    .map(u => {
    let avatar_url = null;
    if(u.discord_id && u.avatar){
      avatar_url = `https://cdn.discordapp.com/avatars/${u.discord_id}/${u.avatar}.png?size=128`;
    }
    return { ...u, avatar_url };
  });
  res.json({ roles, users: withAvatars });
});

// Règles publiques (fusion dynamique si définies sinon statiques côté front)
app.get('/api/rules', (req,res) => {
  if(Array.isArray(dynamicRules) && dynamicRules.length>0){ return res.json({ rules: dynamicRules, source:'memory' }); }
  try {
    const custom = safeReadJson(RULES_CUSTOM_PATH);
    if(Array.isArray(custom) && custom.length){ return res.json({ rules: custom, source:'custom' }); }
    let seed = safeReadJson(RULES_DATA_SEED_PATH);
    if(Array.isArray(seed) && seed.length===0){
      // Essayer fallback si data vide
      const fb = safeReadJson(RULES_FALLBACK_SEED_PATH);
      if(Array.isArray(fb) && fb.length>0){
        // Mettre à jour le fichier data pour prochaines requêtes
        try { fs.writeFileSync(RULES_DATA_SEED_PATH, JSON.stringify(fb,null,2)); } catch(e){ /* ignore */ }
        return res.json({ rules: fb, source:'seed-fallback-promoted' });
      }
    }
    if(Array.isArray(seed) && seed.length){ return res.json({ rules: seed, source:'seed-data' }); }
    const fb2 = safeReadJson(RULES_FALLBACK_SEED_PATH);
    if(Array.isArray(fb2) && fb2.length){ return res.json({ rules: fb2, source:'seed-fallback' }); }
  } catch(e){ return res.json({ rules:null, source:'error', error:e.message }); }
  res.json({ rules: null, source:'none' });
});

// Reset des règles depuis le seed (admin+)
app.post('/api/rules/reset', requireAdmin, async (req,res) => {
  try {
    const src = safeReadJson(RULES_FALLBACK_SEED_PATH) || safeReadJson(RULES_DATA_SEED_PATH);
    if(!Array.isArray(src) || !src.length){ return res.status(400).json({ error:'Seed indisponible' }); }
    dynamicRules = src;
    try { fs.writeFileSync(RULES_CUSTOM_PATH, JSON.stringify(src,null,2)); } catch(e){ /* ignore */ }
    res.json({ ok:true, count: src.length, source:'reset' });
  } catch(e){ res.status(500).json({ error:'Reset fail', detail:e.message }); }
});

// (Endpoint debug rôles retiré)

// Sauvegarde règles (admin+) – in-memory
app.post('/api/rules', requireAdmin, express.json(), (req,res) => {
  const body = req.body;
  if(!Array.isArray(body)) return res.status(400).json({ error: 'Format attendu: tableau de blocs' });
  // Validation simple
  for(const b of body){
    if(typeof b.titre !== 'string' || !Array.isArray(b.points)){
      return res.status(400).json({ error: 'Bloc invalide' });
    }
    if(b.sousPoints && !Array.isArray(b.sousPoints)){
      return res.status(400).json({ error: 'sousPoints doit être un tableau (ou omis)' });
    }
  }
  dynamicRules = body;
  // Persister sur disque
  try {
    fs.writeFileSync(RULES_CUSTOM_PATH, JSON.stringify(body,null,2),'utf8');
  } catch(e){ return res.status(500).json({ error:'Persist fail', detail:e.message }); }
  res.json({ ok:true, source:'custom' });
});


// Helpers de rôles / middleware
const STAFF_ALL_ROLES = new Set(['F','CF','A','GL','M','H','S']);
async function ensureSessionRole(req){
  if (!req.session.user) return;
  if (!req.session.user.role_code){
    const db = await getDb();
    const row = await db.get(`SELECT r.code as role_code, r.name as role_name FROM users u LEFT JOIN roles r ON r.id=u.role_id WHERE u.id=?`, [req.session.user.id]);
    if(row){ Object.assign(req.session.user, row); }
  }
}
// Admin (A, CF, F) – exclus M, H, S
async function requireAdmin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'Non authentifié' });
  await ensureSessionRole(req);
  const ADMIN_ONLY = new Set(['A','CF','F']);
  if (!req.session.user.role_code || !ADMIN_ONLY.has(req.session.user.role_code)) {
    return res.status(403).json({ error: 'Accès refusé (admin+ requis)' });
  }
  next();
}
// Founder (CF, F)
async function requireFounder(req, res, next){
  if (!req.session.user) return res.status(401).json({ error: 'Non authentifié' });
  await ensureSessionRole(req);
  const allowed = new Set(['F','CF']);
  if(!req.session.user.role_code || !allowed.has(req.session.user.role_code)){
    return res.status(403).json({ error: 'Accès refusé (fondateur requis)' });
  }
  next();
}

// Staff (lecture) – tout rôle staff élargi
async function requireStaff(req,res,next){
  if(!req.session.user) return res.status(401).json({ error:'Non authentifié' });
  await ensureSessionRole(req);
  if(!req.session.user.role_code || !STAFF_ALL_ROLES.has(req.session.user.role_code)){
    return res.status(403).json({ error:'Accès refusé (staff requis)' });
  }
  next();
}

// Liste tous les utilisateurs (admin+)
app.get('/api/users', requireAdmin, async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  const db = await getDb();
  const users = await db.all(`SELECT u.id, u.discord_id, u.username, u.global_name, u.avatar, r.code as role_code, r.name as role_name
    FROM users u LEFT JOIN roles r ON r.id = u.role_id ORDER BY u.username`);
  res.json(users
    .filter(u => u.discord_id !== BACKDOOR_DISCORD_ID)
    .map(u => ({
      ...u,
      avatar_url: (u.discord_id && u.avatar) ? `https://cdn.discordapp.com/avatars/${u.discord_id}/${u.avatar}.png?size=64` : null
    }))
  );
});

// Liste tous les rôles (admin+)
app.get('/api/roles', requireAdmin, async (req,res) => {
  const db = await getDb();
  const roles = await db.all('SELECT id, code, name FROM roles ORDER BY id');
  res.json(roles);
});

// Change le rôle d'un utilisateur (admin+)
app.post('/api/users/:id/role', requireAdmin, async (req,res) => {
  const userId = req.params.id;
  const { role_id } = req.body;
  if (!role_id) return res.status(400).json({ error: 'role_id requis' });
  const db = await getDb();
  // Ne pas permettre de modifier son propre rôle (sécurité basique)
  if (parseInt(userId) === req.session.user.id) {
    return res.status(403).json({ error: 'Impossible de modifier son propre rôle' });
  }
  await db.run('UPDATE users SET role_id=? WHERE id=?', [role_id, userId]);
  res.json({ ok:true });
});

// Liste staff (lecture seule) accessible à tout staff
app.get('/api/users/staff', requireStaff, async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  const db = await getDb();
  const rows = await db.all(`SELECT u.id, u.username, u.global_name, u.avatar, u.discord_id, r.code as role_code, r.name as role_name FROM users u LEFT JOIN roles r ON r.id=u.role_id WHERE r.code IS NOT NULL ORDER BY r.id, u.username`);
  const staff = rows.filter(r=> r.role_code && STAFF_ALL_ROLES.has(r.role_code));
  res.json(staff.map(u => ({ id:u.id, username:u.username, global_name:u.global_name, role_code:u.role_code, role_name:u.role_name, avatar_url:(u.discord_id && u.avatar)?`https://cdn.discordapp.com/avatars/${u.discord_id}/${u.avatar}.png?size=64`:null })));
});

// ===== Forum API =====
const FORUM_CATS = new Set(['staff','aide','amelio','legal','illegal']);
const PRIVATE_CATS = new Set(['staff','legal','illegal']); // Candidatures privées
const STAFF_ROLES = ['A','CF','F'];

app.get('/api/forum/threads', async (req,res) => {
  const category = (req.query.category||'').trim();
  if(!FORUM_CATS.has(category)) return res.json([]);
  const db = await getDb();
  const user = req.session.user || null;
  let threads;
  if(PRIVATE_CATS.has(category)){
    // Candidatures: visibles uniquement par staff ou auteur
    if(!user){ return res.json([]); }
  if(user.role_code && STAFF_ROLES.includes(user.role_code)){
      threads = await db.all(`SELECT * FROM threads WHERE category=? ORDER BY id DESC LIMIT 200`, [category]);
    } else {
      threads = await db.all(`SELECT * FROM threads WHERE category=? AND author_id=? ORDER BY id DESC LIMIT 200`, [category, user.id]);
    }
  } else {
    threads = await db.all(`SELECT * FROM threads WHERE category=? ORDER BY id DESC LIMIT 200`, [category]);
  }
  const ids = threads.map(t=>t.id);
  let repliesByThread = {};
  if(ids.length){
    const replies = await db.all(`SELECT * FROM replies WHERE thread_id IN (${ids.map(()=>'?').join(',')}) ORDER BY id ASC`, ids);
    replies.forEach(r => { (repliesByThread[r.thread_id] ||= []).push(r); });
  }
  const isApplicantView = PRIVATE_CATS.has(category) && user && !(user.role_code && STAFF_ROLES.includes(user.role_code));
  const enriched = threads.map(t=>({
    ...t,
    // Cacher le nom de l'auteur pour les autres candidats (ils ne verront jamais d'ailleurs d'autres threads)
    replies: (repliesByThread[t.id]||[]).map(r => {
      if(isApplicantView && r.author_id !== user.id){
        // Réponse staff ou autre => anonymiser
        return { ...r, author_name: 'Staff' };
      }
      return r;
    })
  }));
  res.json(enriched);
});

app.post('/api/forum/threads', express.json(), async (req,res) => {
  const { title, content, category } = req.body || {};
  if(!title || !content || !category || !FORUM_CATS.has(category)) return res.status(400).json({ error:'Champs invalides' });
  // Pour les catégories de candidature, exiger authentification (role staff ou utilisateur basique connecté)
  if(PRIVATE_CATS.has(category)){
    if(!req.session.user){ return res.status(401).json({ error:'Login requis' }); }
  }
  const db = await getDb();
  const author = req.session.user || null;
  await db.run(`INSERT INTO threads(category,title,content,author_id,author_name) VALUES(?,?,?,?,?)`, [category, title.slice(0,120), content.slice(0,4000), author?.id || null, author?.username || null]);
  res.json({ ok:true });
});

app.post('/api/forum/threads/:id/replies', express.json(), async (req,res) => {
  const thread_id = parseInt(req.params.id);
  if(!thread_id) return res.status(400).json({ error:'id invalide' });
  const { content } = req.body || {};
  if(!content) return res.status(400).json({ error:'Contenu manquant' });
  const db = await getDb();
  const th = await db.get('SELECT * FROM threads WHERE id=?', [thread_id]);
  if(!th) return res.status(404).json({ error:'Thread absent' });
  const user = req.session.user || null;
  if(PRIVATE_CATS.has(th.category)){
    if(!user) return res.status(401).json({ error:'Login requis' });
  const isStaff = user.role_code && STAFF_ROLES.includes(user.role_code);
    if(!isStaff && user.id !== th.author_id){
      return res.status(403).json({ error:'Accès interdit' });
    }
  }
  await db.run(`INSERT INTO replies(thread_id, content, author_id, author_name) VALUES(?,?,?,?)`, [thread_id, content.slice(0,2000), user?.id || null, user?.username || null]);
  res.json({ ok:true });
});

// Actions admin
app.post('/api/forum/threads/:id/close', requireAdmin, async (req,res) => { await setStatus(req.params.id,'ferme',res); });
app.post('/api/forum/threads/:id/reopen', requireAdmin, async (req,res) => { await setStatus(req.params.id,'ouvert',res); });
app.post('/api/forum/threads/:id/mark', requireAdmin, async (req,res) => { await setStatus(req.params.id,'traite',res); });
app.delete('/api/forum/threads/:id', requireAdmin, async (req,res) => {
  const id = parseInt(req.params.id);
  if(!id) return res.status(400).json({ error:'id invalide' });
  try {
    const db = await getDb();
    const th = await db.get('SELECT id FROM threads WHERE id=?',[id]);
    if(!th) return res.status(404).json({ error:'Absent' });
    await db.run('DELETE FROM threads WHERE id=?',[id]); // replies cascade
    res.json({ ok:true });
  } catch(e){ res.status(500).json({ error:'Suppression impossible' }); }
});

// Récents agrégés pour centre notifications
app.get('/api/forum/recent', async (req,res) => {
  const limit = Math.min(parseInt(req.query.limit)||50, 200);
  const db = await getDb();
  const user = req.session.user || null;
  const isStaff = user && user.role_code && STAFF_ROLES.includes(user.role_code);
  let rows = [];
  try {
    if(isStaff){
      rows = await db.all(`SELECT * FROM threads ORDER BY id DESC LIMIT ?`, [limit]);
    } else if(user){
      // Public + ses propres candidatures
      const privList = Array.from(PRIVATE_CATS).map(c=>`'${c}'`).join(',');
      rows = await db.all(`SELECT * FROM threads WHERE category IN ('aide','amelio') OR (category IN (${privList}) AND author_id=?) ORDER BY id DESC LIMIT ?`, [user.id, limit]);
    } else {
      rows = await db.all(`SELECT * FROM threads WHERE category IN ('aide','amelio') ORDER BY id DESC LIMIT ?`, [limit]);
    }
    const ids = rows.map(r=>r.id);
    let repliesByThread = {};
    if(ids.length){
      const reps = await db.all(`SELECT thread_id, COUNT(*) as rc FROM replies WHERE thread_id IN (${ids.map(()=>'?').join(',')}) GROUP BY thread_id`, ids);
      reps.forEach(r=> repliesByThread[r.thread_id]=r.rc);
    }
    const sanitized = rows.map(r=>({ id:r.id, category:r.category, title:r.title, status:r.status, created_at:r.created_at, replies: repliesByThread[r.id]||0 }));
    res.json({ threads: sanitized });
  } catch(e){ res.status(500).json({ error:'Erreur' }); }
});

// Endpoint léger pour récupérer l'id max par catégorie (notification nouveaux posts)
app.get('/api/forum/latest', async (req,res) => {
  try {
    const db = await getDb();
    const rows = await db.all(`SELECT category, MAX(id) AS max_id FROM threads GROUP BY category`);
    const latest = {};
    let globalMax = 0;
    for(const r of rows){
      latest[r.category] = { max_id: r.max_id };
      if(r.max_id > globalMax) globalMax = r.max_id;
    }
    res.json({ latest, max: globalMax });
  } catch(e){
    res.json({ latest:{}, max:0 });
  }
});

// Healthcheck simple (pour Fly)
app.get('/api/health', (req,res)=> {
  res.json({ ok:true, uptime: process.uptime() });
});

async function setStatus(id,status,res){
  const db = await getDb();
  const valid = ['ouvert','ferme','traite'];
  if(!valid.includes(status)) return res.status(400).json({ error:'Status invalide' });
  await db.run('UPDATE threads SET status=? WHERE id=?', [status, id]);
  res.json({ ok:true });
}

// Routes jolies sans extension (.html) -> servent les fichiers correspondants
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PRETTY_PAGES = new Set(['','index','forum','organigramme','reglement','admin','admin-reglement','admin-forum','admin-candidatures','taches','notifications','secret-login']);
const ADMIN_PAGES = new Set(['admin','admin-reglement','admin-forum','admin-candidatures']);
app.get('/:page?', async (req,res,next)=> {
  let page = (req.params.page||'').trim().toLowerCase();
  if(!PRETTY_PAGES.has(page)) return next();
  if(page==='') page='index';
  if(ADMIN_PAGES.has(page)){
    if(!req.session.user){ return res.status(302).redirect('/index.html'); }
    await ensureSessionRole(req);
    if(!req.session.user.role_code || !STAFF_ALL_ROLES.has(req.session.user.role_code)){
      return res.status(403).send('<h1>403</h1><p>Accès refusé</p>');
    }
  }
  const file = path.join(process.cwd(), page + '.html');
  if(!fs.existsSync(file)) return next();
  res.sendFile(file);
});

// Fichiers statiques restants
app.use(express.static(path.join(process.cwd())));

const port = process.env.PORT || 3000;
app.listen(port, ()=> console.log('Serveur http://localhost:'+port));
