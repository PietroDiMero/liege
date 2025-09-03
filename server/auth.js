import express from 'express';
import axios from 'axios';
import { getDb } from './db.js';

const router = express.Router();

function computeRedirectUri(host){
  // Si une URI explicite non-localhost est fournie, l'utiliser telle quelle
  const envUri = process.env.DISCORD_REDIRECT_URI;
  if(envUri && !/localhost|127\.0\.0\.1/.test(envUri)) return envUri;
  if(!host) return envUri || 'http://localhost:3000/auth/discord/callback';
  const proto = /localhost|127\.0\.0\.1/.test(host) ? 'http' : 'https';
  return `${proto}://${host}/auth/discord/callback`;
}

function buildAuthUrl(req){
  const redirectUri = computeRedirectUri(req.headers.host);
  const params = new URLSearchParams({
    client_id: process.env.DISCORD_CLIENT_ID,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: 'identify'
  });
  return { url: 'https://discord.com/oauth2/authorize?' + params.toString(), redirectUri };
}

router.get('/discord/login', (req,res) => {
  const { url } = buildAuthUrl(req);
  res.redirect(url);
});

router.get('/discord/callback', async (req,res) => {
  const code = req.query.code;
  if(!code) return res.status(400).send('Code manquant');
  try {
    // Recalculer la redirect URI exactement identique à celle utilisée lors du login
    const { redirectUri } = buildAuthUrl(req);
    const tokenResp = await axios.post('https://discord.com/api/oauth2/token', new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID,
      client_secret: process.env.DISCORD_CLIENT_SECRET,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri
    }), { headers: { 'Content-Type':'application/x-www-form-urlencoded' }});

    const accessToken = tokenResp.data.access_token;
    const userResp = await axios.get('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${accessToken}` }});
    const du = userResp.data; // { id, username, global_name, avatar }
    const db = await getDb();
    await db.run(`INSERT OR IGNORE INTO users(discord_id, username, global_name, avatar) VALUES(?,?,?,?)`, [du.id, du.username, du.global_name, du.avatar]);
    // Si c'est un nouvel utilisateur (pas de role_id), lui attribuer automatiquement le rôle de base 'U'
    const baseRole = await db.get('SELECT id FROM roles WHERE code=?', ['U']);
    if(baseRole){
      await db.run(`UPDATE users SET role_id=COALESCE(role_id, ?) WHERE discord_id=?`, [baseRole.id, du.id]);
    }
    const userRow = await db.get(`SELECT u.*, r.code as role_code, r.name as role_name FROM users u LEFT JOIN roles r ON r.id=u.role_id WHERE u.discord_id=?`, [du.id]);
    req.session.user = { id: userRow.id, discord_id: du.id, username: du.username, global_name: du.global_name, avatar: du.avatar, role_code: userRow.role_code, role_name: userRow.role_name };
    res.redirect('/');
  } catch(err){
    console.error(err.response?.data || err.message);
    res.status(500).send('Erreur auth Discord');
  }
});

router.post('/logout', (req,res) => {
  req.session.destroy(()=>{ res.json({ ok:true }); });
});

// Debug route (NE PAS laisser en production si inutile)
router.get('/discord/debug', (req,res) => {
  const { url, redirectUri } = buildAuthUrl(req);
  res.json({
    envRedirect: process.env.DISCORD_REDIRECT_URI,
    effectiveRedirect: redirectUri,
    generatedAuthorizeUrl: url
  });
});

export default router;
