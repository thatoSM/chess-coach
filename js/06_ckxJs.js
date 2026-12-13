// Guess-the-move master games + plan quiz (items 7 and 10). Self-contained overlay; nothing else on the page changes.
(function(){
  const GL={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
  const NM={k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'};
  const css='#ckx{position:fixed;inset:0;z-index:1000;background:var(--ckxbg,#f4f4f1);color:#1c2329;overflow:auto;padding:10px 16px 24px;box-sizing:border-box}#ckx[hidden]{display:none}'+
    '#ckx .ckwrap{display:block;width:100%;max-width:560px;min-width:0;margin:0 auto}#ckx select{width:100%;min-width:0}#ckxB{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));width:min(100%,calc(100vh - 250px),520px);min-width:0;margin:8px auto;border:2px solid #5b6b57}'+
    '#ckxB button{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-family:"Noto Sans Symbols 2","Segoe UI Symbol","DejaVu Sans","Apple Symbols",serif;font-size:min(8vw,44px);line-height:1;cursor:pointer;aspect-ratio:1;overflow:hidden}'+
    '#ckxB .l{background:#e9e4d4}#ckxB .d{background:#8aa07f}#ckxB .sel{box-shadow:inset 0 0 0 4px #d9a300}#ckxB .hi{background:#e8c95a}#ckxB .wp{color:#fff;text-shadow:0 0 2px #000,0 0 2px #000,0 0 3px #000}#ckxB .bp{color:#111}'+
    '#ckx .ckbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0}#ckx .ckbar button,#ckx select{font:inherit;padding:7px 12px;border:1px solid #7c8a78;border-radius:6px;background:#fff;color:#1c2329;cursor:pointer;max-width:100%}#ckxMsg{min-height:4.6em;white-space:pre-line;overflow-wrap:anywhere}';
  const st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);
  const el=document.createElement('div'); el.id='ckx'; el.hidden=true;
  el.innerHTML='<div class="ckwrap"><div class="ckbar"><button id="ckxClose">‹ Back to the drill</button><b id="ckxTitle"></b></div><div class="ckbar" id="ckxTop"></div><div id="ckxB"></div><div id="ckxMsg"></div><div class="ckbar" id="ckxBtns"></div></div>';
  document.body.appendChild(el);
  const $x=id=>document.getElementById(id);
  let orient='w', game=null, sel=null, onMove=null, onTap=null, hi=[];
  function draw(){ const B=$x('ckxB'); B.innerHTML=''; const files='abcdefgh';
    for(let r=0;r<8;r++) for(let f=0;f<8;f++){ const F=orient==='w'?f:7-f, R=orient==='w'?8-r:r+1, sq=files[F]+R, p=game.get(sq);
      const b=document.createElement('button'); b.className=((F+R)%2?'d':'l')+(sel===sq?' sel':'')+(hi.includes(sq)?' hi':''); b.dataset.sq=sq; b.setAttribute('aria-label',sq+(p?' '+(p.color==='w'?'white ':'black ')+NM[p.type]:''));
      if(p){ const s=document.createElement('span'); s.textContent=GL[p.type]+'︎'; s.className=p.color==='w'?'wp':'bp'; b.appendChild(s); }
      b.onclick=()=>tap(sq); B.appendChild(b); } }
  function tap(sq){ if(onTap){ onTap(sq); return; } if(!onMove) return; const p=game.get(sq);
    if(p&&p.color===game.turn()){ sel=sq; draw(); return; }
    if(sel){ const m=game.moves({verbose:true}).find(x=>x.from===sel&&x.to===sq&&(!x.promotion||x.promotion==='q')); sel=null; if(m) onMove(m); else draw(); } }
  const msg=t=>{ $x('ckxMsg').textContent=t; };
  const btns=list=>{ const d=$x('ckxBtns'); d.innerHTML=''; list.forEach(([t,fn])=>{ const b=document.createElement('button'); b.textContent=t; b.onclick=fn; d.appendChild(b); }); };
  let seq=0;
  function open(title){ seq++; el.hidden=false; el.scrollTop=0; $x('ckxTitle').textContent=title; $x('ckxTop').innerHTML=''; btns([]); msg(''); sel=null; hi=[]; onMove=null; onTap=null; }
  $x('ckxClose').onclick=()=>{ seq++; el.hidden=true; };

  // ---- Guess the master's move ----
  let GTM=null;
  const saved=()=>store.get('ckd-gtm',{});
  const load=async()=>{ if(!GTM){ const r=await fetch('gtm.json'); if(!r.ok) throw new Error(r.status); GTM=await r.json(); } return GTM; };
  // level gate: serve games just above the Calculate rating, most played openings (file order) first
  const myR=()=>((store.get('ckd-rate',{}).c||{}).r||1509);
  const nextG=sec=>{ const d=saved(), want=myR()+100, ops=[...new Set(GTM.map(g=>g.op))]; let best=-1, bs=1e9;
    GTM.forEach((g,i)=>{ if(sec&&g.sec!==sec) return; const s=(d[g.id]?1e6+d[g.id].t/1e9:0)+Math.max(0,(g.lv||1700)-want)*3+Math.max(0,want-(g.lv||1700))+ops.indexOf(g.op)*5+GTM.filter(x=>x.op===g.op&&d[x.id]).length*60; if(s<bs){ bs=s; best=i; } }); return Math.max(0,best); };
  let SEC=null;
  async function gtm(sec){ SEC=typeof sec==='string'?sec:null; open(SEC?'Master model games':'Guess the master’s move'); game=new Chess(); orient='w'; draw(); msg('Loading games…');
    try{ await load(); }catch(e){ msg('The master games could not load. Reload the page and try again.'); return; }
    const s=document.createElement('select'); s.id='ckxSel'; const done=saved(); let og=null, op='';
    GTM.forEach((g,i)=>{ if(SEC&&g.sec!==SEC) return; if(g.op!==op){ op=g.op; og=document.createElement('optgroup'); og.label=op; s.appendChild(og); } const o=document.createElement('option'); o.value=i; const d=done[g.id]; o.textContent=(d?'✓ '+d.pct+'% · ':'')+g.title; og.appendChild(o); });
    s.onchange=()=>play(+s.value); $x('ckxTop').innerHTML=''; $x('ckxTop').appendChild(s);
    const first=nextG(SEC); s.value=first; play(first); }
  window.ckdModel=(row,sec)=>{ load().then(()=>{ const n=GTM.filter(g=>g.sec===sec).length; if(!n||!row.isConnected||row.querySelector('.mdl')) return; const b=document.createElement('button'); b.className='mdl'; b.textContent='4 · Master model games ('+n+')'; b.onclick=()=>gtm(sec); row.appendChild(b); }).catch(()=>{}); };
  try{ mgDraw(); }catch(e){}
  function play(gi){ const G=GTM[gi]; const me=G.side; const my=++seq; orient=me; game=new Chess(); let ply=0, pts=0, n=0; hi=[]; sel=null;
    for(;ply<G.start;ply++){ const m=game.move(G.moves[ply]); hi=[m.from,m.to]; }
    const you=me==='w'?'White':'Black';
    // time training: one bank for the whole game, 40 s a move. Critical = the best move beats the next by 0.80 or more.
    const mine=Math.ceil((G.end-G.start)/2); let bank=40*mine, t0=0, well=0, timed=0;
    let ck=$x('ckxClk'); if(!ck){ ck=document.createElement('div'); ck.id='ckxClk'; ck.style.cssText='font-weight:700;text-align:center'; $x('ckxB').before(ck); }
    const show=()=>{ const l=Math.max(0,bank-(t0?(Date.now()-t0)/1000:0)); ck.textContent='Clock '+Math.floor(l/60)+':'+String(Math.floor(l%60)).padStart(2,'0')+' for '+Math.max(0,mine-timed)+' moves'; };
    clearInterval(window.ckxTi); window.ckxTi=setInterval(()=>{ if(seq!==my||el.hidden){ clearInterval(window.ckxTi); if(el.hidden) ck.textContent=''; return; } show(); },500);
    const finish=()=>{ onMove=null; clearInterval(window.ckxTi); const pct=n?Math.round(100*pts/(3*n)):0; const d=saved(); d[G.id]={pct,t:Date.now()}; store.set('ckd-gtm',d);
      msg('Game over: '+G.result+'. You scored '+pts+' of '+(3*n)+' points ('+pct+'%).\nTime well spent on '+well+' of '+timed+' moves.'); btns([['Play this game again',()=>play(gi)],['Next game',()=>{ const j=(gi+1)%GTM.length; $x('ckxSel').value=j; play(j); }]]); };
    const advance=(info)=>{ if(seq!==my) return;
      while(ply<G.end && game.turn()!==me){ const m=game.move(G.moves[ply]); hi=[m.from,m.to]; ply++; }
      draw(); if(ply>=G.end){ finish(); if(info) msg(info+'\n'+$x('ckxMsg').textContent); return; }
      msg((info?info+'\n':'You play '+you+'. ')+'Move '+(Math.floor(ply/2)+1)+': what did the master play? Score so far '+pts+'/'+(3*n)+'.'); btns([]); onMove=guess; t0=Date.now(); show(); };
    async function guess(mv){ onMove=null; const used=(Date.now()-t0)/1000; t0=0; const flag=used>bank; bank=Math.max(0,bank-used); timed++; show();
      const E=G.ev[ply]; const master=G.moves[ply]; const crit=E.length>1&&E[0][1]-E[1][1]>=80;
      const tv=flag?'Your flag fell: no points.':crit?(used<15?'Critical position, you moved in '+Math.round(used)+' s: too fast.':'Critical position, '+Math.round(used)+' s: right to think.'):(used>45?'Quiet position, '+Math.round(used)+' s: too long.':'Quiet position, '+Math.round(used)+' s: fine.');
      if(!flag&&(crit?used>=15:used<=45)) well++; const best=E[0][0], bsc=E[0][1]; const known=E.find(x=>x[0]===mv.san); let sc=known?known[1]:null;
      if(sc===null){ const t=new Chess(game.fen()); t.move(mv.san); if(t.in_checkmate()) sc=bsc; else if(t.in_draw()) sc=0; else { msg('Scoring '+mv.san+'…'); try{ const r=await SFR.go(t.fen(),{elo:null,depth:14,ms:2500}); sc=r.mate!=null?(r.mate>0?-10000:10000):-r.cp; }catch(e){ sc=E[E.length-1][1]; } } }
      if(seq!==my) return; const loss=Math.max(0,bsc-sc); let p=loss<=15?3:loss<=50?2:loss<=100?1:0; if(mv.san===master&&loss<=30) p=3; if(flag) p=0; pts+=p; n++;
      const m=game.move(master); hi=[m.from,m.to]; ply++;
      advance((mv.san===master?'Same as the master: '+master+'. ':'You: '+mv.san+'. Master: '+master+'. ')+'Engine best: '+best+'. Your move costs '+(Math.min(loss,2000)/100).toFixed(2)+' → '+p+' of 3 points.\n'+tv); }
    advance(''); }

  // ---- Plan quiz ----
  function icItem(r){ const out=[]; [r].forEach(r=>{ const k=PRE.P[r[0]]; if(!k) return; const f=k+' 0 1'; const g=new Chess(); if(!g.load(f)) return; const q=[];
      const side=g.turn()==='w'?'b':'w'; if(g.in_check()) return; const pf=k.split(' '); const mine=new Chess(); if(!mine.load(pf[0]+' '+side+' '+pf[2]+' - 0 1')) return;
      if(r[1]){ const tos=r[1].split(' '); const ms=mine.moves({verbose:true}).filter(m=>m.piece==='p'&&tos.includes(m.san)); if(ms.length) q.push({t:'break',ok:ms.map(m=>m.san),why:r[2]}); }
      if(r[3]&&r[3].length){ const sq=r[3][0][0]; const pc=g.get(sq); if(pc&&pc.color===side) q.push({t:'piece',ok:[sq],why:r[4]}); }
      if(r[5]&&r[6]){ const sqs=r[5].split(' ').filter(s=>{ const pc=g.get(s); return pc&&pc.color===side; }); if(sqs.length) q.push({t:'threat',ok:sqs,why:r[6]}); }
      if(q.length>=2) out.push({f,mf:mine.fen(),side,q}); }); return out[0]||null; }
  // built one at a time (building every position up front froze the page for about 3 seconds)
  function icPick(){ const IC=window.ckdIC||[]; for(let t=0;t<400&&IC.length;t++){ const c=icItem(IC[Math.floor(Math.random()*IC.length)]); if(c) return c; } return null; }
  function quiz(){ open('Plan quiz'); const c=icPick(); if(!c){ game=new Chess(); orient='w'; draw(); msg('The plan data is still loading. Go back and try again in a few seconds.'); return; }
    game=new Chess(c.mf); orient=c.side; let i=0, right=0; const my=seq;
    const you=c.side==='w'?'White':'Black';
    const ask=prev=>{ if(seq!==my) return; sel=null; onMove=null; onTap=null;
      if(i>=c.q.length){ draw(); const s=store.get('ckd-icq',{n:0,r:0}); s.n+=c.q.length; s.r+=right; store.set('ckd-icq',s); msg((prev?prev+'\n':'')+'Done: '+right+' of '+c.q.length+' right. All time '+s.r+' of '+s.n+'.'); btns([['Next position',quiz]]); return; }
      const q=c.q[i]; const head=(prev?prev+'\n':'')+'You are '+you+'. ';
      const res=(ok)=>{ if(ok) right++; i++; hi=q.t==='break'?[]:q.ok.slice(); const line=(ok?'Right. ':'Not that. ')+q.why; btns([[i>=c.q.length?'Finish':'Next question',()=>{ hi=[]; ask(''); }]]); onMove=null; onTap=null; draw(); msg(line); };
      if(q.t==='break'){ msg(head+'Play your pawn break.'); onMove=m=>res(q.ok.includes(m.san)); }
      else if(q.t==='piece'){ msg(head+'Tap your worst piece.'); onTap=sq=>{ const p=game.get(sq); if(p&&p.color===c.side) res(q.ok.includes(sq)); }; }
      else { msg(head+'What is their plan aimed at? Tap the piece of yours it will hit.'); onTap=sq=>{ const p=game.get(sq); if(p&&p.color===c.side) res(q.ok.includes(sq)); }; }
      btns([['I don’t know',()=>res(false)]]); draw(); };
    ask(''); }

  window.ckxApi={open,draw,msg,btns,seq:()=>seq,setGame:(g,o)=>{ game=g; orient=o; sel=null; hi=[]; },setHi:h=>{ hi=h||[]; },onMove:f=>{ onMove=f; onTap=null; sel=null; }};
  const host=document.querySelector('#mCalc .card');
  if(host){ const row=document.createElement('div'); row.className='row'; row.id='ckxRow'; row.style.marginTop='10px';
    const a=document.createElement('button'); a.id='gtmBtn'; a.textContent='Guess the master’s move'; a.onclick=gtm;
    const b=document.createElement('button'); b.id='icqBtn'; b.textContent='Plan quiz'; b.onclick=quiz;
    row.appendChild(a); row.appendChild(b); const help=host.querySelector('details.help'); host.insertBefore(row,help); }
  let tries=0; const count=()=>{ if(window.core18Ready!==true){ if(tries++<60) setTimeout(count,500); return; } ['imbal','space','minority','moveorder','proph','possac'].forEach(k=>{ const n=CALC.filter(c=>c.th&&c.th.includes(k)).length; document.querySelectorAll('#cKinds button[data-k="'+k+'"]').forEach(x=>{ x.textContent=x.textContent.replace(/ \(\d+\)$/,'')+' ('+n+')'; }); }); }; count();
})();

// "Something's off" button: saves position, line, tab and note to ckd-flags (synced); board tabs only
(function(){
  const btn=document.getElementById('flagBtn'), bd=document.getElementById('board'); if(!btn||!bd) return;
  const html=btn.innerHTML; let t=null;
  const on=()=>['open','calc','eg','spar','scan','setup','count'].includes(mode)&&!!bd.querySelector('.pc')&&bd.offsetParent!==null;
  const upd=()=>document.body.classList.toggle('flagok',on());
  const sf=window.setMode; if(typeof sf==='function') window.setMode=function(){ const r=sf.apply(this,arguments); setTimeout(upd,0); return r; };
  document.addEventListener('click',()=>setTimeout(upd,60),true);
  new MutationObserver(upd).observe(bd,{childList:true,subtree:true});
  // the position actually on screen, read from the board itself
  function fenNow(){
    const rows=[]; const cells={}; bd.querySelectorAll('[data-sq]').forEach(c=>{ cells[c.dataset.sq]=c; });
    let g=null; try{ if(mode==='setup') return suFen(); if(mode==='count') return ctFen(); if(mode==='scan') g=scGame(0); else if(mode==='open') g=game; else if((mode==='calc'||mode==='eg')&&PV[mode]) g=PV[mode].game; else if(mode==='spar') g=(sp.state!=='play'&&sp.rev&&sp.revFens)?new Chess(sp.revFens[Math.max(0,Math.min(sp.ply||0,sp.revFens.length-1))]):sp.game; }catch(e){}
    return g?g.fen():'';
  }
  const lineNow=()=>{ try{ if(mode==='open') return game.history().join(' '); if(mode==='calc'||mode==='eg'){ const P=PV[mode]; return P.game.history().join(' '); } if(mode==='spar'&&sp.game) return sp.game.history().join(' '); }catch(e){} return ''; };
  const idNow=()=>{ try{ if(mode==='scan') return sc.cur.id; if(mode==='calc'||mode==='eg') return PV[mode].cur.id; if(mode==='open'&&target) return typeof target==='string'?target:(target.id||''); }catch(e){} return ''; };
  const noteNow=()=>{ const el=mode==='open'?document.getElementById('whyText'):document.getElementById({calc:'mCalc',eg:'mEnd',spar:'mSpar',scan:'mScan',daily:'mDaily',setup:'mSetup',count:'mCount'}[mode]); return el?el.innerText.trim().slice(0,600):''; };
  btn.addEventListener('click',()=>{
    const ts=Date.now(), L=store.get('ckd-flags',[])||[];
    L.push({id:'f'+ts,ts:ts,iso:new Date(ts).toISOString(),tab:mode,fen:fenNow(),line:lineNow(),group:idNow(),note:noteNow()});
    store.set('ckd-flags',L.slice(-500));
    btn.classList.add('saved'); btn.innerHTML='&#10003;<span class="fl"> Saved</span>'; clearTimeout(t); t=setTimeout(()=>{ btn.classList.remove('saved'); btn.innerHTML=html; },1600);
  });
  upd(); setTimeout(upd,1500);
})();

// v196: trap items accept every first move within 0.30 of the best (Stockfish depth 22, 4 Dec 2026)
(function(){ const ADD={"tt020":["Nxc3"],"tt122":["g4"],"tt124":["d4","Qa4"],"tt125":["g4"],"tt146":["Qb2+"],"v130tr-4":["g3","Qd2","Nxd5"],"v130tr-26":["Bd2","Qb3","Bxd5"],"v130tr-15":["Qa4+","Nc3","Nbd2","dxe5","d5"],"v130tr-35":["O-O","Nxc3","c6"],"v130tr-31":["a3","cxd5","Be2"],"v130tr-46":["h6","O-O"],"v130tr-41":["Nd7","Bg4","Nh5"],"v130tr-55":["Nf3","Rc1","Bc4","h3","Rb1"],"v130tr-59":["Bg4","Nd7","Ng4"],"v130tr-65":["Bg4","Nd7","Ng4"],"v130tr-76":["h6","O-O"],"v130tr-77":["Bb2"],"v130tr-86":["O-O"],"v130tr-87":["gxf6"],"v130tr-96":["Be2","Nf3","Qd2","f3","Bg2"],"v130tr-112":["N8d7","c6","O-O","Nc4","a5"],"v130tr-121":["Ba3","cxd4"],"v130tr-135":["Bxd7+"],"v130tr-136":["Qg4","Qc5","Qb6","Qe4"],"v130tr-137":["h5","Bg4","c5","Nc7","Nh5"],"v130tr-139":["Qd8","Qa5+"],"v130tr-145":["Bc4"],"v130tr-155":["Qc2"],"v130tr-156":["Rg8"],"v130tr-163":["Bd3"],"v130tr-164":["Qxf6"],"v130tr-171":["Qb6","Qc7","Qe5","Qc8","Qd6"],"v130tr-177":["Re8"],"v130tr-178":["a4","Rd1","Qb3","Rc1","Nxe6"],"v130tr-180":["Qa5","Qc2","Qa3"],"v130tr-182":["Nf6","a4","Kh8","Nc5"],"v130tr-188":["Qa4","Rfd1","Rad1","Rac1","Qb3"],"v130tr-190":["Bh4","Be3"],"v130tr-193":["Qa4","Rac1","Qb3","Rfd1","Rad1"],"v130tr-201":["fxe6"],"v130tr-208":["h5","Bf5","h6","Re8","Nh5"],"v130tr-75":["Bxc3+","Bd7","O-O"]}; let n=0; const go=()=>{ let done=0; CALC.forEach(c=>{ const A=ADD[c.id]; if(!A) return; done++; const st=c.steps[0]; A.forEach(m=>{ if(!st.acc.includes(m)) st.acc.push(m); }); }); if((done<Object.keys(ADD).length||window.core18Ready!==true)&&n++<60) setTimeout(go,500); }; go(); })();
