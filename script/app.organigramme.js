// Script spécifique page Organigramme
(function(){
  const legendEl = document.getElementById('legend');
  const container = document.getElementById('roles-container');
  // Broadcast channel pour rafraîchir quand le staff change (après action admin)
  const bc = ('BroadcastChannel' in window) ? new BroadcastChannel('staff-updates') : null;
  if(bc){
    bc.addEventListener('message', ev => {
      if(ev.data === 'staff-updated') {
        load(true);
      }
    });
  }

  async function load(isRefresh){
    try {
      const resp = await fetch('/api/staff', { cache: isRefresh ? 'no-store' : 'default' });
      if(!resp.ok) throw new Error('Resp '+resp.status);
      const data = await resp.json();
      renderDynamic(data.roles, data.users);
      return;
    } catch(e){
      if(!isRefresh) console.warn('Dynamic staff fetch failed, fallback to static', e);
    }
  legendEl.innerHTML = '';
  container.innerHTML = '<p style="font-size:.7rem;opacity:.6;">Impossible de charger le staff.</p>';
  }

  function renderDynamic(roles, users){
    const STAFF_ORDER = ['F','CF','A','M','H','S']; // Ordre personnalisé affichage
    const STAFF_ROLES = new Set(STAFF_ORDER);
    const filtRoles = roles.filter(r => STAFF_ROLES.has(r.code))
      .sort((a,b)=> STAFF_ORDER.indexOf(a.code) - STAFF_ORDER.indexOf(b.code));
  const byRole = {};
  users.forEach(u => { if(u.role_code && STAFF_ROLES.has(u.role_code)){ (byRole[u.role_code] ||= []).push(u); }});
    Object.values(byRole).forEach(list => list.sort((a,b)=> (a.username||'').localeCompare(b.username||'', 'fr', {sensitivity:'base'})));
    legendEl.innerHTML = filtRoles.map(r=>`<span class="chip" style="--c: var(--${r.code || 'X'})"><span class=dot></span>${escapeHTML(r.name)} (${escapeHTML(r.code)})</span>`).join('');
    container.innerHTML = filtRoles.map(r => {
      const list = (byRole[r.code]||[]).map(u=>({ displayName: u.global_name || u.username, avatar_url: u.avatar_url }));
      return sectionHTML(r.code, r.name, list);
    }).join('');
  }

  function sectionHTML(code, label, list){
    if(!list.length) return '';
    return `<section class="role-section">
      <div class="role-head">
        <div class="role-head-title"><span class="role-badge role-${code}">${escapeHTML(code)}</span><span>${escapeHTML(label)}</span></div>
        <div class="role-count">${list.length} membre${list.length>1?'s':''}</div>
      </div>
      <div class="cards-grid">${list.map(m=>`<article class="card role-${code}"><span class=ribbon aria-hidden=true></span>${m.avatar_url?`<img class="avatar" src="${escapeHTML(m.avatar_url)}" alt="Avatar" loading="lazy" />`:''}<div class=line1><span class=role-code>${escapeHTML(code)}</span><span class=name>${escapeHTML(m.displayName||'')}</span></div><div class=line2>Rôle: ${escapeHTML(label)}</div></article>`).join('')}</div>
    </section>`;
  }

  function escapeHTML(str){
    return String(str).replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[s]||s));
  }

  load();
})();
