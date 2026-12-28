
// Stored numbers: E25 (same source as the old text label) first, then PRE.EV = [P index, cp from side to move, ...].
// Shown in Openings, Calculate/Endgames once finished, Spar review. Hidden while anything is live.
(function(){
  const EVK={}; const A=PRE.EV||[]; for(let i=0;i<A.length;i+=2) EVK[PRE.P[A[i]]]=A[i+1];
  const bd=document.getElementById('board'); if(!bd) return;
  const wrapB=document.createElement('div'); wrapB.className='bwrap'; wrapB.id='bWrap';
  bd.parentNode.insertBefore(wrapB,bd); wrapB.appendChild(bd);
  wrapB.insertAdjacentHTML('beforeend','<div class="evbar off" id="evBar" aria-label="Evaluation"><i id="evFill"></i><span id="evNum"></span></div>');
  const bar=document.getElementById('evBar'), fill=document.getElementById('evFill'), num=document.getElementById('evNum');
  window.evBarState={shown:false,txt:'',cp:null,src:''};
  const bottom=()=>{ const c=bd.children[56]; return c&&c.dataset.sq&&c.dataset.sq[1]==='1'?'w':'b'; };
  const k4=f=>f.split(' ').slice(0,4).join(' ');
  function fromStm(v,stm,me){ const s=stm===me?1:-1; if(Math.abs(v)>=90000){ const n=100000-Math.abs(v); return {mate:(v>0?1:-1)*s*n}; } return {cp:v*s}; }
  function lookup(fen,me){ let v=null; try{ const e=E25[key(fen)]; if(e) v=e.c; }catch(x){} if(v==null) v=EVK[k4(fen)]; return v==null?null:fromStm(v,fen.split(' ')[1],me); }
  let EVE=null, busy=false, want=null, last=null, cache={};
  function engine(fen,me,cb){ if(cache[fen]!=null){ cb(fromStm(cache[fen].v,fen.split(' ')[1],me),'d'+cache[fen].d); return; }
    want={fen,me,cb}; if(!busy) run(); }
  function run(){ if(!want) return; const {fen,me,cb}=want; want=null; busy=true;
    if(!EVE) EVE=mkEngine();
    EVE.go(fen,{elo:null,depth:18,ms:3000}).then(r=>{ busy=false;
      if(r){ const v=r.mate!=null?(r.mate===0?0:(r.mate>0?100000-r.mate:-(100000+r.mate))):(r.cp||0); cache[fen]={v,d:r.depth||0}; if(!want) cb(fromStm(v,fen.split(' ')[1],me),'d'+(r.depth||0)); }
      run(); }).catch(()=>{ busy=false; num.textContent='?'; }); }
  function txtOf(o){ if(o.mate!=null) return o.mate===0?'#':'M'+Math.abs(o.mate); const a=Math.round(Math.abs(o.cp)/10)/10; return (o.cp>=0?'+':'−')+(a>=10?Math.round(a):a.toFixed(1)); }
  function draw(o,src,me){ bar.classList.remove('off');
    const share=o.mate!=null?(o.mate>0?100:(o.mate<0?0:50)):Math.round(50+50*(2/(1+Math.exp(-0.00368208*Math.max(-1500,Math.min(1500,o.cp))))-1));
    const good=o.mate!=null?o.mate>0:o.cp>=0, eq=o.mate==null&&Math.abs(o.cp)<25;
    bar.classList.toggle('mew',me==='w'); bar.classList.toggle('meb',me==='b'); bar.classList.toggle('down',!good);
    fill.style.height=share+'%';
    num.innerHTML=txtOf(o)+(eq?'<small>≈ equal</small>':'')+(src&&src[0]==='d'?'<small>'+src+'</small>':'');
    bar.title=(eq?'≈ equal ':'')+txtOf(o)+' for '+(me==='w'?'White':'Black')+' (you, bottom)'+(src?' · '+(src[0]==='d'?'browser Stockfish depth '+src.slice(1):src):'');
    window.evBarState={shown:true,txt:txtOf(o),cp:o.mate!=null?null:o.cp,mate:o.mate==null?null:o.mate,src:src||''}; }
  function hide(){ bar.classList.add('off'); want=null; last=null; window.evBarState={shown:false,txt:'',cp:null,src:''}; }
  function noteCp(){ try{ if(typeof whyPly==='undefined'||whyPly===null||whyPly!==game.history().length-1) return null;
      const t=document.getElementById('whyText').innerText; const mm=/([+\-−]?\d+\.\d+)\s+(for you|against you)/.exec(t); if(!mm) return null;
      let v=Math.round(parseFloat(mm[1].replace('−','-'))*100); if(mm[2]==='against you') v=-Math.abs(v); return v; }catch(e){ return null; } }
  function update(){
    const live=document.body.classList.contains('live');
    if(typeof mode==='undefined'||live||!bd.querySelector('.pc')){ hide(); return; }
    let fen=null, me=bottom(), o=null, src='';
    if(mode==='open'){ if(typeof game==='undefined'||!game){ hide(); return; } fen=game.fen(); me=(typeof UC!=='undefined'?UC:me);
      o=lookup(fen,me); src='Stockfish 17.1 d22';
      const nc=noteCp(); if(nc!=null){ o={cp:nc}; src='Stockfish 17.1 d22 (same as the note)'; }
      if(!o){ try{ const h=game.history(); if(h.length&&typeof ACC!=='undefined'){ const g2=new Chess(); h.slice(0,-1).forEach(m=>g2.move(m)); const a=ACC[k4(g2.fen())], san=h[h.length-1];
          if(a&&a[san]&&a[san].cp!=null){ o=fromStm(-a[san].cp,fen.split(' ')[1],me); src='Stockfish 17.1 d22 / Lichess cloud'; } } }catch(e){} }
    } else if(mode==='calc'||mode==='eg'){ const P=PV[mode]; if(!P||!P.game||!P.done||P.play){ hide(); return; } fen=P.game.fen(); o=lookup(fen,me); src='Stockfish 17.1 d22'; }
    else if(mode==='spar'){ if(sp.state==='play'||!sp.rev||!sp.revFens||!sp.revFens.length){ hide(); return; }
      fen=sp.view&&sp.view.game?sp.view.game.fen():sp.revFens[0]; const s=window.spEvalNow&&window.spEvalNow(); if(s){ const k=sp.orient===sp.rev.col?1:-1; o=s.mate!=null?{mate:s.mate*k}:{cp:s.cp*k}; src=s.d&&s.d<99?'d'+s.d:''; } else return hide(); }
    else if(mode==='setup'){ const f=(typeof suFen==='function')?suFen():''; if(!f){ hide(); return; } fen=f; o=lookup(fen,me); src='Stockfish 17.1 d22'; }
    else { hide(); return; }
    const g=new Chess(fen);
    if(g.in_checkmate()){ const lost=g.turn()===me; draw({mate:0,cp:null},'',me); fill.style.height=lost?'0%':'100%'; bar.classList.toggle('down',lost); num.innerHTML='#'; return; }
    if(g.in_draw()||g.in_stalemate()){ draw({cp:0},'',me); num.innerHTML='½'; return; }
    if(o){ last=fen; draw(o,src,me); return; }
    if(last!==fen){ last=fen; num.innerHTML='<small>…</small>'; bar.classList.remove('off'); }
    engine(fen,me,(r,s)=>{ if(last===fen) draw(r,s,me); });
  }
  window.evBarUpdate=update;
  let q=0; const kick=()=>{ if(!q) q=requestAnimationFrame(()=>{ q=0; update(); }); };
  new MutationObserver(kick).observe(bd,{childList:true,subtree:true});
  new MutationObserver(kick).observe(document.body,{attributes:true,attributeFilter:['class']});
  const wt=document.getElementById('whyText'); if(wt) new MutationObserver(kick).observe(wt,{childList:true,characterData:true,subtree:true});
  update();
})();
