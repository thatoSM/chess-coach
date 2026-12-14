/* Openings picker layout: ONE list, grouped by colour then opening. Layout only, no data change.
   Wraps buildPicker(): the original builds the same rows (same checkboxes, handlers, dots); we only move them. */
(function(){
  if(typeof buildPicker!=='function'||typeof PHEADS==='undefined') return;
  var OPS=[
   ['b','Caro-Kann',['su_caro_adv','su_caro_adv_tr','su_caro_exc','su_caro_exc_tr','su_caro_main','su_caro_main_tr','su_caro_two'],['e4']],
   ['b','Kan Sicilian and anti-Sicilians',['su_kan','su_kan_tr'],['kan']],
   ['b','Nimzo-Indian and Queen’s Indian (1.d4 e6 2.c4)',['su_e6d','su_e6d_tr'],['nimzo']],
   ['b','Black vs 1.d4 systems (London, Colle, Torre…)',[],['d4sys']],
   ['b','Black vs English / Réti / other first moves',['su_e6c','su_e6c_tr'],['other']],
   ['w','Ruy Lopez',['su_ruy','su_ruy_tr'],['wruy']],
   ['w','Scotch',['su_scotch','su_scotch_tr'],[]],
   ['w','vs 1...e5, other 2nd moves (Petroff…)',['su_petroff_w'],['we5oth']],
   ['w','Queen’s Gambit',['su_qg','su_qg_tr','su_qg_ind'],['wd4']],
   ['w','French Advance',['su_french','su_french_tr','w_french'],[]],
   ['w','Alapin (vs Sicilian)',['su_alapin','su_alapin_tr','w_alapin'],[]],
   ['w','vs Caro-Kann (Advance, h4)',['su_caro_w','su_caro_w_tr','w_caro'],[]],
   ['w','vs Pirc / Modern (150 Attack)',['su_pirc_w','su_pirc_w_tr','w_pirc'],[]],
   ['w','vs Scandinavian',['su_scandi_q','su_scandi_q_tr','su_scandi_n','su_scandi_n_tr','w_scandi'],[]],
   ['w','Other defences and shots from the full tree',['w_misc','su_old_t0'],[]]
  ];
  var byLine={};
  OPS.forEach(function(o,i){ o[2].forEach(function(id){ byLine[id]=i; }); });
  var byHead={};
  OPS.forEach(function(o,i){ o[3].forEach(function(h){ byHead[h]=i; }); });
  var CSS='#picker .colsec{border-top:2px solid var(--brass);margin-top:14px}#picker .colsec:first-child{margin-top:0}'
   +'#picker .colsec>summary{font-size:17px;padding:12px 0}'
   +'#picker .opgrp{margin-left:4px;border-top:1px solid var(--line)}#picker .opgrp>summary{font-size:15px}'
   +'#picker .opsub{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin:8px 0 4px}'
   +'#picker .opsub:first-child{margin-top:0}';
  var st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
  var orig=buildPicker;
  var open=(function(){ try{ return JSON.parse(localStorage.getItem('ckd-pkopen2'))||{}; }catch(e){ return {}; } })();
  function saveOpen(){ try{ localStorage.setItem('ckd-pkopen2',JSON.stringify(open)); }catch(e){} }
  function mk(cls,key,title,count,dflt){
    var d=document.createElement('details'); d.className='pgrp '+cls; d.open=(key in open)?open[key]:dflt;
    var s=document.createElement('summary'); s.innerHTML='<span class="pgt">'+title+'</span><span class="pgn">'+count+'</span>'; d.appendChild(s);
    d.addEventListener('toggle',function(){ open[key]=d.open; saveOpen(); });
    return d;
  }
  function regroup(){
    var root=document.getElementById('picker'); if(!root) return;
    var labs=[].slice.call(root.querySelectorAll('label.opt')), ls=[];
    PHEADS.forEach(function(p){ LINES.filter(function(l){ return headOf(l)===p[0]; }).forEach(function(l){ ls.push(l); }); });
    if(labs.length!==ls.length||!labs.length){ console.warn('oplay: row mismatch, keeping original layout'); return; }
    var sel=function(l){ return selected.has(l.id); };
    var colour={b:[],w:[],d:[]}; var groups=OPS.map(function(){ return {set:[],trap:[],rest:[]}; });
    var dropped=[], unmapped={b:[],w:[]};
    ls.forEach(function(l,i){
      var lab=labs[i], h=headOf(l);
      if(h==='dropped'){ dropped.push([l,lab]); return; }
      var oi=(l.id in byLine)?byLine[l.id]:byHead[h];
      if(oi==null){ unmapped[colOf(l.id)==='w'?'w':'b'].push([l,lab]); return; }
      var g=groups[oi]; (/^su_/.test(l.id)&&!/_tr$|_t0$/.test(l.id)?g.set:(/_tr$|_t0$/.test(l.id)?g.trap:g.rest)).push([l,lab]);
    });
    var addCard=function(parent,key,title,g){
      var all=g.set.concat(g.trap,g.rest); if(!all.length) return;
      var nSel=all.filter(function(x){ return sel(x[0]); }).length;
      var d=mk('opgrp','o_'+key,title,all.length+' group'+(all.length===1?'':'s')+(nSel?' · <b>'+nSel+' ticked</b>':''),false);
      var sec=function(label,arr){ if(!arr.length) return; var h=document.createElement('div'); h.className='opsub'; h.textContent=label; d.appendChild(h); var b=document.createElement('div'); b.className='opts'; arr.forEach(function(x){ b.appendChild(x[1]); }); d.appendChild(b); };
      var multi=[g.set,g.trap,g.rest].filter(function(a){ return a.length; }).length>1;
      if(multi){ sec('Your setup',g.set); sec('Trap lines (shots and brilliant moves)',g.trap); sec('All other lines',g.rest); }
      else { var b=document.createElement('div'); b.className='opts'; all.forEach(function(x){ b.appendChild(x[1]); }); d.appendChild(b); }
      parent.appendChild(d);
    };
    var nroot=document.createDocumentFragment();
    [['b','You play Black'],['w','You play White']].forEach(function(c){
      var idx=[]; OPS.forEach(function(o,i){ if(o[0]===c[0]&&(groups[i].set.length+groups[i].trap.length+groups[i].rest.length)) idx.push(i); });
      var extra=unmapped[c[0]]; var nOp=idx.length+(extra.length?1:0); if(!nOp) return;
      var n=0,ns=0; idx.forEach(function(i){ var a=groups[i].set.concat(groups[i].trap,groups[i].rest); n+=a.length; ns+=a.filter(function(x){return sel(x[0]);}).length; });
      extra.forEach(function(x){ n++; if(sel(x[0])) ns++; });
      var sec=mk('colsec','c_'+c[0],c[1],nOp+' opening'+(nOp===1?'':'s')+' · '+n+' groups'+(ns?' · <b>'+ns+' ticked</b>':''),true);
      idx.forEach(function(i){ addCard(sec,i,OPS[i][1],groups[i]); });
      if(extra.length) addCard(sec,'x'+c[0],'Other lines',{set:[],trap:[],rest:extra});
      nroot.appendChild(sec);
    });
    if(dropped.length){
      var nd=dropped.filter(function(x){return sel(x[0]);}).length;
      var d=mk('colsec','c_dropped','Dropped openings (not in your repertoire)',dropped.length+' groups'+(nd?' · <b>'+nd+' ticked</b>':''),false);
      var b=document.createElement('div'); b.className='opts'; dropped.forEach(function(x){ b.appendChild(x[1]); }); d.appendChild(b); nroot.appendChild(d);
    }
    root.innerHTML=''; root.appendChild(nroot);
  }
  window.buildPicker=function(){ var r=orig.apply(this,arguments); try{ regroup(); }catch(e){ console.warn('oplay',e); } return r; };
  try{ window.buildPicker(); }catch(e){}
})();
