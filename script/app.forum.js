// Forum front logic
(function(){
  const tabs = document.querySelectorAll('.forum-tab');
  const form = document.getElementById('new-thread-form');
  const catInput = document.getElementById('thread-category');
  const container = document.getElementById('threads-container');
  let currentCat = 'staff';
  let me = null;

  async function fetchMe(){
    try { const r = await fetch('/api/me'); me = (await r.json()).user; } catch(e){}
    // Adapter l'affichage des onglets privés si pas connecté
    const privateCats = ['staff','legal','illegal'];
    if(!me){
      document.querySelectorAll('.forum-tab').forEach(tab=>{
        if(privateCats.includes(tab.dataset.cat)) tab.setAttribute('disabled','disabled');
      });
      if(privateCats.includes(currentCat)){ currentCat='aide'; catInput.value='aide'; document.querySelector('.forum-tab[data-cat="aide"]').classList.add('active'); }
    }
  }
  async function loadThreads(){
    container.innerHTML = '<p style="opacity:.6;font-size:.7rem;">Chargement...</p>';
    try {
      const r = await fetch(`/api/forum/threads?category=${encodeURIComponent(currentCat)}`);
      const data = await r.json();
      container.innerHTML = data.map(renderThread).join('') || '<p>Aucun sujet.</p>';
      highlightFromHash();
      // Marquer le max id global comme vu (notif) si on est sur cette page
      try {
        const latest = await fetch('/api/forum/latest').then(r=>r.json());
        if(latest.max){ localStorage.setItem('forum_last_seen_id', latest.max); }
      } catch(e){ /* ignore */ }
    } catch(e){ container.innerHTML = '<p style=color:#ff8080;font-size:.75rem;>Erreur de chargement</p>'; }
  }
  function highlightFromHash(){
    const h = location.hash;
    if(!h.startsWith('#t-')) return;
    const id = h.slice(3);
    const el = container.querySelector(`.thread[data-id="${id}"]`);
    if(el){
      el.classList.add('thread-flash');
      el.scrollIntoView({behavior:'smooth', block:'start'});
      setTimeout(()=>el.classList.remove('thread-flash'),2600);
    }
  }
  window.addEventListener('hashchange', highlightFromHash);
  function renderThread(t){
    const statusBadge = `<span class="thread-status status-${t.status}">${t.status}</span>`;
    const controls = me && me.role_code && ['A','CF','F'].includes(me.role_code) ? `<div class=thread-admin>
      <button data-act=close data-id="${t.id}" ${t.status==='ferme'?'disabled':''}>Fermer</button>
      <button data-act=reopen data-id="${t.id}" ${t.status!=='ferme'?'disabled':''}>Réouvrir</button>
      <button data-act=mark data-id="${t.id}" ${t.status==='traite'?'disabled':''}>Marquer traité</button>
      ${me.role_code==='A'?`<button data-act=delete data-id="${t.id}" style="background:rgba(255,77,97,.25);border:1px solid rgba(255,77,97,.6);">Supprimer</button>`:''}
    </div>`:'';
    return `<article class="thread" data-id="${t.id}">
      <header class="thread-head"><h3>${escape(t.title)}</h3>${statusBadge}</header>
      <div class="thread-meta">par ${escape(t.author_name||'Anonyme')} • ${new Date(t.created_at).toLocaleString('fr-FR')}</div>
      <div class="thread-content">${escape(t.content)}</div>
      ${controls}
      <details class="thread-replies"><summary>Réponses (${t.replies.length})</summary>
        <div class=replies>${t.replies.map(r=>replyHTML(r)).join('')}</div>
        <form class="reply-form" data-id="${t.id}">
          <textarea name=content rows=2 required maxlength=2000 placeholder="Répondre..."></textarea>
          <button type=submit>Envoyer</button>
        </form>
      </details>
    </article>`;
  }
  function replyHTML(r){
    return `<div class=reply><div class=reply-meta>${escape(r.author_name||'Anonyme')} – ${new Date(r.created_at).toLocaleString('fr-FR')}</div><div class=reply-body>${escape(r.content)}</div></div>`;
  }
  function escape(str){ return String(str).replace(/[&<>"']/g,s=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[s]||s)); }

  tabs.forEach(btn=>btn.addEventListener('click',()=>{
    tabs.forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    currentCat = btn.dataset.cat;
    catInput.value = currentCat;
    toggleFormFields();
    loadThreads();
  }));

  function toggleFormFields(){
    const staffExtra = document.getElementById('staff-extra-fields');
    const generic = document.getElementById('generic-thread-fields');
    const titleInput = document.getElementById('thread-title');
    const contentTextarea = document.getElementById('thread-content');
    if(!staffExtra || !generic) return;
    if(currentCat === 'staff'){
      staffExtra.style.display = 'grid';
      generic.style.display = 'none';
      // Retirer required des champs génériques
      titleInput && titleInput.removeAttribute('required');
      contentTextarea && contentTextarea.removeAttribute('required');
      // Ajouter required aux champs staff déjà marqués dans le HTML (pas besoin ici)
    } else {
      staffExtra.style.display = 'none';
      generic.style.display = 'grid';
      titleInput && titleInput.setAttribute('required','required');
      contentTextarea && contentTextarea.setAttribute('required','required');
    }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = Object.fromEntries(fd.entries());
    const privateCats = ['staff','legal','illegal'];
    if(privateCats.includes(payload.category) && !me){
      alert('Login requis pour déposer une candidature.');
      return;
    }
    // Si candidature staff: construire un contenu structuré à partir des champs spécifiques
    if(payload.category === 'staff'){
      // Titre auto si vide: "Candidature Staff - <discord>"
      if(!payload.title){
        const base = payload.discord_tag ? `Candidature Staff - ${payload.discord_tag}` : 'Candidature Staff';
        payload.title = base.slice(0,118);
      }
      const parts = [];
      if(payload.discord_tag) parts.push(`Discord / ID: ${payload.discord_tag}`);
      if(payload.unique_id) parts.push(`ID UNIQUE: ${payload.unique_id}`);
      if(payload.pres_hrp) parts.push(`Présentation HRP:\n${payload.pres_hrp}`);
      if(payload.exp_staff) parts.push(`Expérience Staff:\n${payload.exp_staff}`);
      if(payload.motivations) parts.push(`Motivations:\n${payload.motivations}`);
      if(payload.rp_since) parts.push(`RP depuis: ${payload.rp_since}`);
      if(payload.rp_experience) parts.push(`Expérience RP FiveM:\n${payload.rp_experience}`);
      if(payload.since_server) parts.push(`Sur Liège City depuis: ${payload.since_server}`);
      if(payload.current_rp) parts.push(`RP Actuel:\n${payload.current_rp}`);
      const assembled = parts.join('\n\n');
      payload.content = assembled;
    }
    try {
      const r = await fetch('/api/forum/threads', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
      if(!r.ok) throw 0; form.reset(); loadThreads();
    } catch(e){ alert('Erreur publication'); }
  });

  container.addEventListener('submit', async e => {
    if(e.target.classList.contains('reply-form')){
      e.preventDefault();
      const id = e.target.dataset.id;
      const fd = new FormData(e.target);
      const content = fd.get('content');
      try { const r = await fetch(`/api/forum/threads/${id}/replies`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ content }) }); if(!r.ok) throw 0; e.target.reset(); loadThreads(); } catch(err){ alert('Erreur réponse'); }
    }
  });

  container.addEventListener('click', async e => {
    const act = e.target.dataset.act;
    if(!act) return;
    const id = e.target.dataset.id;
    let method = 'POST';
    let url = '';
    if(act==='close') url = `/api/forum/threads/${id}/close`;
    if(act==='reopen') url = `/api/forum/threads/${id}/reopen`;
    if(act==='mark') url = `/api/forum/threads/${id}/mark`;
    if(act==='delete'){
      if(!confirm('Supprimer ce sujet ?')) return;
      try { const r = await fetch(`/api/forum/threads/${id}`,{method:'DELETE'}); if(!r.ok) throw 0; loadThreads(); } catch(err){ alert('Suppression échouée'); }
      return;
    }
    if(!url) return;
    try { const r = await fetch(url,{method}); if(!r.ok) throw 0; loadThreads(); } catch(err){ alert('Action échouée'); }
  });

  (async ()=>{ await fetchMe(); loadThreads(); })();
  // Initial toggle on load
  toggleFormFields();
})();
