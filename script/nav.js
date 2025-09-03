// Script d'injection de la barre de navigation principale.
// Placez <div id="main-nav-root"></div> dans le body (ou un header vide) de chaque page.
// Ce script se charge d'insérer les liens, de marquer le lien actif et d'ajouter le lien Administration si l'utilisateur est admin.

import { MAIN_NAV_ITEMS } from './nav.config.js';

const ADMIN_PAGES = ['admin.html','admin-reglement.html','taches.html'];

// Construit une navigation identique à l'ancienne (bouton burger + ul#nav-links)
function buildNavContainer() {
  const nav = document.createElement('nav');
  nav.className = 'main-nav';
  nav.setAttribute('aria-label', 'Navigation principale');
  const btn = document.createElement('button');
  btn.className = 'nav-toggle';
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'nav-links');
  btn.textContent = '☰';
  const ul = document.createElement('ul');
  ul.id = 'nav-links';
  for (const item of MAIN_NAV_ITEMS) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = item.href;
    a.textContent = item.label;
    li.appendChild(a);
    ul.appendChild(li);
  }
  // Slot pour lien admin afin d'éviter flash de mise en page
  const adminSlot = document.createElement('li');
  adminSlot.id = 'admin-link-slot';
  ul.appendChild(adminSlot);
  nav.appendChild(btn);
  nav.appendChild(ul);
  return nav;
}

function markActive(navRoot) {
  const path = location.pathname.split('/').pop() || 'index.html';
  navRoot.querySelectorAll('#nav-links a').forEach(a => {
    const href = a.getAttribute('href');
    if (href === path) {
      a.classList.add('active');
    }
  });
}

// Notification nouveaux posts forum
function setupForumBadge(){
  const forumLink = document.querySelector('#nav-links a[href="forum.html"]');
  if(!forumLink) return;
  forumLink.classList.add('forum-link-wrapper');
  const badge = document.createElement('span');
  badge.className = 'forum-badge';
  badge.textContent = '0';
  badge.style.display='none';
  forumLink.appendChild(badge);
  const KEY = 'forum_last_seen_id';
  function updateBadge(maxId){
    const last = parseInt(localStorage.getItem(KEY)||'0');
    if(maxId>last){
      const diff = maxId-last;
      badge.textContent = diff>99?'99+':String(diff);
      badge.style.display = 'inline-flex';
    } else {
      badge.style.display='none';
    }
  }
  async function poll(){
    try {
      const r = await fetch('/api/forum/latest');
      if(!r.ok) throw 0;
      const data = await r.json();
      updateBadge(data.max||0);
    } catch(e){ /* ignore */ }
    setTimeout(poll, 15000); // 15s
  }
  poll();
  // Marquer comme lu quand on clique sur le lien
  forumLink.addEventListener('click',()=>{
    const currentMax = badge.style.display==='none'?null:badge.textContent;
    fetch('/api/forum/latest').then(r=>r.json()).then(data=>{
      if(data.max){ localStorage.setItem(KEY, data.max); }
    });
    badge.style.display='none';
  });
  // Si on est déjà sur la page forum, marquer tout de suite
  const path = location.pathname.split('/').pop();
  if(path==='forum.html'){
    fetch('/api/forum/latest').then(r=>r.json()).then(data=>{ if(data.max){ localStorage.setItem(KEY, data.max); badge.style.display='none'; } });
  }
}

// Menu déroulant notifications mini
function setupNotifDropdown(){
  // Si déjà montée, ignorer
  if(document.querySelector('.notif-bell')) return;
  let tries = 0;
  function attempt(){
    const authZone = document.getElementById('auth-zone');
    const headerWrap = document.querySelector('.site-header .wrapper');
    if(!headerWrap){ return; }
    if(!authZone){
      if(tries++ < 20) setTimeout(attempt,300);
      return;
    }
    // Créer le conteneur juste après la zone auth (hors nav principale)
    const container = document.createElement('div');
    container.className = 'notif-standalone';
    container.style.position='relative';
    authZone.insertAdjacentElement('afterend', container);
    const btn = document.createElement('button'); btn.type='button'; btn.className='notif-bell'; btn.setAttribute('aria-expanded','false'); btn.innerHTML='🔔';
    const badge = document.createElement('span'); badge.className='forum-badge'; badge.style.display='none'; btn.appendChild(badge);
    const panel = document.createElement('div'); panel.className='notif-panel'; panel.innerHTML='<p style="font-size:.65rem;opacity:.6;margin:6px 0 4px;">Chargement...</p>';
    container.appendChild(btn); container.appendChild(panel);
    const KEY_SEEN='notif_last_seen';
  const KEY_DELETED='notif_deleted_ids';
    function setSeen(v){ localStorage.setItem(KEY_SEEN, String(v)); }
    function getSeen(){ return parseInt(localStorage.getItem(KEY_SEEN)||'0'); }
  function getDeleted(){ try { return JSON.parse(localStorage.getItem(KEY_DELETED)||'[]'); } catch(e){ return []; } }
  function setDeleted(arr){ localStorage.setItem(KEY_DELETED, JSON.stringify(arr)); }
    let latestThreads=[];
    function renderList(){
  const seen = getSeen();
  const deleted = getDeleted();
  const list = latestThreads.filter(t=>!deleted.includes(t.id));
  if(!list.length){ panel.innerHTML='<p style="font-size:.6rem;opacity:.45;margin:6px 0 4px;">Aucune notification</p>' + (latestThreads.length?'<button type=button class="notif-clear" style="margin-top:8px;">Réinitialiser</button>':''); return; }
      function targetHref(t){
        const cat = t.category;
        if(['staff','legal','illegal'].includes(cat)){
          return `admin-candidatures.html?cat=${encodeURIComponent(cat)}#t-${t.id}`;
        }
        return `forum.html?cat=${encodeURIComponent(cat)}#t-${t.id}`;
      }
      panel.innerHTML = '<ul class="notif-list">'+ list.slice(0,30).map(t=>`<li class="${t.id>seen?'unread':''}" data-id="${t.id}"><a data-id="${t.id}" href="${targetHref(t)}"><span class="c">${catShort(t.category)}</span><span class="st st-${t.status||'ouvert'}">${t.status||''}</span> ${escapeHTML(t.title)}</a><button class="notif-del" data-del="${t.id}" aria-label="Supprimer"></button></li>`).join('') + '</ul>' + '<div style="display:flex;gap:6px;margin-top:8px;">'+
  '<button type=button class="notif-mark">Marquer tout lu</button>'+
  '<button type=button class="notif-delete-all" style="background:rgba(255,77,97,.18);border:1px solid rgba(255,77,97,.5);">Tout supprimer</button>'+
  '</div>';
    }
    function catShort(c){ return {aide:'Aide', amelio:'Amélior.', staff:'Staff', legal:'Légal', illegal:'Illégal'}[c]||c; }
    function escapeHTML(s){ return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m]||m)); }
    async function load(){
      try { const r = await fetch('/api/forum/recent?limit=40'); if(!r.ok) throw 0; const d = await r.json(); const prevMax=getSeen(); const list = d.threads||[]; const max = list.reduce((m,t)=>t.id>m?t.id:m,0); latestThreads=list; renderList(); if(max>prevMax){ const diff=max-prevMax; badge.textContent = diff>99?'99+':String(diff); badge.style.display='inline-flex'; } else { badge.style.display='none'; } } catch(e){ panel.innerHTML='<p style="font-size:.6rem;color:#ff8080;margin:6px 0;">Erreur notifications</p>'; }
      setTimeout(load,15000);
    }
    load();
    btn.addEventListener('click',()=>{
      const open = panel.classList.toggle('open'); btn.setAttribute('aria-expanded', open?'true':'false'); if(open){ renderList(); }
    });
    panel.addEventListener('click', e=>{
      const target = e.target;
      if(target.classList && target.classList.contains('notif-mark')){ const max = latestThreads.reduce((m,t)=>t.id>m?t.id:m,0); if(max){ setSeen(max); badge.style.display='none'; renderList(); } return; }
      if(target.classList && target.classList.contains('notif-del')){ const id = parseInt(target.dataset.del); if(!isNaN(id)){ const deleted = getDeleted(); if(!deleted.includes(id)){ deleted.push(id); setDeleted(deleted); } renderList(); }
        return; }
      if(target.classList && target.classList.contains('notif-delete-all')){ setDeleted(latestThreads.map(t=>t.id)); renderList(); badge.style.display='none'; return; }
      if(target.classList && target.classList.contains('notif-clear')){ setDeleted([]); renderList(); return; }
    });
    document.addEventListener('click', e=>{ if(!container.contains(e.target)){ panel.classList.remove('open'); btn.setAttribute('aria-expanded','false'); } });
  }
  attempt();
}

export function injectMainNav() {
  const mount = document.getElementById('main-nav-root');
  if (!mount) return;
  mount.innerHTML = '';
  mount.appendChild(buildNavContainer());
  markActive(mount);
  injectAdminLink();
  setupForumBadge();
  // L'injection auth (site.js) est asynchrone, donc on attend un micro délai pour placer la cloche après #auth-zone
  setTimeout(()=>setupNotifDropdown(),150);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectMainNav);
} else {
  injectMainNav();
}

async function injectAdminLink(){
  // Si déjà présent ne rien faire
  const navList = document.getElementById('nav-links');
  if(!navList) return;
  if(navList.querySelector('a[data-admin-link]')) return;
  try {
    // Réutilise éventuel cache global
    let me = window.__ME__;
    if(!me){
      const r = await fetch('/api/me');
      if(!r.ok) return;
      me = await r.json();
      window.__ME__ = me;
    }
    const user = me.user;
  if(user && ['F','CF','A','GL','M','H','S'].includes(user.role_code)){
      const slot = document.getElementById('admin-link-slot') || navList.appendChild(document.createElement('li'));
      const a = document.createElement('a');
      a.href = 'admin.html';
      a.textContent = 'Administration';
      a.dataset.adminLink = 'true';
      a.setAttribute('data-admin-link','');
      slot.innerHTML = '';
      slot.appendChild(a);
      const current = location.pathname.split('/').pop();
      if(ADMIN_PAGES.includes(current)){
        a.classList.add('active');
      }
    }
  } catch(e){ /* ignore */ }
}
