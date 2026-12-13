
/* Game mode: hide everything but board + task + clock while a position is live */
(function(){
  const $=id=>document.getElementById(id), root=document.documentElement;
  const get=(k,d)=>{ try{ const v=localStorage.getItem(k); return v==null?d:v; }catch(e){ return d; } };
  const put=(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} };
  // Lichess brown board by default; button switches back to the blue one
  let board=get('ckd-board','brown');
  const paint=()=>{ if(board==='brown') root.setAttribute('data-board','brown'); else root.removeAttribute('data-board'); const b=$('boardBtn'); if(b) b.textContent='Board: '+(board==='brown'?'brown':'blue'); };
  paint(); const bb=$('boardBtn'); if(bb) bb.addEventListener('click',()=>{ board=board==='brown'?'blue':'brown'; put('ckd-board',board); paint(); });
  // the clock lives at the top of the side panel
  const side=document.querySelector('.side'); const clk=document.createElement('div'); clk.id='liveClk';
  clk.innerHTML='<b>0:00</b><span></span>'; if(side) side.prepend(clk);
  const LIMIT={blind:120,calc:120,scan:60};               // soft limits in seconds; endgames count up
  let key=null, t0=0, frozen=null;
  const fmt=t=>{ const n=Math.abs(Math.round(t)); return (t<0?'+':'')+Math.floor(n/60)+':'+String(n%60).padStart(2,'0'); };
  function state(){
    try{
      if(mode==='calc'&&PV.calc.cur) return {k:'c'+PV.calc.cur.id, live:!PV.calc.done, lim:LIMIT[calcKind==='blind'?'blind':'calc'], lab:calcKind==='blind'?'Blind':'Calculate'};
      if(mode==='scan'&&sc.cur) return {k:'s'+sc.cur.id, live:!sc.done, lim:LIMIT.scan, lab:'Scan'};
      if(mode==='eg'&&PV.eg.cur) return {k:'e'+PV.eg.cur.id, live:!PV.eg.done, lim:0, lab:'Endgame'};
      if(mode==='spar'&&sp.state==='play') return {k:'spar', live:true, lim:-1};
    }catch(e){}
    return null;
  }
  function tick(){
    const st=state(); const live=!!(st&&st.live);
    document.body.classList.toggle('live',live);
    document.body.classList.toggle('timed',!!st&&st.lim>=0);
    if(!st||st.lim<0){ key=null; return; }
    if(st.k!==key){ key=st.k; t0=performance.now(); frozen=null; }
    const el=(performance.now()-t0)/1000;
    if(!st.live&&frozen===null) frozen=el; if(st.live&&frozen!==null){ t0=performance.now()-frozen*1000; frozen=null; }
    const used=frozen!==null?frozen:el;
    const b=clk.querySelector('b'), sp_=clk.querySelector('span');
    if(st.lim>0){ const left=st.lim-used; b.textContent=left>=0?fmt(left):fmt(left);
      clk.classList.toggle('low',left<20&&left>=0); clk.classList.toggle('over',left<0);
      sp_.textContent=frozen!==null?st.lab+' · took '+fmt(used).replace('+',''):(left<0?st.lab+' · over time — still solve it':st.lab+' · '+Math.round(st.lim/60)+' min');
    } else { b.textContent=fmt(used).replace('+',''); clk.classList.remove('low','over'); sp_.textContent=st.lab+(frozen!==null?' · done':' · no limit'); }
    clk.classList.toggle('stop',frozen!==null);
  }
  setInterval(tick,250); tick();
})();
