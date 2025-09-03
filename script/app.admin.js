// Script d’admin : affichage et édition des rôles utilisateurs
(async function(){
  // Rôles considérés comme staff pour l'affichage (inclut rangs d'encadrement et support)
  const STAFF_DISPLAY_ROLES = ['F','CF','A','M','H','S']; // ordre personnalisé (GL retiré)
  const ADMIN_ONLY = new Set(['A','CF','F']);
  // BroadcastChannel pour signaler les mises à jour staff
  const bc = ('BroadcastChannel' in window) ? new BroadcastChannel('staff-updates') : null;
  const adminDiv = document.getElementById('admin-users');
  adminDiv.innerHTML = '<em>Chargement…</em>';
  // Vérifier rôle côté front pour masquer si non autorisé
  let meData = null;
  try { meData = await fetch('/api/me').then(r=>r.json()); } catch(e){ meData=null; }
  if(!meData || !meData.user){
    adminDiv.innerHTML = '<p style="color:#ff8080;font-size:.75rem;">Connexion requise</p>';
    return;
  }
  const isAdmin = ADMIN_ONLY.has(meData.user.role_code);
  const usersEndpoint = isAdmin?'/api/users':'/api/users/staff';
  const [usersResp, rolesResp, meResp] = await Promise.all([
    fetch(usersEndpoint),
    fetch('/api/roles'),
    fetch('/api/me')
  ]);
  const users = await usersResp.json();
  const roles = await rolesResp.json();
  let me = null; try { me = await meResp.json(); } catch(e){ me = null; }
  const currentUserId = me && me.user ? me.user.id : null;

  // Séparer staff vs utilisateurs lambda
  const staffUsers = users
    .filter(u => u.role_code && STAFF_DISPLAY_ROLES.includes(u.role_code))
    .sort((a,b)=> STAFF_DISPLAY_ROLES.indexOf(a.role_code) - STAFF_DISPLAY_ROLES.indexOf(b.role_code) || (a.username||'').localeCompare(b.username||'', 'fr', {sensitivity:'base'}));
  const normalUsers = users.filter(u => !u.role_code || !STAFF_DISPLAY_ROLES.includes(u.role_code));

  // Barre de filtres
  let html = `<div class="admin-users-filters">
    <input type="text" id="user-filter" placeholder="Rechercher (discord, nom, rôle)" aria-label="Filtre texte" />
    <select id="role-filter" aria-label="Filtrer par rôle">
      <option value="">Tous rôles</option>
      ${roles.map(r=>`<option value="${r.code}">${r.name}</option>`).join('')}
    </select>
    <span class="count-badge" id="count-total"></span>
  </div>`;

  // Trouver rôle de base 'U'
  const baseRole = roles.find(r=>r.code==='U');

  function buildTable(title, arr, tableId){
    let t = `<h3 class="users-section-title">${title} <span class="section-count" data-count-for="${tableId}">${arr.length}</span></h3>`;
    t += `<table class="admin-users-table" data-table="${tableId}"><thead><tr><th>ID</th><th>Discord</th><th>Nom</th><th>Rôle</th><th>Action</th></tr></thead><tbody>`;
    for(const u of arr){
      const showDemote = !!baseRole && u.role_code && u.role_code !== 'U';
      const isSelf = currentUserId && parseInt(currentUserId) === parseInt(u.id);
      t += `<tr data-id="${u.id}" data-discord="${u.discord_id||''}" data-name="${(u.username||'').toLowerCase()}" data-role-code="${u.role_code||''}" data-role-name="${(u.role_name||'').toLowerCase()}">
        <td data-label="ID">${u.id}</td>
        <td data-label="Discord">${u.discord_id||''}</td>
        <td data-label="Nom">${u.username||''}</td>
  <td data-label="Rôle"><select ${(!isAdmin||isSelf)?'disabled title="Lecture seule"':''}>${roles.map(r=>`<option value="${r.id}"${u.role_code===r.code?' selected':''}>${r.name}</option>`).join('')}</select>${isSelf?'<div class="self-note">(vous)</div>':''}</td>
  <td data-label="Action">${(!isAdmin||isSelf)?'<span class="self-lock" title="Lecture seule">—</span>':`<button class="save-role">Sauver</button>${showDemote?` <button class=\"demote-role\" data-base=\"${baseRole.id}\" title=\"Rétrograder vers Utilisateur\">↓</button>`:''}`}</td>
      </tr>`;
    }
    t += '</tbody></table>';
    return t;
  }

  html += '<div class="users-sections">';
  html += buildTable('Staff', staffUsers, 'staff');
  html += buildTable('Utilisateurs', normalUsers, 'users');
  html += '</div>';

  adminDiv.innerHTML = html;

  // Compteur global
  document.getElementById('count-total').textContent = users.length + ' total';

  // Sauvegarde rôle
  function bindSaveButtons(scope){
    scope.querySelectorAll('.save-role').forEach(btn => {
      btn.addEventListener('click', async () => {
        const tr = btn.closest('tr');
        const userId = tr.dataset.id;
        const roleId = tr.querySelector('select').value;
        btn.disabled = true;
        let errorMsg = '';
        try {
          const resp = await fetch(`/api/users/${userId}/role`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ role_id: roleId }) });
          if(resp.ok){
            btn.textContent='OK';
            setTimeout(()=>btn.textContent='Sauver',1000);
            if(bc) bc.postMessage('staff-updated');
          }
          else {
            try { const data = await resp.json(); errorMsg = data.error || 'Erreur'; } catch(e){ errorMsg='Erreur'; }
            btn.textContent='Erreur'; btn.title = errorMsg;
          }
        } catch(e){ btn.textContent='Net?'; btn.title='Erreur réseau'; }
        btn.disabled=false;
      });
    });
    scope.querySelectorAll('.demote-role').forEach(btn => {
      btn.addEventListener('click', async () => {
        const tr = btn.closest('tr');
        const userId = tr.dataset.id;
        const baseId = btn.getAttribute('data-base');
        const select = tr.querySelector('select');
        if(select && baseId){ select.value = baseId; }
        btn.disabled = true;
        const resp = await fetch(`/api/users/${userId}/role`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ role_id: baseId }) });
        if(resp.ok){
          btn.textContent='OK'; setTimeout(()=>btn.textContent='↓',1000); tr.querySelector('.section-count');
          if(bc) bc.postMessage('staff-updated');
        }
        else { btn.textContent='Err'; }
        btn.disabled=false;
        // Masquer bouton après rétrogradation
        if(resp.ok){ btn.remove(); }
      });
    });
  }
  if(isAdmin){ bindSaveButtons(adminDiv); }

  // Filtrage
  const txtInput = document.getElementById('user-filter');
  const roleSelect = document.getElementById('role-filter');
  const tables = adminDiv.querySelectorAll('table.admin-users-table');

  function applyFilters(){
    const q = txtInput.value.trim().toLowerCase();
    const roleFilter = roleSelect.value;
    tables.forEach(tab => {
      let visibleCount = 0;
      tab.querySelectorAll('tbody tr').forEach(tr => {
        const d = tr.dataset;
        const hay = `${d.discord} ${d.name} ${d.roleCode} ${d.roleName}`;
        const matchTxt = !q || hay.includes(q);
        const matchRole = !roleFilter || d.roleCode === roleFilter;
        if(matchTxt && matchRole){ tr.style.display=''; visibleCount++; } else { tr.style.display='none'; }
      });
      const countSpan = adminDiv.querySelector(`.section-count[data-count-for="${tab.dataset.table}"]`);
      if(countSpan) countSpan.textContent = visibleCount;
      // Message aucun résultat
      let emptyRow = tab.querySelector('tbody tr.no-results-row');
      if(!visibleCount){
        if(!emptyRow){
          const tr = document.createElement('tr');
            tr.className='no-results-row';
            tr.innerHTML = '<td colspan="5" style="text-align:center; font-size:.65rem; opacity:.6;">Aucun résultat</td>';
            tab.querySelector('tbody').appendChild(tr);
        }
      } else if(emptyRow){ emptyRow.remove(); }
    });
  }

  txtInput.addEventListener('input', applyFilters);
  roleSelect.addEventListener('change', applyFilters);
})();
