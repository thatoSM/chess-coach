
// v114: material count (every tab, read off the board as drawn) + Stockfish eval (Openings only, your perspective)
(function(){
  const VAL={'♛':9,'♜':5,'♝':3,'♞':3,'♟':1}, ORD='♛♜♝♞♟';
  const bd=document.getElementById('board');
  bd.insertAdjacentHTML('afterend','<div class="mstrip" id="mStrip" aria-live="off"><span id="mMat"></span><span class="ev" id="mEv" hidden><span id="mEvT"></span><span class="evm" title="Your colour = your share"><i id="mEvB"></i></span></span></div>');
  const me=()=>{ const c=bd.children[56]; return c&&c.dataset.sq&&c.dataset.sq[1]==='1'?'w':'b'; };
  function updMat(){
    const cnt={w:{},b:{}};
    bd.querySelectorAll('.pc').forEach(p=>{ const col=p.classList.contains('w')?'w':'b'; const f=p.querySelector('.fill'); const g=f?f.textContent[0]:''; if(VAL[g]) cnt[col][g]=(cnt[col][g]||0)+1; });
    const you=me(), opp=you==='w'?'b':'w'; let up='',down='',d=0;
    for(const g of ORD){ const x=(cnt[you][g]||0)-(cnt[opp][g]||0); d+=x*VAL[g]; if(x>0) up+=g.repeat(x); else if(x<0) down+=g.repeat(-x); }
    const el=document.getElementById('mMat');
    if(!bd.querySelector('.pc')){ el.textContent=''; }
    else el.innerHTML='Material: '+(d===0?'<b>even</b>':'<b>'+(d>0?'+':'−')+Math.abs(d)+' '+(d>0?'for you':'against you')+'</b>')
      +(up?' <span title="Extra pieces you have">yours <span class="mx">'+up+'</span></span>':'')+(down?' <span title="Extra pieces they have">theirs <span class="mx">'+down+'</span></span>':'');
    const ev=document.getElementById('mEv'); const on=(typeof mode!=='undefined'&&mode==='open'&&typeof game!=='undefined'&&game);
    ev.hidden=!on; /* v184: text eval label shown again (Openings only) */ if(on){ try{ const f=game.fen(), col=UC, e=E25[key(f)]; if(e){ evLast25=e.c; show({best:1,cp:e.c,depth:0,_e:1},f,col); } else if(evLast25!=null){ const stm=f.split(' ')[1]; show({best:1,cp:stm===col?evLast25:-evLast25,depth:0,_e:1},f,col); } else document.getElementById('mEvT').innerHTML=''; }catch(e){} }
  }
  // eval: own engine (separate from Spar's), only the newest position is searched
  let EVE=null, busy=false, want=null, cur=null, shown=null;
  function evReq(fen,col){ if(typeof E25!=='undefined'&&typeof mode!=='undefined'&&mode==='open'){ const e=E25[key(fen)]; if(e){ want=null; shown=fen; evLast25=e.c; show({best:1,cp:e.c,depth:0,_e:1},fen,col); return; } if(evLast25!=null){ want=null; shown=fen; const stm=fen.split(' ')[1]; show({best:1,cp:stm===col?evLast25:-evLast25,depth:0,_e:1},fen,col); return; } }
 if(fen===cur){ want=null; return; } if(!busy&&fen===shown) return; want={fen,col}; if(!busy) run(); }
  function show(r,fen,col){
    const t=document.getElementById('mEvT'), b=document.getElementById('mEvB');
    const stm=fen.split(' ')[1], sgn=(stm===col)?1:-1;
    let txt,share;
    if(!r||(!r.best&&r.mate==null&&!r.cp)){ txt='Eval: game over'; share=50; }
    else if(r.mate!=null){ const m=r.mate*sgn; txt=r.mate===0?'Eval: mate on board':'Eval: <b>mate in '+Math.abs(m)+' '+(m>0?'for you':'against you')+'</b>'; share=(m>0||(r.mate===0&&stm!==col))?100:0; }
    else { let cp=(r.cp||0)*sgn, src=r.depth?'d'+r.depth:'';
      // same position as the drill note just shown? use the note's depth-22 number so the two never disagree
      try{ if(r._e){ src='Stockfish 17.1 d22'; } else if(typeof whyPly!=='undefined'&&whyPly!==null&&whyPly===game.history().length-1&&game.fen()===fen){ const t=document.getElementById('whyText').innerText; const mm=/([+\-\u2212]?\d+\.\d)\s+(for you|against you)/.exec(t); if(mm){ let v=Math.round(parseFloat(mm[1].replace('\u2212','-'))*100); if(mm[2]==='against you') v=-Math.abs(v); cp=v; src='d22, same as the note'; } } }catch(e){}
      const eq=Math.abs(cp)<25;
      txt='Eval: <b>'+(eq?'\u2248 equal ':'')+(cp>=0?'+':'\u2212')+(Math.abs(cp)/100).toFixed(1)+(eq?'':' '+(cp>=0?'for you':'against you'))+'</b>'; r={depth:0,_src:src};
      share=Math.round(50+50*(2/(1+Math.exp(-0.00368208*cp))-1)); }
    b.style.background=col==='w'?'#f4f4f0':'#2b2b2b'; b.parentNode.style.background=col==='w'?'#2b2b2b':'#f4f4f0';
    t.innerHTML=txt+(r&&r._src?' <span class="small">'+r._src+'</span>':(r&&r.depth?' <span class="small">d'+r.depth+'</span>':'')); b.style.width=share+'%';
  }
  function run(){
    if(!want) return; const {fen,col}=want; want=null; cur=fen; busy=true;
    document.getElementById('mEvT').innerHTML='Eval: <span class="small">thinking…</span>';
    if(!EVE) EVE=mkEngine();
    EVE.go(fen,{elo:null,depth:18,ms:2500}).then(r=>{ busy=false; cur=null; if(!want){ shown=fen; show(r,fen,col); } run(); })
      .catch(()=>{ busy=false; cur=null; document.getElementById('mEvT').textContent='Eval: engine unavailable'; });
  }
  let q=0; new MutationObserver(()=>{ if(!q) q=requestAnimationFrame(()=>{ q=0; updMat(); }); }).observe(bd,{childList:true,subtree:true});
  updMat();
})();
