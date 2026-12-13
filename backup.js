// Progress backup: Export / Import progress as a JSON file (all ckd-* keys in this browser).
// Works on the GitHub Pages copy (plain download) and on claude.ai (downloads capability).
(function(){
  var PFX=/^ckd/;
  function today(){ var d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
  function collect(){ var o={}; try{ for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(PFX.test(k)) o[k]=localStorage.getItem(k); } }catch(e){} return o; }
  function say(t){ var e=document.getElementById('bkMsg'); if(e){ e.textContent=t; clearTimeout(say.t); say.t=setTimeout(function(){ e.textContent=''; },6000); } }
  async function exp(){
    var data=collect(), n=Object.keys(data).length;
    var txt=JSON.stringify({app:'chess-drill-progress',v:1,saved:new Date().toISOString(),keys:n,data:data});
    var fn='chess-drill-progress-'+today()+'.json';
    try{
      if(window.claude&&claude.use){ var d=await claude.use('downloads'); if(d){ await d.save({filename:fn,data:txt}); say('Exported '+n+' items'); return; } }
    }catch(e){ say('Export cancelled'); return; }
    try{ var b=new Blob([txt],{type:'application/json'}), a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=fn; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },1000); say('Exported '+n+' items'); }
    catch(e){ say('Export failed: '+e.message); }
  }
  function ask(text,yes){
    var w=document.createElement('div'); w.id='bkAsk';
    w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px';
    var c=document.createElement('div'); c.style.cssText='background:var(--panel,#fff);color:var(--ink,#000);max-width:420px;padding:16px;border-radius:10px;font:15px/1.45 sans-serif';
    var p=document.createElement('p'); p.textContent=text; p.style.margin='0 0 12px';
    var b1=document.createElement('button'); b1.textContent='Replace my progress'; b1.className='primary';
    var b2=document.createElement('button'); b2.textContent='Cancel'; b2.style.marginLeft='8px';
    b1.onclick=function(){ w.remove(); yes(); }; b2.onclick=function(){ w.remove(); say('Import cancelled'); };
    c.appendChild(p); c.appendChild(b1); c.appendChild(b2); w.appendChild(c); document.body.appendChild(w);
  }
  function imp(file){
    var r=new FileReader();
    r.onload=function(){
      var j; try{ j=JSON.parse(r.result); }catch(e){ say('Not a progress file'); return; }
      if(!j||j.app!=='chess-drill-progress'||!j.data||typeof j.data!=='object'){ say('Not a progress file'); return; }
      var ks=Object.keys(j.data).filter(function(k){ return PFX.test(k)&&typeof j.data[k]==='string'; });
      ask('Import '+ks.length+' saved items from '+(j.saved||'?').slice(0,10)+'? This replaces the progress in this browser.',function(){
        try{
          Object.keys(collect()).forEach(function(k){ if(k!=='ckd-synct') localStorage.removeItem(k); });
          var now=Date.now(), t={}; ks.forEach(function(k){ if(k!=='ckd-synct'){ localStorage.setItem(k,j.data[k]); t[k]=now; } });
          localStorage.setItem('ckd-synct',JSON.stringify(t));
          if(window.cloudDirty) ks.forEach(function(k){ try{ cloudDirty(k); }catch(e){} });
          say('Imported '+ks.length+' items, reloading…'); setTimeout(function(){ location.reload(); },window.cloudDirty?2500:600);
        }catch(e){ say('Import failed: '+e.message); }
      });
    };
    r.readAsText(file);
  }
  function mount(){
    if(document.getElementById('bkExp')) return;
    var host=document.getElementById('syncSt'); var par=host?host.parentNode:document.body;
    var box=document.createElement('span'); box.id='bkBox'; box.style.cssText='display:inline-flex;gap:4px;align-items:center;margin-left:6px';
    var e=document.createElement('button'); e.id='bkExp'; e.textContent='Export progress'; e.className='small'; e.title='Save all your drill progress to a JSON file';
    var i=document.createElement('button'); i.id='bkImp'; i.textContent='Import progress'; i.className='small'; i.title='Load progress from a JSON file you exported';
    var f=document.createElement('input'); f.type='file'; f.accept='.json,application/json'; f.hidden=true; f.id='bkFile';
    var m=document.createElement('span'); m.id='bkMsg'; m.className='small';
    e.onclick=exp; i.onclick=function(){ f.value=''; f.click(); }; f.onchange=function(){ if(f.files&&f.files[0]) imp(f.files[0]); };
    box.appendChild(e); box.appendChild(i); box.appendChild(f); box.appendChild(m);
    if(host&&host.nextSibling) par.insertBefore(box,host.nextSibling); else par.appendChild(box);
  }
  window.ckdBackup={collect:collect,exp:exp,imp:imp};
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',mount); else mount();
})();
