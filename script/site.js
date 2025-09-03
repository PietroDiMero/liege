// Script commun (header, année, nav burger, effets)
(function(){
  function initNav(){
    const btn = document.querySelector('.nav-toggle');
    const list = document.getElementById('nav-links');
    if(!btn || !list) return;
    btn.addEventListener('click',()=>{
      const open = list.classList.toggle('open');
      btn.setAttribute('aria-expanded', open?'true':'false');
    });
    list.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{
      list.classList.remove('open');
      btn.setAttribute('aria-expanded','false');
    }));
  }
  function setYear(){
    const y=document.getElementById('year');
    if(y) y.textContent=new Date().getFullYear();
  }
  async function injectAuth(){
    try {
      const r = await fetch('/api/me');
      const data = await r.json();
      let zone = document.getElementById('auth-zone');
      if(!zone){
        const header = document.querySelector('.site-header .wrapper');
        if(!header) return;
        zone = document.createElement('div');
        zone.id='auth-zone';
        zone.style.marginLeft='12px';
        zone.style.fontSize='.7rem';
        header.appendChild(zone);
      }
      if(data.user){
        const initials = (data.user.username||'?').substring(0,2).toUpperCase();
        const avatar = data.user.avatar_url ? `<img src="${escapeHTML(data.user.avatar_url)}" alt="avatar" class="nav-avatar" />` : `<div class="nav-avatar fallback">${escapeHTML(initials)}</div>`;
  zone.innerHTML = `<div class="auth-box">${avatar}<span class="auth-username">${escapeHTML(data.user.username)}</span><button id="logout-btn" class="logout-btn" type="button" aria-label="Déconnexion" title="Déconnexion">\n+          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>\n        </button></div>`;
        document.getElementById('logout-btn').addEventListener('click', async ()=>{
          await fetch('/auth/logout',{method:'POST'}); location.reload();
        });
  // le lien admin est désormais géré par nav.js (injectAdminLink)
      } else {
        zone.innerHTML = `<a class="btn ghost" href="/auth/discord/login" style="padding:8px 16px;">Login Discord</a>`;
      }
    } catch(e){ /* ignore */ }
  }
  function escapeHTML(str){
    return String(str).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[s]||s));
  }
  initNav();
  setYear();
  injectAuth();
})();
