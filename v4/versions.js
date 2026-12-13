(() => {
  const {view,default:base}=document.currentScript.dataset;
  const root=document.querySelector('.versions'), menu=root.querySelector('.vmenu'), star=root.querySelector('.star');
  root.querySelector('[data-view='+view+']').setAttribute('aria-current','page');
  function refresh(){
    let pref;
    try {pref=localStorage.getItem('portfolio-start')} catch {}
    const current=pref||base;
    star.textContent=view===current?'★':'☆';
    star.title='Startansicht wählen · '+current+' ist Standard';
    star.setAttribute('aria-label',star.title);
    star.setAttribute('aria-expanded',!menu.hidden);
    root.querySelectorAll('[data-set]').forEach(b=>b.setAttribute('aria-pressed', b.dataset.set===(pref||'')));
  }
  star.onclick=()=>{menu.hidden=!menu.hidden;refresh()};
  menu.onclick=e=>{
    const v=e.target.dataset.set;
    if(v===undefined)return;
    try { if(v)localStorage.setItem('portfolio-start',v);else localStorage.removeItem('portfolio-start') }
    catch {menu.querySelector('small').textContent='Speichern ist in diesem Browser gesperrt.';return}
    menu.hidden=true;star.focus();refresh();
  };
  document.addEventListener('pointerdown',e=>{if(!root.contains(e.target)){menu.hidden=true;refresh()}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){e.stopImmediatePropagation();menu.hidden=true;star.focus();refresh()}},true);
  window.addEventListener('storage',refresh);
  window.addEventListener('pageshow',refresh);
  refresh();
})();
