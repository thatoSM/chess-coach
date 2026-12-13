/* plancore: find-the-plan item builder. Same code in node (build) and browser (on-open update). Needs chess.js `Chess`. */
(function(root){
'use strict';
const VAL={p:1,n:3,b:3,r:5,q:9,k:0};
const PN={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
function cp(e){ if(!e) return null; return e.t==='mate'? (e.v>0?10000-10*e.v:-10000-10*e.v) : e.v; }
function wing(sq){ const f=sq.charCodeAt(0)-97; return f<=2?'queenside':f>=5?'kingside':'centre'; }
function mat(ch,col){ let s=0; ch.board().forEach(r=>r.forEach(p=>{ if(p) s+=(p.color===col?1:-1)*VAL[p.type]; })); return s; }
function mv(ch,uci){ try{ return ch.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]||'q'}); }catch(e){ return null; } }
function sanOf(fen,uci,C){ const ch=new C(fen); const m=mv(ch,uci); return m?m.san:null; }
function uciOf(fen,san,C){ const ch=new C(fen); try{ const m=ch.move(san); return m.from+m.to+(m.promotion||''); }catch(e){ return null; } }
function fileOpen(ch,file,col){ let own=0,opp=0; for(let r=1;r<=8;r++){ const p=ch.get(file+r); if(p&&p.type==='p'){ if(p.color===col) own++; else opp++; } } return own?null:(opp?'half-open':'open'); }
/* plan category of a move. ctx: {mate:bool, pv:[uci] line starting with this move, punish:{sq} opponent threat target} */
function cat(fen,uci,C,ctx){
  ctx=ctx||{}; const ch=new C(fen), col=ch.turn(); const m=mv(ch,uci); if(!m) return null;
  const pc=PN[m.piece];
  if(ctx.mate) return {c:'mate',t:'Go for mate: forcing checks against the king'};
  if(m.promotion) return {c:'promo',t:'Push the passed pawn through to promote'};
  // material swing along the line (up to 6 plies)
  let gain=0; if(ctx.pv&&ctx.pv.length){ const c2=new C(fen), m0=mat(c2,col); for(const u of ctx.pv.slice(0,6)){ if(!mv(c2,u)) break; } gain=mat(c2,col)-m0; }
  if(/[+#]/.test(m.san)) return gain>=2?{c:'checkwin',t:'Forcing checks that win material'}:{c:'check',t:'Attack the king with checks'};
  if(m.captured) return gain>=2?{c:'capwin',t:'Cash in: a capture sequence that wins material'}:{c:'trade',t:'Trade pieces now'};
  if(ctx.threat) return {c:'threat',t:'Quiet '+pc+' move that sets up a threat they must answer'};
  if(ctx.punish&&ctx.defends) return {c:'defend',t:'Defend first: stop their threat against '+ctx.punish};
  if(m.flags.includes('k')||m.flags.includes('q')) return {c:'castle',t:'Castle: king safety, connect the rooks'};
  if(m.piece==='p'){ const t=m.to, f=t.charCodeAt(0), r=+t[1], dir=col==='w'?1:-1;
    const hits=[f-1,f+1].some(ff=>{ if(ff<97||ff>104) return false; const p=ch.get(String.fromCharCode(ff)+(r+dir)); return p&&p.type==='p'&&p.color!==col; });
    return hits?{c:'break',t:'Pawn break on the '+wing(t)+' to open lines'}:{c:'pawn',t:'Pawn push on the '+wing(t)+' to gain space'}; }
  if(m.piece==='k') return {c:'king',t:'Improve the king'};
  if(m.piece==='r'){ const o=fileOpen(ch,m.to[0],col); if(o&&m.from[0]!==m.to[0]) return {c:'rookfile',t:'Put a rook on the '+o+' '+m.to[0]+'-file'}; }
  const back=(col==='w'?1:-1)*(+m.to[1]-+m.from[1])<0;
  if(back) return {c:'regroup',t:'Pull the '+pc+' back and regroup'};
  return {c:'improve',t:'Improve the '+pc+': bring it to the '+wing(m.to)};
}
function sanLine(fen,ucis,C,n){ const ch=new C(fen); const out=[]; for(const u of ucis.slice(0,n)){ const no=ch.moveNumber(), w=ch.turn()==='w'; const m=mv(ch,u); if(!m) break; out.push((w?no+'.':(out.length?'':no+'...'))+m.san); } return out.join(' '); }
function fmt(c){ if(Math.abs(c)>=9000) return c>0?'mate':'getting mated'; return (c>=0?'+':'')+(c/100).toFixed(1); }
/* Build one item.
 g: {id, game, ply, col, fen, played(san), best(san), pv:[san], pb, pa (his side cp, Lichess), j, my, op, ts, opening}
 E: {root, played, threat, s:{2:..,4:..}, dist:{uci:resultAfterMove}} engine results (side-to-move cp) */
function build(g,E,C){
  const fen=g.fen, ch=new C(fen), col=ch.turn();
  const bestU=uciOf(fen,g.best,C), playU=uciOf(fen,g.played,C); if(!bestU||!playU) return {err:'illegal'};
  // Lichess line in uci
  const pvU=[]; { const c2=new C(fen); for(const s of g.pv){ try{ const m=c2.move(s); pvU.push(m.from+m.to+(m.promotion||'')); }catch(e){ break; } } }
  if(pvU[0]!==bestU) pvU.splice(0,pvU.length,bestU,...((E.root&&E.root[1]&&E.root[1].pv[0]===bestU)?E.root[1].pv.slice(1):[]));
  const R=E.root||{}, rb=cp(R[1]);
  const mateLine=R[1]&&R[1].t==='mate'&&R[1].v>0&&R[1].pv[0]===bestU;
  // opponent's punishment of the played move
  const P=E.played&&E.played[1]; let punish=null, punishSan=null;
  if(P&&P.pv&&P.pv.length){ const c2=new C(fen); mv(c2,playU); const f2=c2.fen(); punishSan=sanOf(f2,P.pv[0],C); const m=mv(new C(f2),P.pv[0]); if(m&&(m.captured||/[+#]/.test(m.san))) punish=m.captured?('your '+PN[m.captured]+' on '+m.to):'your king'; }
  // threat of the best move (null move then his best)
  let threat=false; const T=E.threat&&E.threat[1];
  if(T&&T.pv&&T.pv.length&&rb!==null){ const tv=cp(T); const c3=new C(fen); mv(c3,bestU); const f3=c3.fen().split(' '); f3[1]=col; f3[3]='-'; const tf=f3.join(' '); const tm=mv(new C(tf),T.pv[0]); if(tm&&(tm.captured||/[+#]/.test(tm.san))&&tv-rb>=250) threat=true; }
  const bestCat=cat(fen,bestU,C,{mate:mateLine,pv:pvU,threat,punish,defends:!!punish&&!threat});
  const playCat=cat(fen,playU,C,{pv:[playU].concat(P?P.pv:[])});
  if(!bestCat||!playCat) return {err:'cat'};
  // moves that also solve the position (within 0.30 of best) -> their categories are also right
  const okU=[bestU], okCats=new Set([bestCat.c]);
  for(const k of ['1','2','3']){ const e=R[k]; if(e&&e.pv[0]!==bestU&&e.pv[0]!==playU&&rb!==null&&rb-cp(e)<=30){ okU.push(e.pv[0]); const cc=cat(fen,e.pv[0],C,{pv:e.pv}); if(cc) okCats.add(cc.c); } }
  if(okCats.has(playCat.c)&&playCat.t===bestCat.t) return {err:'same-plan'};
  const opts=[{t:bestCat.t,ok:true,c:bestCat.c}];
  if(playCat.t!==bestCat.t) opts.push({t:playCat.t,ok:false,c:playCat.c,yours:true,san:g.played});
  // distractors: engine-checked worse moves of other categories
  for(const [u,res] of Object.entries(E.dist||{})){ if(opts.length>=4) break; const v=res&&res[1]?-cp(res[1]):null; if(v===null||rb===null||rb-v<80) continue;
    const cc=cat(fen,u,C,{pv:[u].concat(res[1].pv)}); if(!cc||okCats.has(cc.c)||opts.some(o=>o.t===cc.t)) continue; opts.push({t:cc.t,ok:false,c:cc.c,san:sanOf(fen,u,C),loss:rb-v}); }
  if(opts.length<3) return {err:'few-options'};
  // play-it steps: his moves on the Lichess line, accepted = line move + engine top-2 within 0.30
  const steps=[]; { const c2=new C(fen); for(let i=0;i<pvU.length;i+=2){ const here=c2.fen(); const acc=new Set([pvU[i]]);
      const S=i===0?R:(E.s&&E.s[i]); if(S&&S[1]){ const b0=cp(S[1]); acc.add(S[1].pv[0]); if(S[2]&&b0-cp(S[2])<=30&&!(i===0&&!okU.includes(S[2].pv[0]))) acc.add(S[2].pv[0]); }
      if(i===0) okU.forEach(u=>acc.add(u)); else if(!S) break;
      const st={acc:[...acc].map(u=>sanOf(here,u,C)).filter(Boolean),main:sanOf(here,pvU[i],C)};
      if(!mv(c2,pvU[i])) break; if(pvU[i+1]){ st.reply=sanOf(c2.fen(),pvU[i+1],C); if(!mv(c2,pvU[i+1])) { steps.push(st); break; } } steps.push(st); if(c2.isGameOver()) break; } }
  if(!steps.length) return {err:'nosteps'};
  // difficulty estimate (drill rating scale): quiet answers and longer lines are harder
  const quiet=!['check','checkwin','capwin','trade','mate','promo'].includes(bestCat.c);
  const diff=Math.round(Math.min(2500,1350+(quiet?250:0)+(threat?100:0)+Math.max(0,steps.length-1)*120+(Math.abs(g.pb)<150?120:0)));
  const you=col==='w'?'White':'Black', no=Math.floor(g.ply/2)+1;
  const line=sanLine(fen,pvU,C,8);
  let why=g.best+': '+bestCat.t.toLowerCase()+'. Line: '+line+' ('+fmt(rb!==null?rb:g.pb)+' for you, Stockfish d16 / Lichess).';
  why+=' You played '+g.played+' ('+playCat.t.toLowerCase()+')'+(punishSan?' and they had '+punishSan+(punish?', hitting '+punish:''):'')+': '+fmt(g.pa)+' for you.';
  if(okU.length>1) why+=' Also fine: '+okU.slice(1).map(u=>sanOf(fen,u,C)).join(', ')+'.';
  const forcing=g.typ==='forcing';
  return {item:{id:'pl_'+g.id,src:'own',game:g.game,ply:g.ply,date:g.ts,opening:g.opening,fen,orient:col,typ:g.typ,
    tag:(forcing?'Leak #1 · forcing move missed':'Missed plan')+' · your game '+g.game+', move '+no,
    q:'You are '+you+'. Your game, move '+no+'. Pick the plan, then play it.',
    opts, steps, why, best:g.best, played:g.played, ev:rb, loss:g.loss, diff, leak:forcing?1:null}};
}
const api={cat,build,cp,sanLine,uciOf,sanOf};
if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.PlanCore=api;
})(typeof window!=='undefined'?window:this);
