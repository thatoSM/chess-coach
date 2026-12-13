/* PLAN (final build, thread 3): Find the plan, from your own games.
   Positions from Thato's own games where he played a quiet move when a forcing one existed (Leak #1), or a move with no plan.
   Step 1: pick the plan (3-4 choices, engine-checked). Step 2: play it, every one of his moves himself (top-2 within 0.30 accepted).
   Higher rating: more moves to play, a 4th choice, then play on against the built-in Stockfish 19 holding the eval (within 0.50).
   Spaced repetition: saved progress (localStorage ckd-plan*), joins the drill's review session via srsAddSource when present.
   On open: fetches new Lichess games (public API, from the browser), uses Lichess's stored analysis, else the built-in Stockfish 19,
   and adds new positions to the queue. Also hands every new game to other trainers: window.addEventListener('owngames', e=>e.detail.games).
   No Claude, no tokens, no scheduled tasks. Needs: chesslib.js (chess.js, BSD-2) + plancore.js loaded first, plan.json beside the page. */
(function(){
'use strict';
if(window.PLAN) return;
const C=window.ChessLib&&window.ChessLib.Chess; const PC=window.PlanCore;
const P=window.PLAN={err:null,items:[],ver:'1'};
if(!C||!PC){ P.err='missing chesslib/plancore'; return; }
const USER=(window.PLAN_USER||'ThatoSM'), LS=localStorage;
const K={prog:'ckd-plan',rate:'ckd-plan-rate',newi:'ckd-plan-new',last:'ckd-plan-last',seen:'ckd-plan-games',log:'ckd-plan-log'};
const ST=(typeof store!=='undefined'&&store&&store.get)?store:null;
const J=(k,d)=>{ if(ST) return ST.get(k,d); try{ const v=JSON.parse(LS.getItem(k)); return v==null?d:v; }catch(e){ return d; } };
const S=(k,v)=>{ if(ST) return ST.set(k,v); try{ LS.setItem(k,JSON.stringify(v)); }catch(e){} };
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>ymd(new Date());
const addDays=(n)=>{ const d=new Date(); d.setDate(d.getDate()+n); return ymd(d); };
const IV=[1,3,7,30];

/* ---------- data ---------- */
let base=[]; P.ready=fetch('plan.json').then(r=>r.json()).then(d=>{ base=d.items||d; merge(); }).catch(e=>{ P.err='plan.json: '+e; merge(); });
function merge(){ const extra=J(K.newi,[]); const ids=new Set(); P.items=[]; base.concat(extra).forEach(x=>{ if(!ids.has(x.id)){ ids.add(x.id); P.items.push(x); } }); P.count=P.items.length; upd(); }
const prog=()=>J(K.prog,{});
function rating(){ const r=J(K.rate,null); if(r) return r; const c=((J('ckd-rate',{}).c||{}).r)||0; return c>800?c:1500; }
function dueList(){ const p=prog(), t=today(); return P.items.filter(x=>p[x.id]&&p[x.id].due<=t); }
function pick(){
  const due=dueList(); if(due.length) return due.sort((a,b)=>(prog()[a.id].due<prog()[b.id].due?-1:1))[0];
  const p=prog(), r=rating(); const fresh=P.items.filter(x=>!p[x.id]); if(!fresh.length) return P.items[Math.floor(Math.random()*P.items.length)];
  // just above his level; Leak #1 (forcing) items first when equally close; newest games break ties
  fresh.sort((a,b)=>Math.abs(a.diff-(r+75))-Math.abs(b.diff-(r+75))||(b.leak?1:0)-(a.leak?1:0)||(b.date||0)-(a.date||0));
  return fresh[0];
}
function level(){ const r=rating(); return {moves:r<1600?2:r<1900?3:r<2100?4:6, opts:r<1800?3:4, playOn:r<1700?0:r<2000?2:r<2200?3:4}; }

/* ---------- engine (built-in Stockfish 19, 1 thread) ---------- */
let W=null, wq=[], wbusy=null;
function mk(src){ const w=new Worker(src); w.onmessage=e=>{ const l=String(e.data); if(wbusy) wbusy.on(l); }; w.onerror=e=>{ if(e&&e.preventDefault) e.preventDefault(); if(W===w&&src.includes('lite')){ try{ w.terminate(); }catch(_){} try{ W=mk('sf/stockfish-19-asm.js'); }catch(_){ W=false; } if(wbusy){ const j=wbusy.j; wbusy=null; if(j){ wq.unshift(j); } pump(); } } }; w.postMessage('uci'); w.postMessage('setoption name Threads value 1'); w.postMessage('setoption name Hash value 32'); return w; }
function eng(){ if(W!==null) return W; try{ W=mk(typeof WebAssembly==='object'?'sf/stockfish-19-lite-single.js':'sf/stockfish-19-asm.js'); }catch(e){ W=false; } return W; }
function search(fen,depth,mpv){ return new Promise(res=>{ wq.push({fen,depth,mpv,res}); pump(); }); }
function pump(){ if(wbusy||!wq.length) return; const w=eng(); if(!w){ wq.splice(0).forEach(j=>j.res(null)); return; } const j=wq.shift(); const pv={};
  const to=setTimeout(()=>{ w.postMessage('stop'); },20000);
  wbusy={j,on:l=>{ if(l.startsWith('info')&&l.includes(' pv ')&&l.includes('score')&&!/ (upper|lower)bound/.test(l)){ const m=l.match(/depth (\d+).*?multipv (\d+) score (cp|mate) (-?\d+).* pv (.*)/); if(m) pv[m[2]]={d:+m[1],t:m[3],v:+m[4],pv:m[5].split(' ').slice(0,12)}; }
    if(l.startsWith('bestmove')){ clearTimeout(to); wbusy=null; j.res(pv); pump(); } }};
  w.postMessage('setoption name MultiPV value '+j.mpv); w.postMessage('position fen '+j.fen); w.postMessage('go depth '+j.depth); }
P.search=search;

/* ---------- UI: runs inside the drill's existing overlay (#ckx: same board, same "Back to the drill" button) ---------- */
(function(){ const st=document.createElement('style'); st.textContent='#ckx .plopt{padding:5px 9px;font-size:13px;line-height:1.2}@media (max-height:760px){#ckx{padding-top:4px;padding-bottom:6px}#ckx .ckbar{margin:3px 0}#ckxB{margin:4px auto!important;width:min(100%,calc(100vh - 330px),520px)!important}#ckxMsg{min-height:3.6em!important;font-size:13px}#ckx .ckbar button{padding:4px 8px}}'; document.head.appendChild(st); })();
const X=()=>window.ckxApi;
const $=id=>document.getElementById(id);
let cur=null, cg=null, st=null, inReview=false, autoT=null, tok=0;
function esc(s){ return String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])); }
function say(h){ const m=$('ckxMsg'); if(m) m.innerHTML=h; }
function shuffle(a,seed){ a=a.slice(); let s=0; for(const c of seed) s=(s*31+c.charCodeAt(0))>>>0; for(let i=a.length-1;i>0;i--){ s=(s*1103515245+12345)>>>0; const j=s%(i+1); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function show(hi){ const x=X(); x.setGame(new window.Chess(cg.fen()),cur.orient); x.setHi(hi||[]); x.draw(); }
function listen(){ X().onMove(m=>{ X().setHi([]); tryMove(m.san); }); }
function open(){ if(!X()){ P.err='ckxApi missing'; return; } X().open('Find the plan · your games'); tok=X().seq(); say('Loading…'); P.ready.then(()=>{ if(!P.items.length){ say('No positions yet.'); return; } start(pick()); }); }
function close(){ clearTimeout(autoT); const c=$('ckxClose'); if(c&&$('ckx')&&!$('ckx').hidden) c.click(); }
P.open=open; P.close=close;
P.state=()=>({id:cur&&cur.id,phase:st&&st.phase,step:st&&st.step,max:st&&st.maxSteps,miss:st&&st.miss,fen:cg&&cg.fen(),panel:($('ckxMsg')||{}).textContent||''});
const alive=()=>X()&&X().seq()===tok&&$('ckx')&&!$('ckx').hidden;
function start(x){ if(!x) return; clearTimeout(autoT); if(!alive()){ X().open('Find the plan · your games'); tok=X().seq(); }
  cur=x; cg=new C(x.fen); const L=level();
  st={phase:'plan',step:0,miss:0,hint:false,maxSteps:Math.min(x.steps.length,L.moves),playOn:L.playOn};
  show(); X().onMove(null);
  let opts=[x.opts[0]].concat(x.opts.filter(o=>o.yours)).concat(x.opts.slice(1).filter(o=>!o.yours)).slice(0,L.opts);
  opts=shuffle(opts,x.id);
  say('<span class="small">'+esc(x.tag)+'</span>\n'+esc(x.q)+'\n<b>Pick the plan.</b>');
  X().btns(opts.map(o=>[o.t,null]).concat([['Hint',hint],['Retry this one',()=>start(cur)],['Next position',()=>{ record(false); start(pick()); }]]));
  [...$('ckxBtns').children].slice(0,opts.length).forEach((b,i)=>{ b.className='plopt'; b.style.textAlign='left'; b.style.flex='1 1 45%'; b.onclick=()=>choose(opts[i],b); }); }
function choose(o,b){ if(st.phase!=='plan') return; const top=$('ckxBtns'); const ob=[...top.querySelectorAll('.plopt')]; ob.forEach(x=>x.disabled=true);
  const right=cur.opts.find(z=>z.ok);
  if(o.ok){ b.style.background='#dafbe1'; say('<b style="color:#1a7f37">Right plan.</b> '+esc(right.t)+'.\n<b>Your move: play it.</b>'); }
  else { st.miss++; b.style.background='#ffebe9'; ob.forEach(x=>{ if(x.textContent===right.t) x.style.background='#dafbe1'; });
    say('<b style="color:#cf222e">Not the plan.</b> The plan here: '+esc(right.t)+'.'+(o.yours?' (That was your game choice.)':'')+'\n<b>Your move: play it.</b>'); }
  st.phase='play'; setTimeout(()=>{ if(st.phase==='play'&&cur) X().btns([['Hint',hint],['Retry this one',()=>start(cur)],['Next position',()=>{ record(false); start(pick()); }]]); },cur&&o.ok?600:2500); listen(); }
function tryMove(san){ if(st.phase==='playon') return playOnMove(san); if(st.phase!=='play') return; const s=cur.steps[st.step]; if(!s) return;
  const c2=new C(cg.fen()); let m; try{ m=c2.move(san); }catch(e){ show(); listen(); return; } const ms=m.san;
  if(ms===s.main){ cg.move(ms); say('<b style="color:#1a7f37">Correct.</b> '+esc(ms)+(st.step===0?'\n'+esc(cur.why):'')); show([m.from,m.to]); advance(); }
  else if(s.acc.includes(ms)){ const mm=new C(cg.fen()).move(s.main); say('<b style="color:#9a6700">Playable ('+esc(ms)+' is within 0.30), but the line move here is '+esc(s.main)+'.</b> Not a miss.\n<b>Your move: play '+esc(s.main)+'.</b>'); show([mm.from,mm.to]); listen(); }
  else { st.miss++; say('<b style="color:#cf222e">Missed: the move was '+esc(s.main)+'.</b>\n'+esc(cur.why)+'\n<b>Your move: play '+esc(s.main)+'.</b>'); const mm=new C(cg.fen()).move(s.main); show([mm.from,mm.to]); listen(); } }
function advance(){ const s=cur.steps[st.step]; st.step++; X().onMove(null); const my=tok;
  const more=()=>{ if(!alive()||my!==tok) return; if(st.step>=st.maxSteps||!cur.steps[st.step]){ if(st.playOn) return playOnStart(); return finish(); } say(($('ckxMsg').innerHTML)+'\n<b>Your move.</b>'); listen(); };
  if(s.reply&&!cg.isGameOver()){ setTimeout(()=>{ if(!alive()||my!==tok) return; const m=cg.move(s.reply); show([m.from,m.to]); more(); },450); } else finish(); }
/* play on against the built-in engine: each of his moves must keep the eval within 0.50 of where the play-on started (NO DRIFT) */
async function playOnStart(){ st.phase='playon'; st.left=st.playOn; const r=await search(cg.fen(),12,1); st.ref=r&&r[1]?PC.cp(r[1]):null;
  if(st.ref===null) return finish(); say($('ckxMsg').innerHTML+'\n<b>Play on against Stockfish: '+st.left+' more moves. Keep the edge.</b>'); listen(); }
async function playOnMove(san){ if(st.busy) return; const before=cg.fen(); let m; try{ m=cg.move(san); }catch(e){ show(); listen(); return; } st.busy=true; show([m.from,m.to]);
  const r=await search(cg.fen(),12,1); const v=r&&r[1]?-PC.cp(r[1]):null;
  if(v!==null&&v<st.ref-50&&v<900){ const b=await search(before,12,1); cg.undo(); st.miss++; const bs=b&&b[1]?PC.sanOf(before,b[1].pv[0],C):'?';
    say('<b style="color:#cf222e">That lets the edge slip ('+fmtCp(v)+').</b> Stockfish: '+esc(bs)+'.\n<b>Your move: play '+esc(bs)+'.</b>'); st.busy=false; show(); listen(); return; }
  st.left--; if(cg.isGameOver()||st.left<=0||!r||!r[1]){ st.busy=false; return finish(); }
  const rep=r[1].pv[0]; const mm=cg.move({from:rep.slice(0,2),to:rep.slice(2,4),promotion:rep[4]||'q'}); show([mm.from,mm.to]); st.busy=false;
  say('<b style="color:#1a7f37">Holds ('+fmtCp(v)+').</b> They played '+esc(mm.san)+'.\n<b>Your move: '+st.left+' to go.</b>'); listen(); }
function fmtCp(v){ return Math.abs(v)>=9000?(v>0?'mating':'mated'):((v>=0?'+':'')+(v/100).toFixed(1)); }
function hint(){ if(!st) return; st.hint=true; if(st.phase==='plan'){ say($('ckxMsg').innerHTML+'\nHint: checks and captures first, then threats, then quiet moves.'); return; }
  const s=cur.steps[st.step]; if(s&&st.phase==='play'){ const m=new C(cg.fen()).move(s.main); X().setHi([m.from]); X().draw(); } }
function finish(){ st.phase='done'; X().onMove(null); const clean=st.miss===0&&!st.hint; record(clean);
  say($('ckxMsg').innerHTML+'\n<b>'+(clean?'Clean.':'Done: it comes back tomorrow.')+'</b> Next position in a moment.'); const my=tok;
  if(inReview&&window.srsItemDone){ inReview=false; autoT=setTimeout(()=>{ close(); window.srsItemDone(clean); },clean?1400:4500); return; }
  autoT=setTimeout(()=>{ if(alive()&&my===tok) start(pick()); },clean?1400:4500); }
function record(clean){ if(!cur) return; const p=prog(), o=p[cur.id]||{n:0,ok:0,k:-1}; o.n++; if(clean){ o.ok++; o.k=Math.min(o.k+1,IV.length-1); } else o.k=-1; o.due=addDays(clean?IV[o.k]:1); o.last=today(); p[cur.id]=o; S(K.prog,p);
  const r=rating(), e=1/(1+Math.pow(10,(cur.diff-r)/400)); S(K.rate,Math.round(Math.max(800,Math.min(2900,r+24*((clean?1:0)-e))))); upd(); }
function upd(){ const b=$('plBtn'); if(b) b.textContent='Find the plan · your games ('+dueList().length+' due)'; }

/* ---------- entry points: button beside "Plan quiz" in Calculate; review session ---------- */
function mountButton(){ if($('plBtn')) return true; const row=$('ckxRow'); if(!row) return false;
  const b=document.createElement('button'); b.id='plBtn'; b.textContent='Find the plan · your games'; b.onclick=open; row.appendChild(b); upd(); return true; }
(function tryMount(n){ if(!mountButton()&&n<40) setTimeout(()=>tryMount(n+1),250); })(0);
P.ready.then(()=>{ if(window.srsAddSource) window.srsAddSource({name:'plans',max:20,due:()=>dueList().length,run:()=>{ const d=dueList(); if(!d.length||!X()){ window.srsItemDone&&window.srsItemDone(true); return; } inReview=true; X().open('Find the plan · review'); tok=X().seq(); start(d[0]); }}); });

/* ---------- on-open self-update: new Lichess games -> new positions ---------- */
P.updateLog=J(K.log,[]);
function log(s){ const l=J(K.log,[]); l.unshift(new Date().toISOString().slice(0,16)+' '+s); S(K.log,l.slice(0,30)); P.updateLog=l; }
async function selfUpdate(force){
  const last=J(K.last,0), now=Date.now(); if(!force&&now-last<6*3600e3) return;
  let since=J(K.seen,null); if(!since){ since=Math.max(...[0].concat(base.map(x=>x.date||0))); }
  let txt; try{ const r=await fetch('https://lichess.org/api/games/user/'+USER+'?since='+(since+1)+'&max=60&perfType=classical,rapid&evals=true&accuracy=true&division=true&opening=true',{headers:{Accept:'application/x-ndjson'}});
    if(!r.ok) throw new Error('HTTP '+r.status); txt=await r.text(); }catch(e){ log('Lichess fetch failed: '+e.message); P.updErr=String(e.message); return; }
  S(K.last,now); const games=txt.trim()?txt.trim().split('\n').map(l=>{ try{ return JSON.parse(l); }catch(e){ return null; } }).filter(Boolean):[];
  if(!games.length){ log('no new games'); return; }
  S(K.seen,Math.max(since,...games.map(g=>g.createdAt||0)));
  try{ window.dispatchEvent(new CustomEvent('owngames',{detail:{games}})); }catch(e){}
  let added=0; for(const g of games){ try{ added+=await fromGame(g); }catch(e){ log('game '+g.id+': '+e.message); } }
  log(games.length+' new games, '+added+' new positions'); if(added) merge(); }
P.selfUpdate=selfUpdate;
const evOf=a=>a?(a.mate!==undefined?(a.mate>0?10000-10*a.mate:-10000-10*a.mate):a.eval):null;
async function fromGame(g){
  if(g.variant&&g.variant!=='standard') return 0; const uid=USER.toLowerCase();
  const col=g.players.white.user&&g.players.white.user.id===uid?'w':(g.players.black.user&&g.players.black.user.id===uid?'b':null); if(!col) return 0;
  const sans=(g.moves||'').split(' ').filter(Boolean); const end=g.division&&g.division.end||9999; const sgn=col==='w'?1:-1;
  const fens=[]; const c=new C(); fens.push(c.fen()); for(const s of sans){ c.move(s); fens.push(c.fen()); }
  // evals after each ply (white view): Lichess stored analysis, else built-in Stockfish depth 12 on his moves only
  let ev=null, best={}, pv={}, judged={};
  if(g.analysis&&g.analysis.length){ ev=g.analysis.map(evOf); g.analysis.forEach((a,i)=>{ if(a.best) best[i]=a.best; if(a.variation) pv[i]=a.variation.split(' ').slice(0,10); if(a.judgment) judged[i]=a.judgment.name[0]; }); }
  const cands=[];
  for(let i=14;i<Math.min(sans.length,end,90);i++){ if((i%2===0)!==(col==='w')) continue;
    let pb, pa, bu;
    if(ev){ if(!judged[i]||!best[i]) continue; pb=(i>0?ev[i-1]:20)*sgn; pa=ev[i]*sgn; bu=best[i]; }
    else { const r0=await search(fens[i],12,1); const r1=await search(fens[i+1],12,1); if(!r0||!r0[1]||!r1||!r1[1]) continue;
      pb=PC.cp(r0[1]); pa=-PC.cp(r1[1]); bu=r0[1].pv[0]; pv[i]=null; best[i]=bu; judged[i]=pb-pa>=200?'B':pb-pa>=100?'M':'I'; pv[i]=r0[1].pv.slice(0,10); }
    if(pb===null||pa===null||pb<-300||pb-pa<60) continue;
    const ch2=new C(fens[i]); const pm=ch2.move(sans[i]); const bm=new C(fens[i]).move({from:bu.slice(0,2),to:bu.slice(2,4),promotion:bu[4]||'q'}); if(!bm) continue;
    const forc=m=>!!(m.captured||/[+#]/.test(m.san)||m.promotion);
    let typ=null; if(forc(bm)&&!forc(pm)) typ='forcing'; else if(!forc(bm)&&!forc(pm)&&'MB'.includes(judged[i])&&pb<=600) typ='plan'; if(!typ) continue;
    let pvSan=pv[i]||[]; if(pvSan.length&&/^[a-h][1-8][a-h][1-8]/.test(pvSan[0])){ const c3=new C(fens[i]); const o=[]; for(const u of pvSan){ try{ o.push(c3.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||'q'}).san); }catch(e){ break; } } pvSan=o; }
    cands.push({id:g.id+'_'+i,game:g.id,ply:i,col,fen:fens[i],played:pm.san,best:bm.san,pv:pvSan,pb,pa,loss:pb-pa,j:judged[i],typ,ts:g.createdAt,opening:(g.opening&&g.opening.name)||''}); }
  let n=0; const have=new Set(P.items.map(x=>x.id)); const newi=J(K.newi,[]);
  for(const x of cands){ if(have.has('pl_'+x.id)) continue; const E=await engineFor(x); const r=PC.build(x,E,C); if(r.item){ r.item.auto=1; newi.push(r.item); n++; } }
  if(n) S(K.newi,newi.slice(-400)); return n; }
async function engineFor(x){ const E={s:{},dist:{}}; E.root=await search(x.fen,14,3); const c=new C(x.fen); c.move(x.played); E.played=await search(c.fen(),14,1);
  const b=new C(x.fen); const bm=b.move(x.best); if(!b.inCheck()){ const f=b.fen().split(' '); f[1]=x.col; f[3]='-'; E.threat=await search(f.join(' '),12,1); }
  const L=new C(x.fen); for(let i=0;i<Math.min(9,x.pv.length);i++){ try{ L.move(x.pv[i]); }catch(e){ break; } if(i%2===1&&!L.isGameOver()) E.s[i+1]=await search(L.fen(),14,2); }
  // distractors: one legal move from each other plan type, engine-checked later in build()
  const bu=bm.from+bm.to, pu=(()=>{ const m=new C(x.fen).move(x.played); return m.from+m.to; })(); const used=new Set([PC.cat(x.fen,bu,C).c,PC.cat(x.fen,pu,C).c]); const byc={};
  for(const m of new C(x.fen).moves({verbose:true})){ const u=m.from+m.to+(m.promotion||''); if(u.startsWith(bu)||u.startsWith(pu)||(m.promotion&&m.promotion!=='q')) continue; const k=PC.cat(x.fen,u,C).c; if(used.has(k)) continue; (byc[k]=byc[k]||[]).push(u); }
  let k=0; for(const cc of Object.keys(byc)){ if(k>=4) break; const u=byc[cc][Math.floor(byc[cc].length/2)]; const d=new C(x.fen); d.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]}); if(d.isGameOver()) continue; E.dist[u]=await search(d.fen(),12,1); k++; }
  return E; }
P.ready.then(()=>setTimeout(()=>selfUpdate(false),4000));
})();
