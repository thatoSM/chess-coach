/* T1 (final build, thread 1): one Openings drill finished.
   (a) TOP-2 ACCEPTED: the engine's two best moves (stored d22 / cloud comparison list in each note) are never a miss,
       if the 2nd is within 0.30 of the best. Not at brilliant-move stops (there only the shot counts).
       A top-2 move that is not the setup move gets the same yellow "Playable, but the setup move here is X" panel (req 25).
   (b) OPENINGS FROZEN: no new opening lines get added after this build (window.OPENINGS_FROZEN). New-game positions go to
       review as positions, never as new tree lines.
   (c) SPACED REPETITION: "Review due" button in the Openings drill. A 10-15 minute session (target 12) of ONLY
       due items from saved progress: missed moves due on their spacing first (ckd-pmv), then lines due for review or spot
       check (ckd-mastery var: records), most common first. Same board, same controls, same move panel; auto-advance.
   Uses only stored data and the page's own records. No network, no Claude. */
(function(){
  'use strict';
  if(typeof attempt!=='function'||typeof finish!=='function'||typeof pickTarget!=='function'||typeof ACC!=='object'||typeof GR!=='object') return;
  window.OPENINGS_FROZEN=true;
  const T1=window.T1={top2:0,top2pos:0,top2skipBril:0,err:null};

  // ---------- (a) top-2 accepted ----------
  // note format: "WHY I PREFER ...X (...):\n...X +0.17 (the book move): ...\n...Y, 0.08 worse: ...\n...Z, about the same: ..."
  const RX_BOOK=/^(?:\d+\.+)?(?:\.\.\.)?([KQRBNa-hO][A-Za-z0-9+#=\-]*)\s+[+\-−]?\d+\.\d+\s+\(the book move\)/;
  const RX_ALT=/^(?:\d+\.+)?(?:\.\.\.)?([KQRBNa-hO][A-Za-z0-9+#=\-]*),\s+(about the same|(\d+\.\d+)\s+(worse|better))/;
  function top2Of(note){
    if(!note||note.indexOf('WHY I PREFER')<0) return null;
    const body=note.slice(note.indexOf('WHY I PREFER')).split('\n').slice(1);
    const L=[]; for(const ln of body){ const s=ln.trim(); let m=RX_BOOK.exec(s); if(m){ L.push([m[1],0]); continue; }
      m=RX_ALT.exec(s); if(m){ const d=m[2]==='about the same'?0:(m[4]==='worse'?+m[3]:-m[3]); L.push([m[1],d]); continue; }
      if(L.length&&/^Picked because/.test(s)) break; }
    if(L.length<2) return null;
    L.sort((a,b)=>a[1]-b[1]); const best=L[0][1];
    return L.slice(0,2).filter(x=>x[1]-best<=0.30+1e-9).map(x=>({san:x[0],d:Math.round((x[1]-best)*100)}));
  }
  const TOP2={}; // key -> [san,...] extra accepted (positions that have no ACC entry)
  T1.ready=false; T1.src=0;
  function addFrom(rep,k,note){ try{ const GG=GR[rep]; const n=GG&&GG[k]; if(!n||!n.user) return;
      const t=top2Of(note); if(!t) return; T1.src++;
      if(n.fl===2){ if(t.some(x=>x.san!==n.user)) T1.top2skipBril++; return; }
      let added=0;
      for(const x of t){ if(x.san===n.user) continue;
        if(ACC[k]){ if(!ACC[k][x.san]){ ACC[k][x.san]={cp:null,rep:'',top2:1}; added++; } }
        else { (TOP2[k]=TOP2[k]||[]); if(!TOP2[k].includes(x.san)){ TOP2[k].push(x.san); added++; } } }
      if(added){ T1.top2+=added; T1.top2pos++; } }catch(e){ T1.err=String(e); } }
  // 1) notes already on the page (if any carry the list)  2) the stored comparison lists in core18.json (SPW), fetched here (browser-cached)
  try{ for(const rp in GR){ const GG=GR[rp]; for(const k in GG){ const n=GG[k]; if(n&&n.note&&n.note.indexOf('WHY I PREFER')>=0) addFrom(rp,k,n.note); } } }catch(e){ T1.err=String(e); }
  try{ if(typeof fetch==='function'&&typeof PRE!=='undefined'&&PRE.P){ fetch('core18.json').then(r=>{ if(!r.ok) throw new Error('core18 '+r.status); return r.json(); }).then(C=>{
      (C.SPW||[]).forEach(([rep,pos,txt])=>{ addFrom(rep,PRE.P[pos],txt); }); T1.ready=true; })
    .catch(e=>{ T1.err=(T1.err||'')+' core18:'+e; T1.ready=true; }); } else T1.ready=true; }catch(e){ T1.err=String(e); T1.ready=true; }
  window.T1TOP2=TOP2;
  if(typeof nearOf==='function'){ const nO=nearOf; nearOf=function(kb,pos3,san){ const r=nO(kb,pos3,san); if(r) return r; return (TOP2[kb]&&TOP2[kb].includes(san))?{cp:null,top2:1}:null; }; }

  // ---------- (c) spaced repetition review ----------
  const TARGET_MS=12*60000, HARD_MS=15*60000;
  const S=window.SRS={on:false,t0:0,n:0,clean:0,pend:null,tk:-1,tm:null,startDue:0,done:{},left:0};
  const fmt=ms=>{ const s=Math.max(0,Math.round(ms/1000)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
  function dueMoves(){ try{ return owedList().filter(k=>pRank(k)<=2&&lineFor(k)); }catch(e){ return []; } }
  function dueLines(){ const out=[];
    for(const L of LINES){ const vs=VARS[L.id]||[]; for(const v of vs){ const m=mast['var:'+v.id]; if(!m) continue; const r=mRank('var:'+v.id); if(r<=2&&!S.done[v.id]) out.push([r,v.w||0,L.id,v]); } }
    out.sort((a,b)=>(a[0]-b[0])||(b[1]-a[1])); return out; }
  function dueCount(){ const seen=new Set(); let n=0; for(const x of (S.sources||[])){ try{ n+=x.due()||0; }catch(e){} } for(const L of LINES){ for(const v of (VARS[L.id]||[])){ if(seen.has(v.id)) continue; seen.add(v.id); if(mast['var:'+v.id]&&mRank('var:'+v.id)<=2) n++; } } return n+dueMoves().length; }
  window.srsDueCount=dueCount;
  const pt=pickTarget;
  pickTarget=function(ids){ if(S.on&&S.pend){ window.suForce=S.pend.v; return S.pend.id; } return pt(ids); };
  function tag(){ const el=document.getElementById('status'); if(!el||!S.on) return;
    const x=el.querySelector('.srsTag'); if(x) x.remove();
    const s=document.createElement('div'); s.className='small srsTag';
    s.textContent='Review: '+fmt(Date.now()-S.t0)+' of 12 min · '+S.n+' done ('+S.clean+' clean) · '+S.left+' due left';
    el.appendChild(s); }
  function end(why){ S.on=false; S.pend=null; clearTimeout(S.tm); const mins=Math.max(1,Math.round((Date.now()-S.t0)/60000));
    const left=dueCount();
    setStatus('<b>Review done</b> ('+why+'): '+S.n+' item'+(S.n===1?'':'s')+' in '+mins+' min, '+S.clean+' clean.'+(left?' '+left+' still due: they come first in your next review.':' Nothing else is due today.')+'<br><span class="small">Misses come back tomorrow, then after 3 and 7 days. Clean items go to their next gap.</span>','good');
    $('startBtn').textContent='New line'; $('startBtn').dataset.miss=''; srsBtn(); }
  function next(){
    if(!S.on) return; clearTimeout(S.tm);
    const el=Date.now()-S.t0;
    if(el>=TARGET_MS) return end('12 minutes up');
    const mv=dueMoves(), ln=dueLines(); const src=S.sources.filter(x=>{ try{ return !S.srcDone[x.name]&&x.due()>0; }catch(e){ return false; } });
    S.left=mv.length+ln.length+src.reduce((a,x)=>{ try{ return a+x.due(); }catch(e){ return a; } },0);
    if(!S.left) return end('everything due is done');
    if(mv.length||ln.length){ if(mode!=='open') return end('left the Openings tab'); }
    if(mv.length){ S.pend=null; S.kind='move'; missStart(); }
    else if(ln.length){ const [,,id,v]=ln[0]; S.done[v.id]=1; S.pend={id:id,v:v}; S.kind='line'; start(false); S.pend=null; }
    else { const x=src[0]; S.kind='src'; S.srcN[x.name]=(S.srcN[x.name]||0)+1; if(S.srcN[x.name]>=(x.max||20)) S.srcDone[x.name]=1; try{ x.run(); }catch(e){ S.srcDone[x.name]=1; return next(); } }
    S.tk=runTok; tag(); }
  // Other trainers (endgames from his games, find-the-plan, new-game mistakes) join the same review:
  // SRS.addSource({name, due:()=>count, run:()=>{start one due item; when it ends call srsItemDone(clean)}, max})
  S.sources=[]; S.srcDone={}; S.srcN={};
  window.srsAddSource=x=>{ if(x&&x.name&&typeof x.due==='function'&&typeof x.run==='function') S.sources.push(x); };
  window.srsItemDone=clean=>{ if(S.on&&S.kind==='src') after(!!clean); };
  function after(clean){ if(!S.on) return; S.n++; if(clean) S.clean++;
    try{ if(typeof autoCancel==='function') autoCancel(); }catch(e){}
    tag(); const tk=runTok; const wait=clean?1400:4500; // a miss stays on screen long enough to read (req 23b)
    if(Date.now()-S.t0>=HARD_MS) return end('15 minutes');
    S.tm=setTimeout(()=>{ if(S.on&&tk===runTok&&mode==='open') next(); },wait); }
  const fi=finish; finish=function(){ const was=S.on&&S.kind==='line'; fi.apply(this,arguments); if(was) after(mistakes===0&&!usedHint); };
  const md=missDone; missDone=function(clean){ const was=S.on&&S.kind==='move'; md.apply(this,arguments); if(was) after(clean); };
  function srsStart(){ if(S.on){ end('stopped'); return; }
    const n=dueCount(); if(!n){ setStatus('Nothing is due for review. Missed moves come back the next day, then after 3 and 7 days; play normal lines meanwhile.',''); return; }
    Object.assign(S,{on:true,t0:Date.now(),n:0,clean:0,done:{},srcDone:{},srcN:{},startDue:n}); srsBtn(); next(); }
  window.srsStart=srsStart;
  function srsBtn(){ const b=document.getElementById('srsBtn'); if(!b) return; if(S.on){ b.textContent='Stop review'; return; }
    const n=dueCount(); b.textContent='Review due ('+n+') · 12 min'; b.disabled=!n; b.title=n?'Only what is due from your saved progress: missed moves first, then lines due again. Ends at about 12 minutes.':'Nothing due now'; }
  window.srsBtn=srsBtn;
  try{ const mb=document.getElementById('missBtn'); if(mb&&!document.getElementById('srsBtn')){ const b=document.createElement('button'); b.id='srsBtn'; b.type='button'; b.className=mb.className; b.addEventListener('click',srsStart); mb.parentNode.insertBefore(b,mb); srsBtn(); }
    const pmc=pickerMissCount; pickerMissCount=function(){ pmc.apply(this,arguments); if(!S.on) srsBtn(); }; }catch(e){ T1.err=(T1.err||'')+' btn:'+e; }
  // any manual Start / New line / tab switch ends the review quietly
  try{ const sb=document.getElementById('startBtn'); if(sb) sb.addEventListener('click',()=>{ if(S.on) { S.on=false; S.pend=null; clearTimeout(S.tm); srsBtn(); } },true); }catch(e){}
})();
