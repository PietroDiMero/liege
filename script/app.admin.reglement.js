// Edition dynamique du règlement (in-memory sur serveur)
(async function(){
  // Vérifier rôle (Admin, Co‑Fondateur, Fondateur)
  const me = await fetch('/api/me').then(r=>r.json()).catch(()=>({}));
  if(!me.user || !['A','CF','F'].includes(me.user.role_code)){
    document.getElementById('rules-editor').innerHTML = '<p style="color:#ff8080;font-size:.8rem;">Accès refusé (Admin requis)</p>';
    return;
  }
  // Charger règles: soit dynamiques (si déjà modifiées) soit fallback client (script/data.js non accessible ici) => demander front statique first
  // On charge d'abord dynamiques
  let dyn = await fetch('/api/rules').then(r=>r.json()).catch(()=>({}));
  let rules = dyn.rules;
  if(!rules){
    // Fallback: récupérer depuis la page publique (parse DOM) – simple extraction
    try {
      const html = await fetch('/reglement.html').then(r=>r.text());
      // Très basique: ne produit pas structure identique; donc on met un exemple vide et l'admin pourra reconstituer ou tu peux migrer vers DB plus tard.
      rules = [ { titre:'Règlement (initialiser manuellement)', points:['Ajouter points...'] } ];
    } catch(e){
      rules = [ { titre:'Nouveau Bloc', points:['Règle 1'] } ];
    }
  }
  const editor = document.getElementById('rules-editor');
  render();

  document.getElementById('add-block').addEventListener('click', () => {
    rules.push({ titre:'Nouveau Bloc', points:[''] });
    render();
  });
  document.getElementById('save-rules').addEventListener('click', save);

  function render(){
    editor.innerHTML = rules.map((b,i)=> blockHTML(b,i)).join('');
    bindBlockEvents();
  }

  function blockHTML(b,i){
    return `<div class="rule-edit-block" data-index="${i}">
      <div class="reb-head">
        <input type="text" class="reb-title" value="${escapeHTML(b.titre)}" placeholder="Titre du bloc" />
        <button class="reb-del" title="Supprimer">×</button>
      </div>
      <ol class="reb-points">
        ${b.points.map((p,pi)=>`<li data-pi="${pi}"><input type="text" class="reb-point" value="${escapeHTML(p)}" placeholder="Point" /> <button class="reb-remove-point" title="Retirer">−</button></li>`).join('')}
      </ol>
      <button class="reb-add-point" type="button">Ajouter un point</button>
    </div>`;
  }

  function bindBlockEvents(){
    editor.querySelectorAll('.reb-del').forEach(btn => btn.addEventListener('click', () => {
      const idx = getIndex(btn);
      if(confirm('Supprimer ce bloc ?')){ rules.splice(idx,1); render(); }
    }));
    editor.querySelectorAll('.reb-title').forEach(inp => inp.addEventListener('input', () => {
      const idx = getIndex(inp); rules[idx].titre = inp.value; }));
    editor.querySelectorAll('.reb-add-point').forEach(btn => btn.addEventListener('click', () => {
      const idx = getIndex(btn); rules[idx].points.push(''); render();
    }));
    editor.querySelectorAll('.reb-remove-point').forEach(btn => btn.addEventListener('click', () => {
      const idx = getIndex(btn); const li = btn.closest('li'); const pi = parseInt(li.dataset.pi,10); rules[idx].points.splice(pi,1); render();
    }));
    editor.querySelectorAll('.reb-point').forEach(inp => inp.addEventListener('input', () => {
      const idx = getIndex(inp); const li = inp.closest('li'); const pi = parseInt(li.dataset.pi,10); rules[idx].points[pi] = inp.value; }));
  }

  function getIndex(el){ return parseInt(el.closest('.rule-edit-block').dataset.index,10); }

  async function save(){
    const status = document.getElementById('save-status');
    status.textContent = 'Sauvegarde...';
    try {
      const resp = await fetch('/api/rules',{method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(rules)});
      if(!resp.ok){
        if(resp.status===403){
          status.textContent = 'Accès refusé (Admin requis)';
          return;
        }
        throw new Error('HTTP '+resp.status);
      }
      status.textContent = 'Enregistré ✓';
      setTimeout(()=> status.textContent='', 4000);
    } catch(e){
      status.textContent = 'Erreur sauvegarde';
    }
  }

  function escapeHTML(str){
    return String(str).replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[s]||s));
  }
})();
