// Admin forum overview
(async function(){
  async function me(){ try { const r = await fetch('/api/me'); return (await r.json()).user; } catch(e){ return null; } }
  const user = await me();
  if(!user || !['F','CF','A','M','H','S'].includes(user.role_code)){
    document.querySelector('.admin-content').innerHTML = '<p style="color:#ff8080;font-size:.8rem;">Accès refusé</p>';
    return;
  }
  const container = document.getElementById('admin-threads');
  const KEY_HELP='forum_admin_last_seen';
  function getSeen(){ try { return JSON.parse(localStorage.getItem(KEY_HELP)||'{}'); } catch(e){ return {}; } }
  function setSeen(o){ localStorage.setItem(KEY_HELP, JSON.stringify(o)); }
  async function poll(){
    try { const r = await fetch('/api/forum/latest'); if(!r.ok) throw 0; const d = await r.json(); const seen = getSeen(); let changed=false; ['aide','amelio'].forEach(cat=>{ const info=d.latest?.[cat]; if(info){ const max=info.max_id||0; if(!seen[cat]) seen[cat]=max; if(max>seen[cat]) changed=true; }}); if(changed){ document.title='(Nouveau) Forum Admin'; } setTimeout(poll,15000); } catch(e){ setTimeout(poll,20000); }
  }
  poll();
  // Limité à centre d'aide et améliorations seulement dans cette vue
  const cats = ['aide','amelio'];
  async function load(){
    container.innerHTML = '<p style="opacity:.6;font-size:.7rem;">Chargement...</p>';
    const all = [];
    for(const c of cats){
      try { const r = await fetch('/api/forum/threads?category='+c); const arr = await r.json(); arr.forEach(t=>all.push({...t, category:c})); } catch(e){}
    }
    all.sort((a,b)=> b.id - a.id);
    container.innerHTML = all.map(render).join('') || '<p>Aucun sujet.</p>';
  // marque vus
  try { const latest = await fetch('/api/forum/latest').then(r=>r.json()); const seen = getSeen(); ['aide','amelio'].forEach(cat=>{ const info=latest.latest?.[cat]; if(info) seen[cat]=info.max_id; }); setSeen(seen); document.title='Gestion du Forum'; } catch(e){}
  }
  function render(t){
  const canDelete = user && user.role_code==='A'; // seules suppressions réservées admin
  return `<article class="thread" data-id="${t.id}" data-cat="${t.category}">
      <header class="thread-head"><h3>${esc(t.title)}</h3><span class="thread-status status-${t.status}">${t.status}</span></header>
      <div class="thread-meta">${esc(t.category)} • ${esc(t.author_name||'Anonyme')} • ${new Date(t.created_at).toLocaleString('fr-FR')} • ${t.replies.length} réponses</div>
      <div class="thread-content">${esc(t.content.slice(0,300))}${t.content.length>300?'…':''}</div>
      <div class="thread-admin">
        <button data-act=close data-id="${t.id}" ${t.status==='ferme'?'disabled':''}>Fermer</button>
        <button data-act=reopen data-id="${t.id}" ${t.status!=='ferme'?'disabled':''}>Réouvrir</button>
        <button data-act=mark data-id="${t.id}" ${t.status==='traite'?'disabled':''}>Traité</button>
    ${canDelete?`<button data-act=delete data-id="${t.id}" style="background:rgba(255,77,97,.25);border-color:rgba(255,77,97,.6);">Supprimer</button>`:''}
      </div>
    </article>`;
  }
  function esc(s){ return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[m]||m)); }
  container.addEventListener('click', async e => {
    const act = e.target.dataset.act; if(!act) return;
    const id = e.target.dataset.id; let url='';
    if(act==='close') url=`/api/forum/threads/${id}/close`;
    if(act==='reopen') url=`/api/forum/threads/${id}/reopen`;
    if(act==='mark') url=`/api/forum/threads/${id}/mark`;
    if(act==='delete'){
      if(!confirm('Supprimer ce sujet ?')) return;
      try { const r = await fetch(`/api/forum/threads/${id}`, { method:'DELETE' }); if(!r.ok) throw 0; load(); } catch(err){ alert('Suppression échouée'); }
      return;
    }
    if(!url) return; e.target.disabled=true;
    try { const r = await fetch(url,{method:'POST'}); if(!r.ok) throw 0; load(); } catch(err){ alert('Erreur action'); }
  });
  load();
})();
