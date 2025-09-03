// Centre notifications
(function(){
  const list = document.getElementById('notif-list');
  const sel = document.getElementById('nf-cat');
  const KEY_LU = 'notif_read_ids';
  function getRead(){ try { return JSON.parse(localStorage.getItem(KEY_LU)||'[]'); } catch(e){ return []; } }
  function setRead(arr){ localStorage.setItem(KEY_LU, JSON.stringify(arr.slice(0,500))); }
  function markRead(id){ const r=getRead(); if(!r.includes(id)){ r.push(id); setRead(r); renderLast(); } }
  let lastData = [];
  function renderLast(){
    const read = new Set(getRead());
    let data = lastData;
    const f = sel.value.trim();
    if(f) data = data.filter(t=>t.category===f);
    list.innerHTML = data.map(t=>renderItem(t, read.has(t.id))).join('') || '<p>Aucun sujet.</p>';
  }
  function catLabel(c){ return { aide:"Centre d'aide", amelio:'Améliorations', staff:'Cand. Staff', legal:'Cand. Légal', illegal:'Cand. Illégal' }[c]||c; }
  function renderItem(t,isRead){
    return `<article class="thread${isRead?' read':''}" data-id="${t.id}">
      <header class="thread-head"><h3>${escapeHTML(t.title)}</h3><span class="thread-status status-${t.status}">${t.status}</span></header>
      <div class="thread-meta">${catLabel(t.category)} • ${new Date(t.created_at).toLocaleString('fr-FR')} • ${t.replies} réponses</div>
      <div style="display:flex;gap:10px;margin-top:10px;align-items:center;font-size:.6rem;">
        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" data-act="lu" ${isRead?'checked':''}/> Lu</label>
        <a href="forum.html" style="font-size:.6rem;">Ouvrir forum</a>
      </div>
    </article>`;
  }
  function escapeHTML(s){ return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m]||m)); }
  async function load(){
    list.innerHTML = '<p style="opacity:.6;font-size:.7rem;">Chargement...</p>';
    try { const r = await fetch('/api/forum/recent'); if(!r.ok) throw 0; const data = await r.json(); lastData = data.threads||[]; renderLast(); } catch(e){ list.innerHTML = '<p style=color:#ff8080;font-size:.75rem;>Erreur chargement</p>'; }
  }
  list.addEventListener('change', e=>{
    if(e.target.dataset.act==='lu'){
      const id = parseInt(e.target.closest('article')?.dataset.id);
      if(id) markRead(id);
    }
  });
  sel.addEventListener('change', renderLast);
  load();
  setInterval(load, 15000);
})();
