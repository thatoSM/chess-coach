
(function(){
 function nav(){ var n=document.querySelector('nav.modes'); if(n) document.documentElement.style.setProperty('--navh',(n.offsetHeight)+'px'); }
 nav(); window.addEventListener('resize',nav);
 [['mOpen','status','tip','why'],['mCalc','cStatus',null,'cWhy'],['mPlans','ksStatus',null,'ksWhy'],['mScan','scStatus',null,'scWhy']].forEach(function(c){
  var root=document.getElementById(c[0]); if(!root) return; var card=root.querySelector('.card'); if(!card) return;
  var st=document.getElementById(c[1]); if(!st) return;
  var p=document.createElement('div'); p.className='mvpanel'; p.id='mvp_'+c[0];
  card.insertBefore(p,card.firstChild);
  p.appendChild(st); if(c[2]&&document.getElementById(c[2])) p.appendChild(document.getElementById(c[2]));
  var w=document.getElementById(c[3]); if(w) p.appendChild(w);
  var b=document.createElement('button'); b.type='button'; b.className='mvmore'; b.textContent='more'; p.appendChild(b);
  b.onclick=function(){ if(w){ w.classList.toggle('open'); b.textContent=w.classList.contains('open')?'less':'more'; } };
  function chk(){ if(!w) return; p.classList.toggle('hasmore', w.scrollHeight>w.clientHeight+4 || w.classList.contains('open')); }
  new MutationObserver(chk).observe(p,{subtree:true,childList:true,characterData:true,attributes:true});
 });
})();
