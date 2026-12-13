
/* Layout v3 helpers: filter chip label, picker summary, no page scroll */
(function(){
  const $=id=>document.getElementById(id);
  const nowLbl=()=>{ const b=document.querySelector('#cKinds button.sq-on'); const t=$('cKindNow'); if(t) t.textContent=b?b.textContent:'All'; };
  const ck=$('cKinds');
  if(ck){ nowLbl(); new MutationObserver(nowLbl).observe(ck,{subtree:true,attributes:true,attributeFilter:['class']});
    ck.addEventListener('click',e=>{ if(e.target.closest('button')){ const d=$('cFilt'); if(d) d.open=false; } }); }
  const pk=()=>{ const n=document.querySelectorAll('#picker input[type=checkbox]:checked').length; const t=$('pkNow'); if(t) t.textContent=n?n+' group'+(n===1?'':'s')+' ticked — tap to change':'none ticked — whole repertoire'; };
  const pe=$('picker'); if(pe){ pk(); pe.addEventListener('change',pk); new MutationObserver(pk).observe(pe,{childList:true,subtree:true}); }
  const fd=$('cFilt'); if(fd) fd.addEventListener('toggle',()=>{ if(!fd.open) return; try{ const save=calcKind;
    document.querySelectorAll('#cKinds button').forEach(b=>{ const k=b.dataset.k; if(k==='blind'||k==='all') return; calcKind=k; const n=CALC.filter(calcOn).length; b.disabled=n===0; b.title=n===0?(k==='spar'?'Appears after a Spar game where you slip':'No positions yet'):n+' positions'; });
    calcKind=save; }catch(e){} });
  ['allBtn','blackBtn','whiteBtn','noneBtn'].forEach(id=>{ const b=$(id); if(b) b.addEventListener('click',()=>setTimeout(pk,0)); });
  // keep the page itself pinned; only the side panel scrolls
  addEventListener('scroll',()=>{ if(scrollY) scrollTo(0,0); },{passive:true});
})();
