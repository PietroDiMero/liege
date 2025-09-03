// Admin gestion candidatures privées
(async function(){
  async function me(){ try { const r = await fetch('/api/me'); return (await r.json()).user; } catch(e){ return null; } }
  const user = await me();
  if(!user || !['F','CF','A','M','H','S'].includes(user.role_code)){
    const c = document.querySelector('.admin-content');
    if(c) c.innerHTML = '<p style="color:#ff8080;font-size:.8rem;">Accès refusé</p>';
    return;
  }
  const listEl = document.getElementById('cand-list');
  // Badge new candidatures (stocke max vu pour catégories privées)
  const KEY_PRIV='cand_last_seen';
  function getSeen(){ return JSON.parse(localStorage.getItem(KEY_PRIV)||'{}'); }
  function setSeen(o){ localStorage.setItem(KEY_PRIV, JSON.stringify(o)); }
  async function pollNew(){
    try { const r = await fetch('/api/forum/latest'); if(!r.ok) throw 0; const d = await r.json(); const seen = getSeen(); let updated=false; ['staff','legal','illegal'].forEach(cat=>{ const info = d.latest?.[cat]; if(info){ const max=info.max_id||0; if(!seen[cat]) seen[cat]=max; if(max>seen[cat]){ updated=true; } }}); if(updated){ document.title='(Nouveau) Candidatures'; } setTimeout(pollNew,15000); } catch(e){ setTimeout(pollNew,20000); }
  }
  pollNew();
  let currentCat = 'staff';
  const tabs = document.querySelectorAll('.cand-tab');
  tabs.forEach(t=>t.addEventListener('click',()=>{ tabs.forEach(b=>b.classList.remove('active')); t.classList.add('active'); currentCat=t.dataset.cat; load(); }));

  async function load(){
    listEl.innerHTML = '<p style="opacity:.6;font-size:.7rem;">Chargement...</p>';
    try {
      const r = await fetch('/api/forum/threads?category='+encodeURIComponent(currentCat));
      if(!r.ok) throw 0; const data = await r.json();
      listEl.innerHTML = data.map(renderItem).join('') || '<p>Aucune candidature.</p>';
      highlightFromHash();
  // marque vu la catégorie en mettant son max courant
  try { const latest = await fetch('/api/forum/latest').then(r=>r.json()); const info = latest.latest?.[currentCat]; if(info){ const seen = getSeen(); seen[currentCat]=info.max_id; setSeen(seen); document.title='Candidatures'; } } catch(e){}
    } catch(e){ listEl.innerHTML = '<p style=color:#ff8080;font-size:.75rem;>Erreur chargement</p>'; }
  }
  function highlightFromHash(){
    const h = location.hash;
    if(!h.startsWith('#t-')) return;
    const id = h.slice(3);
    const el = listEl.querySelector(`.thread[data-id="${id}"]`);
    if(el){
      el.classList.add('thread-flash');
      el.scrollIntoView({behavior:'smooth', block:'start'});
      setTimeout(()=>el.classList.remove('thread-flash'),2600);
    }
  }
  window.addEventListener('hashchange', highlightFromHash);
  function esc(s){ return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m]||m)); }
  function renderItem(t){
  const canDelete = user && user.role_code==='A';
  return `<article class="thread" data-id="${t.id}">
      <header class="thread-head"><h3>${esc(t.title)}</h3><span class="thread-status status-${t.status}">${t.status}</span></header>
      <div class="thread-meta">${new Date(t.created_at).toLocaleString('fr-FR')} • Auteur: ${esc(t.author_name||'Anonyme')}</div>
      <div class="thread-content">${esc(t.content)}</div>
      <details class="thread-replies"><summary>Réponses (${t.replies.length})</summary>
        <div class=replies>${t.replies.map(r=>replyHTML(r)).join('')}</div>
        <form class="reply-form" data-id="${t.id}">
          <textarea name=content rows=2 required maxlength=2000 placeholder="Réponse staff (sera affichée 'Staff' côté candidat)"></textarea>
          <button type=submit>Envoyer</button>
        </form>
      </details>
      <div class="thread-admin">
        <button data-act=close data-id="${t.id}" ${t.status==='ferme'?'disabled':''}>Fermer</button>
        <button data-act=reopen data-id="${t.id}" ${t.status!=='ferme'?'disabled':''}>Réouvrir</button>
        <button data-act=mark data-id="${t.id}" ${t.status==='traite'?'disabled':''}>Traité</button>
    ${canDelete?`<button data-act=delete data-id="${t.id}" style="background:rgba(255,77,97,.25);border-color:rgba(255,77,97,.6);">Supprimer</button>`:''}
      </div>
    </article>`;
  }
  function replyHTML(r){ return `<div class=reply><div class=reply-meta>${esc(r.author_name||'Staff')} – ${new Date(r.created_at).toLocaleString('fr-FR')}</div><div class=reply-body>${esc(r.content)}</div></div>`; }

  listEl.addEventListener('submit', async e => {
    if(e.target.classList.contains('reply-form')){
      e.preventDefault();
      const id = e.target.dataset.id; const fd = new FormData(e.target); const content = fd.get('content');
      try { const r = await fetch(`/api/forum/threads/${id}/replies`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ content }) }); if(!r.ok) throw 0; e.target.reset(); load(); } catch(err){ alert('Erreur réponse'); }
    }
  });

  listEl.addEventListener('click', async e => {
    const act = e.target.dataset.act; if(!act) return; const id = e.target.dataset.id; let url='';
    if(act==='close') url=`/api/forum/threads/${id}/close`;
    if(act==='reopen') url=`/api/forum/threads/${id}/reopen`;
    if(act==='mark') url=`/api/forum/threads/${id}/mark`;
    if(act==='delete'){
      if(!confirm('Supprimer cette candidature ?')) return;
      try { const r = await fetch(`/api/forum/threads/${id}`, { method:'DELETE' }); if(!r.ok) throw 0; load(); } catch(err){ alert('Suppression échouée'); }
      return;
    }
    if(!url) return;
    try { const r = await fetch(url,{method:'POST'}); if(!r.ok) throw 0; load(); } catch(err){ alert('Action échouée'); }
  });

  load();
})();
