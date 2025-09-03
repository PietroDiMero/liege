// Kanban tâches
(function(){
  const initialTasks = (window.APP_DATA && window.APP_DATA.initialTasks) ? window.APP_DATA.initialTasks : [];
  let persons = (window.APP_DATA && window.APP_DATA.persons) ? window.APP_DATA.persons.slice() : [];
  // Fetch dynamic staff (users with role) to replace persons list so only connected users can be assigned
  fetch('/api/staff').then(r=> r.ok ? r.json():null).then(data => {
    if(data && data.users){
  const STAFF_ROLES = new Set(['F','CF','A','M','H','S']); // ordre sans GL
      persons = data.users
        .filter(u => u.role_code && STAFF_ROLES.has(u.role_code))
        .map(u => ({ name: u.global_name || u.username, roles: [u.role_code] }));
      populateMembersSelect();
      renderStaff();
      renderUnassigned();
      renderAssigned();
      populateMemberFilter();
    }
  }).catch(()=>{});
  const K_STORAGE_KEY = 'liege_city_tasks_v1';
  let storageOK = true;
  function storageAvailable(){
    try {
      const test='__k_test__';
      localStorage.setItem(test,'1');
      localStorage.removeItem(test);
      return true;
    } catch(e){ return false; }
  }
  storageOK = storageAvailable();
  const kanbanEl = document.getElementById('kanban');
  const form = document.getElementById('add-task-form');
  const resetBtn = document.getElementById('reset-tasks');
  // Filtres & export/import
  const taskFilterInput = document.getElementById('task-filter');
  const memberFilterSelect = document.getElementById('member-filter');
  const statusFilterSelect = document.getElementById('status-filter');
  // export/import supprimés
  const membersSelect = document.getElementById('members-select');

  const statuses = [
    { code:'todo',  label:'À faire' },
    { code:'doing', label:'En cours' },
    { code:'done',  label:'Terminé' }
  ];

  // Chargement / sauvegarde
  function loadTasks(){
    if(!storageOK) return clone(initialTasks);
    try {
      const raw = localStorage.getItem(K_STORAGE_KEY);
      if(!raw) return clone(initialTasks);
      const parsed = JSON.parse(raw);
      if(!Array.isArray(parsed)) return clone(initialTasks);
      return parsed;
    } catch(e){
      console.warn('[Tasks] Lecture storage échouée:', e);
      return clone(initialTasks);
    }
  }
  function baseSave(){
    if(!storageOK) return;
    try { localStorage.setItem(K_STORAGE_KEY, JSON.stringify(tasks)); }
    catch(e){ console.warn('[Tasks] Sauvegarde storage échouée:', e); }
  }
  function clone(v){ return JSON.parse(JSON.stringify(v)); }

  let tasks = loadTasks();
  // S'assurer que chaque tâche a un id unique
  const usedIds = new Set(tasks.map(t=>t.id));

  function uid(){
    let i=1; while(usedIds.has('n'+i)) i++; const id='n'+i; usedIds.add(id); return id;
  }

  function render(){
    const fText = (taskFilterInput?.value||'').trim().toLowerCase();
    const fMember = memberFilterSelect?.value || '';
    const fStatus = statusFilterSelect?.value || '';
    const filtered = tasks.filter(t => {
      if(fStatus && t.status!==fStatus) return false;
      if(fText){
        const blob = (t.title+' '+t.category+' '+(t.members||[]).join(' ')).toLowerCase();
        if(!blob.includes(fText)) return false;
      }
      if(fMember && !(t.members||[]).includes(fMember)) return false;
      return true;
    });
    kanbanEl.innerHTML = statuses.map(s => {
      const list = filtered.filter(t=>t.status===s.code);
      return `<div class="kan-column" data-status="${s.code}" aria-label="Colonne ${s.label}">
        <h3>${s.label} <span class="kan-count">${list.length}</span></h3>
        <div class="kan-dropzone" data-dropzone>
          ${list.map(renderCard).join('')}
        </div>
      </div>`;
    }).join('');
    bindDrag();
    bindAssignDrop();
    bindInlineEdit();
  renderUnassigned();
  renderAssigned();
  }

  function renderCard(t){
    // fallback priorité
    const prio = t.priority || 'norm';
    const prioLabel = prio==='high'?'HAUTE': (prio==='low'?'BASSE':'NORMALE');
  const memberBadges = (t.members||[]).map(name=>`<span class="badge-member" title="${escapeHTML(name)}" data-member="${escapeHTML(name)}">${escapeHTML(name)}<button class="badge-remove" aria-label="Retirer ${escapeHTML(name)}" title="Retirer">×</button></span>`).join('');
    return `<article class="task-card" draggable="true" data-id="${t.id}" aria-grabbed="false" data-assign-target="true" data-priority="${prio}">
      <div class="task-cat">${escapeHTML(t.category||'')}</div>
      <h4 data-edit="title">${escapeHTML(t.title)}</h4>
      <div class="task-prio" data-edit="priority">${escapeHTML(prioLabel)}</div>
      <div class="task-members">${memberBadges||'<span style="opacity:.4;font-size:.6rem">(aucun)</span>'}</div>
      <button class="task-del" aria-label="Supprimer la tâche" title="Supprimer" data-del>&times;</button>
    </article>`;
  }

  function shortName(name){
    const parts = name.split(/\s+/); if(parts.length===1) return parts[0].slice(0,10);
    return parts[0][0]+parts[parts.length-1][0];
  }

  // Formulaire ajout
  form.addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(form);
    const title = (fd.get('title')||'').toString().trim();
    const category = (fd.get('category')||'').toString().trim();
  // multi-select membres
  const members = membersSelect ? Array.from(membersSelect.selectedOptions).map(o=>o.value) : [];
  const priority = (fd.get('priority')||'norm').toString();
    if(!title) return;
  const task = { id: uid(), title, category, status:'todo', members, priority };
    tasks.push(task);
    saveTasks();
    form.reset();
  // réinitialiser sélection multi
  if(membersSelect) Array.from(membersSelect.options).forEach(o=>o.selected=false);
    render();
  });

  resetBtn.addEventListener('click', () => {
    if(confirm('Réinitialiser les tâches à l\'état initial ?')){
      tasks = clone(initialTasks);
      saveTasks();
      render();
    }
  });

  // Drag & drop
  function bindDrag(){
    const cards = kanbanEl.querySelectorAll('.task-card');
    cards.forEach(card => {
      card.addEventListener('dragstart', handleDragStart);
      card.addEventListener('dragend', handleDragEnd);
      card.querySelector('[data-del]')?.addEventListener('click', () => deleteTask(card.dataset.id));
      // suppression membre
      card.querySelectorAll('.badge-remove').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          const member = btn.parentElement?.dataset.member;
          if(!member) return;
          const id = card.dataset.id;
          const task = tasks.find(t=>t.id===id);
          if(!task) return;
          task.members = (task.members||[]).filter(m=>m!==member);
          saveTasks();
          render();
        });
      });
    });
    const dropzones = kanbanEl.querySelectorAll('[data-dropzone]');
    dropzones.forEach(zone => {
      zone.addEventListener('dragover', e => {
        if(!draggedId) return;
        e.preventDefault();
        zone.parentElement.classList.add('highlight');
        const after = getDragAfterElement(zone, e.clientY);
        const draggingEl = kanbanEl.querySelector('.task-card.dragging');
        if(draggingEl){
          if(after == null){ zone.appendChild(draggingEl); }
          else if(after !== draggingEl){ zone.insertBefore(draggingEl, after); }
        }
      });
      zone.addEventListener('dragleave', e => {
        if(e.relatedTarget && zone.contains(e.relatedTarget)) return; // still inside
        zone.parentElement.classList.remove('highlight');
      });
      zone.addEventListener('drop', e => {
        e.preventDefault();
        zone.parentElement.classList.remove('highlight');
        const id = e.dataTransfer.getData('text/task-id');
        moveTask(id, zone.closest('.kan-column').dataset.status, zone);
      });
    });
  }

  function getDragAfterElement(container, y){
    const els = [...container.querySelectorAll('.task-card:not(.dragging)')];
    return els.reduce((closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height/2;
      if(offset < 0 && offset > closest.offset){
        return { offset, element: child };
      } else {
        return closest;
      }
    }, { offset: Number.NEGATIVE_INFINITY, element: null }).element;
  }

  // ASSIGNATION MEMBRES
  const staffListEl = document.getElementById('staff-list');
  const staffFilter = document.getElementById('staff-filter');
  let draggingMember = null;

  function renderStaff(filter=''){
    if(!staffListEl) return;
    const query = filter.trim().toLowerCase();
    const unique = persons.slice().sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));
    staffListEl.innerHTML = unique.filter(p => !query || p.name.toLowerCase().includes(query))
      .map(p => `<div class="staff-chip" draggable="true" data-member="${escapeHTML(p.name)}" data-role="${escapeHTML(p.roles[0]||'')}">${escapeHTML(p.name)}</div>`).join('');
    staffListEl.querySelectorAll('.staff-chip').forEach(ch => {
      ch.addEventListener('dragstart', e => {
        draggingMember = ch.dataset.member;
        e.dataTransfer.setData('text/member-name', draggingMember);
        e.dataTransfer.effectAllowed = 'copy';
      });
      ch.addEventListener('dragend', () => { draggingMember = null; });
    });
  }
  function renderUnassigned(){
    const block = document.getElementById('unassigned-block');
    const listEl = document.getElementById('unassigned-list');
    if(!block || !listEl) return;
    const assigned = new Set();
    tasks.forEach(t => (t.members||[]).forEach(m=>assigned.add(m)));
    const unassigned = persons.filter(p => !assigned.has(p.name));
    listEl.innerHTML = unassigned.length ? unassigned.map(p=>`<div class="staff-chip" draggable="true" data-member="${escapeHTML(p.name)}" data-role="${escapeHTML(p.roles[0]||'')}">${escapeHTML(p.name)}</div>`).join('') : '<span style="opacity:.5;font-size:.6rem;">(Tous assignés)</span>';
    listEl.querySelectorAll('.staff-chip').forEach(ch => {
      ch.addEventListener('dragstart', e => {
        draggingMember = ch.dataset.member;
        e.dataTransfer.setData('text/member-name', draggingMember);
        e.dataTransfer.effectAllowed = 'copy';
      });
      ch.addEventListener('dragend', () => { draggingMember = null; });
    });
  }
  function renderAssigned(){
    const block = document.getElementById('assigned-block');
    const listEl = document.getElementById('assigned-list');
    if(!block || !listEl) return;
    const counts = new Map();
    tasks.forEach(t => (t.members||[]).forEach(m=> counts.set(m, (counts.get(m)||0)+1)));
    const membersWith = persons.filter(p => counts.has(p.name)).sort((a,b)=> a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));
    listEl.innerHTML = membersWith.length ? membersWith.map(p=>`<div class="staff-chip" title="${escapeHTML(p.name)} – ${counts.get(p.name)} tâche(s)" draggable="true" data-member="${escapeHTML(p.name)}" data-role="${escapeHTML(p.roles[0]||'')}">${escapeHTML(p.name)}</div>`).join('') : '<span style="opacity:.5;font-size:.6rem;">(Aucun)</span>';
    listEl.querySelectorAll('.staff-chip').forEach(ch => {
      ch.addEventListener('dragstart', e => {
        draggingMember = ch.dataset.member;
        e.dataTransfer.setData('text/member-name', draggingMember);
        e.dataTransfer.effectAllowed = 'copy';
      });
      ch.addEventListener('dragend', () => { draggingMember = null; });
    });
  }

  function bindAssignDrop(){
    kanbanEl.querySelectorAll('[data-assign-target]')
      .forEach(card => {
        card.addEventListener('dragover', e => {
          if(draggingMember){ e.preventDefault(); card.classList.add('assign-hover'); }
        });
        card.addEventListener('dragleave', () => card.classList.remove('assign-hover'));
        card.addEventListener('drop', e => {
          if(!draggingMember) return; e.preventDefault(); card.classList.remove('assign-hover');
          const id = card.dataset.id; const t = tasks.find(t=>t.id===id); if(!t) return;
          t.members ||= []; if(!t.members.includes(draggingMember)) t.members.push(draggingMember);
          saveTasks(); render();
        });
      });
  }

  staffFilter?.addEventListener('input', () => renderStaff(staffFilter.value));


  let draggedId = null;
  function handleDragStart(e){
    draggedId = this.dataset.id;
    this.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/task-id', draggedId);
  }
  function handleDragEnd(){
    this.classList.remove('dragging');
    draggedId = null;
  }

  function moveTask(id, status, dropzone){
    const t = tasks.find(t=>t.id===id); if(!t) return; t.status = status;
    // Reorder tasks inside this status based on DOM order if no active filters
    const filtersActive = (taskFilterInput?.value||'').trim() || (memberFilterSelect?.value||'') || (statusFilterSelect?.value||'');
    if(dropzone && !filtersActive){
      const orderedIds = [...dropzone.querySelectorAll('.task-card')].map(el=>el.dataset.id);
      // Rebuild tasks array preserving other statuses order
      const other = tasks.filter(x=>x.status!==status);
      const inStatus = tasks.filter(x=>x.status===status);
      const map = Object.fromEntries(inStatus.map(x=>[x.id,x]));
      const newStatusList = orderedIds.map(id=>map[id]).filter(Boolean)
        .concat(inStatus.filter(x=>!orderedIds.includes(x.id))); // any leftover (safety)
      tasks = other.concat(newStatusList);
    }
    saveTasks(); render();
  }

  function deleteTask(id){
    const idx = tasks.findIndex(t=>t.id===id); if(idx===-1) return; if(!confirm('Supprimer cette tâche ?')) return; tasks.splice(idx,1); saveTasks(); render();
  }

  function escapeHTML(str){
    return String(str).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[s]||s));
  }

  // Population filtre membres
  function populateMemberFilter(){
    if(!memberFilterSelect) return; const all = new Set();
    persons.forEach(p=>all.add(p.name));
    tasks.forEach(t => (t.members||[]).forEach(m=>all.add(m)) );
    const current = memberFilterSelect.value;
    memberFilterSelect.innerHTML = '<option value="">-- Membre --</option>' + Array.from(all).sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'})).map(n=>`<option value="${escapeHTML(n)}">${escapeHTML(n)}</option>`).join('');
    if(current && [...memberFilterSelect.options].some(o=>o.value===current)) memberFilterSelect.value=current;
  }

  // Listeners filtres
  taskFilterInput?.addEventListener('input', () => render());
  memberFilterSelect?.addEventListener('change', () => render());
  statusFilterSelect?.addEventListener('change', () => render());

  // (Export / Import retirés)

  // Inline editing (title & priority cycle click)
  function bindInlineEdit(){
    kanbanEl.querySelectorAll('.task-card [data-edit="title"]').forEach(el => {
      el.addEventListener('dblclick', () => startEditTitle(el));
    });
    kanbanEl.querySelectorAll('.task-card [data-edit="priority"]').forEach(el => {
      el.addEventListener('click', () => cyclePriority(el.closest('.task-card')?.dataset.id));
    });
  }
  function startEditTitle(el){
    const card = el.closest('.task-card'); if(!card) return;
    const id = card.dataset.id; const t = tasks.find(x=>x.id===id); if(!t) return;
    if(card.classList.contains('editing')) return;
    card.classList.add('editing');
    const input = document.createElement('input');
    input.type='text'; input.value=t.title; input.className='inline-edit'; input.maxLength=80;
    el.replaceWith(input); input.focus();
    function finish(save){
      if(save){ t.title = input.value.trim()||t.title; saveTasks(); }
      card.classList.remove('editing'); render();
    }
    input.addEventListener('keydown', e => { if(e.key==='Enter') finish(true); else if(e.key==='Escape') finish(false); });
    input.addEventListener('blur', () => finish(true));
  }
  function cyclePriority(id){
    const t = tasks.find(x=>x.id===id); if(!t) return; const order=['high','norm','low'];
    const current = t.priority||'norm';
    const idx = order.indexOf(current);
    t.priority = order[(idx+1)%order.length];
    saveTasks(); render();
  }

  // Upgrade tasks missing priority
  tasks.forEach(t => { if(!t.priority) t.priority='norm'; });

  // Overwrite saveTasks to repopulate member filter after save
  const _origSave = baseSave;
  function saveTasks(){ _origSave(); populateMemberFilter(); }

  populateMemberFilter();
  render();
  renderStaff();
  // Première initialisation : si aucune entrée, on en crée une pour persister l'ordre
  if(storageOK && !localStorage.getItem(K_STORAGE_KEY)) { saveTasks(); }

  // Afficher info si storage indisponible
  if(!storageOK){
    const info = document.createElement('div');
    info.textContent = '⚠️ Sauvegarde désactivée (navigation privée ou blocage). Les tâches seront perdues après rechargement.';
    info.style.cssText='margin-top:12px;font-size:.65rem;color:#ffb84d;';
    document.querySelector('.task-toolbar')?.appendChild(info);
  }

  // Remplir le multi-select membres
  function populateMembersSelect(){
    if(!membersSelect) return;
    const sorted = persons.slice().sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));
    membersSelect.innerHTML = sorted.map(p=>`<option value="${escapeHTML(p.name)}">${escapeHTML(p.name)}</option>`).join('');
  }
  populateMembersSelect();
})();
