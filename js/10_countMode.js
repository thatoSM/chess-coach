
// build 2: attacker / defender counting drill. Data: count.json (side file).
(function(){
  let D=null, loading=false, cur=null, g=null, ans={}, done=false;
  const el=id=>document.getElementById(id);
  const msg=(t,c)=>{ const e=el('ctStatus'); e.textContent=t; e.className='status'+(c?' '+c:''); };
  window.ctDraw=function(){
    if(mode!=='count') return;
    if(!cur){ drawGrid('w',()=>{}); return; }
    drawGrid(cur.orient,(sq,x)=>{ const p=g.get(sq); if(p) x.insertAdjacentHTML('beforeend',pieceHTML(p.color,p.type)); if(sq===cur.sq) x.classList.add('hint'); },true);
  };
  function row(box,key,opts){
    const b=el(box); b.innerHTML='';
    opts.forEach(([v,l])=>{ const x=document.createElement('button'); x.textContent=l; x.onclick=()=>{ if(done) return; ans[key]=v; [...b.children].forEach(c=>c.classList.toggle('sq-on',c===x)); }; b.appendChild(x); });
  }
  function next(){
    const pool=D.filter(c=>c!==cur); cur=mPick(pool,c=>'cnt:'+c.id); g=new Chess(cur.fen); ans={}; done=false;
    const side=cur.orient==='w'?'White':'Black';
    el('ctQ').textContent=side+' to move. Look at their '+cur.target+' on '+cur.sq+'.';
    const nums=[1,2,3,4,5].map(n=>[n,String(n)]); row('ctA','a',nums); row('ctD','d',nums); row('ctW','w',[[true,'Yes'],[false,'No']]);
    el('ctWhy').classList.remove('show'); msg('Count first, then decide.'); ctDraw();
  }
  function check(){
    if(!cur||done) return;
    if(ans.a===undefined||ans.d===undefined||ans.w===undefined){ msg('Answer all three first.'); return; }
    done=true; const ok=ans.a===cur.a&&ans.d===cur.d&&ans.w===cur.win; mRec('cnt:'+cur.id,ok);
    msg(ok?'All three right.':'Not quite: '+(ans.a===cur.a?'':'the attacker count is '+cur.a+'. ')+(ans.d===cur.d?'':'the defender count is '+cur.d+'. ')+(ans.w===cur.win?'':'the capture '+(cur.win?'does':'does not')+' win material.'),ok?'good':'bad');
    el('ctExpl').textContent='Your attackers ('+cur.a+'): '+cur.al+'. Their defenders ('+cur.d+'): '+cur.dl+'. '+
      (cur.win?'Taking wins material: start with '+cur.mv+' (Stockfish depth 22 agrees).':'Taking does not win material: even the best capture there is '+(cur.loss>=50?'far':cur.loss.toFixed(1)+' pawns')+' worse than the best move (Stockfish depth 22).')+' From: '+cur.game+'.';
    el('ctWhy').classList.add('show');
  }
  window.ctEnter=function(){
    if(D){ ctDraw(); return; } ctDraw(); if(loading) return; loading=true; msg('Loading…');
    fetch('count.json').then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); }).then(j=>{ D=j; next(); }).catch(()=>{ loading=false; msg('Could not load the positions. Reload the page to try again.','bad'); });
  };
  window.ctFen=()=>g?g.fen():'';
  el('ctCheck').addEventListener('click',check);
  el('ctNext').addEventListener('click',()=>{ if(D) next(); });
})();
