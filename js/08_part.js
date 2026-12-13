
// v159 (21 Nov 2026): core18.json loader (why-blocks, Eval line first, Watch-for cards, Ideas lines). Added by the final build.
(function(){
  if(typeof GR==='undefined'||typeof PRE==='undefined'||!PRE.P) return;
  fetch('core18.json').then(r=>{ if(!r.ok) throw new Error('core18 '+r.status); return r.json(); }).then(C=>{
    const nodes=(rep,pos)=>{ const k=PRE.P[pos]; const g=GR[rep]; const n=g&&g[k]; return n&&n.user?n:null; };
    (C.SPW||[]).forEach(([rep,pos,t])=>{ const n=nodes(rep,pos); if(!n) return;
      const i=t.indexOf('\n'); const first=i<0?t:t.slice(0,i); let ev='', rest=t;
      if(/^Eval after /.test(first)){ ev=first; rest=i<0?'':t.slice(i+1); }
      n.note=(ev?ev+'\n':'')+(n.note?n.note+'\n\n':'')+rest; });
    (C.WF||[]).forEach(([rep,pos,t])=>{ const n=nodes(rep,pos); if(!n) return; n.note=(n.note?n.note+'\n\n':'')+'Watch for:\n'+t; });
    window.ckdIC=C.IC||[]; (C.IC||[]).forEach(r=>{ const k=PRE.P[r[0]]; const txt=[r[2],r[4],r[6]].filter(Boolean).join('\n'); if(!txt) return;
      for(const rep in GR){ const n=GR[rep][k]; if(n&&n.user&&n.note&&!/\nIdeas:/.test(n.note)) n.note+='\n\nIdeas:\n'+txt; } });
    (C.CALC||[]).forEach(c=>{ try{ if(typeof CALC!=='undefined'&&!CALC.some(x=>x.id===c.id)) CALC.push(c); }catch(e){} }); try{ BL_=null; }catch(e){}
    window.core18Ready=true; if(window.brilFill) brilFill();
  }).catch(e=>{ if(window.brilFill) brilFill(); window.core18Ready='failed'; console.warn('core18.json not loaded',e&&e.message); });
})();
