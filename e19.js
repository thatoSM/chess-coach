/* E19: interleave openings, say-why on a missed move, 5-line sessions, mastery map per opening */
(function(){
  if(typeof finish!=='function'||typeof pickTarget!=='function') return;
  const sidOf=id=>(byId[id]&&byId[id].sid)||id;
  let lastSid=null;
  const pt=pickTarget;
  pickTarget=function(ids){ let t=pt(ids); for(let i=0;i<4&&!window.suForce&&lastSid&&sidOf(t)===lastSid&&ids.some(x=>sidOf(x)!==lastSid);i++) t=pt(ids); lastSid=sidOf(t); return t; };
  const sw=showWhy;
  showWhy=function(ply,auto){ sw(ply,auto); const w=document.getElementById('why'), t=w&&w.querySelector('.whytap'); if(!t) return;
    if(!t.dataset.def) t.dataset.def=t.textContent;
    if(auto&&mode==='open'&&wrongThis>0&&plyNotes[ply]){ document.getElementById('whyText').classList.add('veil'); w.classList.add('veiled'); t.textContent='You missed this one: say out loud why it works, then tap to check.'; }
    else t.textContent=t.dataset.def; };
  const S={n:0,clean:0};
  const fi=finish;
  finish=function(){ const clean=mistakes===0&&!usedHint; fi(); S.n++; if(clean) S.clean++; const el=document.getElementById('status'); if(!el) return;
    if(S.n>=5){ el.innerHTML+='<br><b>Session done: '+S.clean+' of 5 lines clean.</b> <span class="small">Good place to stop.</span>'; S.n=0; S.clean=0; }
    else el.innerHTML+=' <span class="small">Session: line '+S.n+' of 5.</span>'; };
  const md=mDraw;
  mDraw=function(){ md(); const box=document.getElementById('mList'); if(!box) return;
    const G={}; LINES.forEach(L=>{ if(!L.sid||L.sid==='old') return; const o=G[L.sid]||(G[L.sid]={name:'',w:0,ok:0,seen:0,n:0,done:0,keys:new Set()}); if(!L.trap) o.name=L.name.replace(/^Setup: /,'');
      (ALLV[L.id]||[]).forEach(v=>{ v.keys.forEach(k=>o.keys.add(k)); if(L.trap) return; const x=v.w||0.0001; o.w+=x; o.n++; if(varSeen[v.id]) o.seen+=x; if(varRes[v.id]===1){ o.ok+=x; o.done++; } }); });
    const h=document.createElement('div'); h.id='mMap'; h.innerHTML='<h3 style="margin:16px 0 4px">By opening</h3><p class="small" style="margin:0">Share of real games covered by lines you last played clean.</p>';
    Object.values(G).filter(o=>o.name&&o.w).forEach(o=>{ let owed=0; o.keys.forEach(k=>{ if(pOwed(k)) owed++; });
      const p=Math.round(100*o.ok/o.w), s=Math.round(100*o.seen/o.w); const r=document.createElement('div'); r.className='mrow';
      r.innerHTML='<h3>'+o.name+' — '+p+'%</h3><span></span><div class="mbar"><i style="width:'+p+'%"></i></div><div class="mmeta">'+o.done+' of '+o.n+' lines clean · played '+s+'% of games'+(owed?' · <span class="owedtxt">'+owed+' moves owed</span>':'')+'</div>';
      h.appendChild(r); });
    box.appendChild(h); };
})();
