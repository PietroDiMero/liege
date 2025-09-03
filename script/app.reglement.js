// Script spécifique page Règlement
(function(){
  const container = document.getElementById('rules-container');
  container.innerHTML = '<p style="font-size:.7rem;opacity:.6;">Chargement des règles...</p>';
  fetch('/api/rules').then(r=> r.ok ? r.json():null).then(data => {
    const rules = data && Array.isArray(data.rules) ? data.rules : [];
    if(!rules.length){
      container.innerHTML = '<p style="font-size:.7rem;opacity:.6;">Aucune règle disponible.</p>';
      return;
    }
    container.innerHTML = rules.map(block => `
    <article class="rule-block">
      <h3>${escapeHTML(block.titre)}</h3>
      <ol>
        ${(block.points||[]).map((p,i)=>{
          const sous = block.sousPoints && block.sousPoints[i] && block.sousPoints[i].length
            ? `<ul>${block.sousPoints[i].map(li=>`<li>${escapeHTML(li)}</li>`).join('')}</ul>`
            : '';
          return `<li>${escapeHTML(p)}${sous}</li>`;
        }).join('')}
      </ol>
    </article>`).join('');
  }).catch(()=>{ container.innerHTML='<p style="font-size:.7rem;color:#ff8080;">Erreur chargement des règles</p>'; });

  function escapeHTML(str){
    return String(str).replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[s]||s));
  }
})();
