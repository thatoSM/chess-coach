// Game Review core: reads pasted games and labels every move from engine facts. No page code here (tests run it in node).
(function(root){
const RV=root.RV={};
const VAL={p:1,n:3,b:3,r:5,q:9,k:100};
const NAME={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
RV.NAMES=['ThatoSM','Rockyt89','rockyt18'];
RV.ORDER=['brill','great','book','best','excel','good','inacc','mist','miss','blun'];
RV.LABEL={brill:'Brilliant',great:'Great',book:'Book',best:'Best',excel:'Excellent',good:'Good',inacc:'Inaccuracy',mist:'Mistake',miss:'Miss',blun:'Blunder'};

// ---- reading pasted text ----
RV.lichessId=t=>{ const m=/^\s*(?:https?:\/\/)?(?:www\.)?lichess\.org\/(?:game\/export\/)?([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:\/(?:white|black))?(?:[?#]\S*)?\s*$/.exec(t); return m?m[1]:null; };
RV.isChessComLink=t=>/^\s*(?:https?:\/\/)?(?:www\.)?chess\.com\/\S+\s*$/i.test(t);
function parseEval(c){ const m=/\[%eval\s+(#?)(-?\d+(?:\.\d+)?)/.exec(c); if(!m) return null; return m[1]?{cp:null,mate:parseInt(m[2],10)}:{cp:Math.round(parseFloat(m[2])*100),mate:null}; }
// Returns {sans,ucis,fens,startFen,headers,evals (White's view, per position),clocks (per move),result,extra} or {error}.
RV.parse=function(text){
  const bad=msg=>({error:msg});
  let t=String(text||'').replace(/\r/g,'').replace(/[\u200B\uFEFF]/g,'').trim();
  if(!t) return bad('Paste a game first: a PGN, a move list, or a lichess.org link.');
  if(t.length>200000) return bad('That is too long to be one game. Paste a single PGN.');
  const headers={};
  t=t.replace(/^[ \t]*\[([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm,(a,k,v)=>{ if(headers[k]!==undefined) headers.__more=true; else headers[k]=v; return headers.__more?'\u0001':''; });
  const extra=t.indexOf('\u0001')>=0; if(extra) t=t.slice(0,t.indexOf('\u0001'));
  if(headers.Variant&&!/^(standard|from position|chess)$/i.test(headers.Variant)) return bad('Only standard chess can be reviewed (this one is '+headers.Variant+').');
  const startFen=headers.FEN||null;
  let g; if(startFen){ g=new Chess(); if(!g.load(startFen)) return bad('The starting position (FEN) in that PGN is not valid.'); } else g=new Chess();
  const sans=[],ucis=[],fens=[g.fen()],evals=[null],clocks=[];
  let i=0,depth=0,result=headers.Result||null,done=false;
  const n=t.length;
  while(i<n&&!done){
    const ch=t[i];
    if(ch==='{'){ const j=t.indexOf('}',i); if(j<0) return bad('A comment in that PGN starts with { and never closes.');
      if(!depth){ const c=t.slice(i+1,j), e=parseEval(c), k=/\[%clk\s+([\d:.]+)\]/.exec(c); if(e) evals[sans.length]=e; if(k&&sans.length) clocks[sans.length-1]=k[1]; }
      i=j+1; continue; }
    if(ch===';'){ const j=t.indexOf('\n',i); i=j<0?n:j+1; continue; }
    if(ch==='('){ depth++; i++; continue; }
    if(ch===')'){ if(depth) depth--; i++; continue; }
    if(/\s/.test(ch)){ i++; continue; }
    let j=i; while(j<n&&!/[\s{}();]/.test(t[j])) j++;
    let tok=t.slice(i,j); i=j===i?i+1:j;
    if(depth||!tok) continue;
    if(/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(tok)){ result=tok==='½-½'?'1/2-1/2':tok; if(sans.length) done=true; continue; }
    tok=tok.replace(/^\d+\s*\.*/,'').replace(/^\.+/,'');
    if(!tok||/^\$\d+$/.test(tok)||/^[!?+\-=±∓⩲⩱∞□→↑⇆]+$/.test(tok)||/^e\.?p\.?$/i.test(tok)) continue;
    const san=tok.replace(/[!?]+$/,'').replace(/^0-0-0/,'O-O-O').replace(/^0-0/,'O-O');
    const m=g.move(san,{sloppy:true});
    if(!m){ if(!sans.length) return bad('I couldn’t find a game in that text (it starts “'+tok.slice(0,20)+'”). Paste a PGN, a move list like 1. e4 e5 2. Nf3, or a lichess.org link.');
      const no=Math.floor((sans.length+(startFen&&startFen.split(' ')[1]==='b'?1:0))/2)+(startFen?+startFen.split(' ')[5]:1);
      return bad('Move '+no+' “'+tok.slice(0,12)+'” is not legal here, so the text is broken or cut. The moves up to '+sans[sans.length-1]+' read fine.'); }
    sans.push(m.san); ucis.push(m.from+m.to+(m.promotion||'')); fens.push(g.fen()); evals.push(null);
  }
  if(!sans.length) return bad('I couldn’t find any moves in that. Paste a PGN, a move list like 1. e4 e5 2. Nf3, or a lichess.org link.');
  const over=g.in_checkmate()||g.in_stalemate()||g.insufficient_material();
  if(result==='*'&&!over) return bad('That game isn’t finished. Game Review only takes finished games.');
  if(!result||result==='*') result=g.in_checkmate()?(g.turn()==='w'?'0-1':'1-0'):(over?'1/2-1/2':null);
  return {sans,ucis,fens,startFen,headers,evals,clocks,result,extra};
};
// 'w' | 'b' | null when the headers don't name exactly one of my accounts
RV.side=function(h){ const mine=n=>!!n&&RV.NAMES.some(x=>x.toLowerCase()===String(n).trim().toLowerCase()); const w=mine(h.White), b=mine(h.Black); return w===b?null:(w?'w':'b'); };

// ---- sacrifices ----
// What the side to move can win by captures alone, played out until they stop paying, on any square (legal moves only).
function quiet(g,depth,alpha){
  if(depth>6) return 0;
  const caps=g.moves({verbose:true}).filter(m=>m.captured).sort((a,b)=>VAL[b.captured]-VAL[a.captured]||VAL[a.piece]-VAL[b.piece]);
  let best=0;
  for(const m of caps){ const top=VAL[m.captured]+(m.promotion?VAL[m.promotion]-1:0); if(top<=Math.max(best,alpha)) continue;
    g.move(m); const v=top-quiet(g,depth+1,0); g.undo(); if(v>best) best=v; }
  return best;
}
// Most the opponent (to move in g) comes out ahead by starting on one of my pieces (not pawns): {net,sq,piece}
function hanging(g){
  let best={net:0,sq:null,piece:null};
  for(const m of g.moves({verbose:true})){ if(!m.captured||m.captured==='p'||m.captured==='k') continue;
    g.move(m); const v=VAL[m.captured]-quiet(g,1,0); g.undo(); if(v>best.net) best={net:v,sq:m.to,piece:m.captured}; }
  return best;
}
// Material I offer with this move, after the captures finish. null when it is not a real piece sacrifice.
const SAC=new Map();
RV.sacrifice=function(fen,uci){ const k=fen+uci; if(!SAC.has(k)) SAC.set(k,sacrificeOf(fen,uci)); return SAC.get(k); };
function sacrificeOf(fen,uci){
  const g=new Chess(fen), m=g.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]||undefined}); if(!m) return null;
  const got=(m.captured?VAL[m.captured]:0)+(m.promotion?VAL[m.promotion]-1:0);
  const h=hanging(g); if(h.net-got<2) return null;
  // not a sacrifice if every other move would have lost at least as much
  const b=new Chess(fen), all=b.moves({verbose:true});
  const choice=all.some(x=>{ b.move(x); const hh=hanging(b); b.undo(); return hh.net-(x.captured?VAL[x.captured]:0)<h.net-got; });
  return choice?{piece:h.piece,sq:h.sq,net:h.net-got}:null;
}

// ---- win chances ----
const wp=s=>{ const cp=s.mate!=null?(s.mate>0?1000:-1000):Math.max(-1000,Math.min(1000,s.cp||0)); return 50+50*(2/(1+Math.exp(-0.00368208*cp))-1); };
RV.wp=wp;
let BOOK=null;
const hash=s=>{ let x=2166136261; for(let i=0;i<s.length;i++){ x^=s.charCodeAt(i); x=Math.imul(x,16777619); } return (x>>>0).toString(36); };
RV.inBook=fen=>{ if(!BOOK) BOOK=new Set(String(root.RV_BOOK||'').split(' ')); return BOOK.has(hash(fen.split(' ').slice(0,3).join(' '))); };

// R: {fens,ucis,sans,startFen,drillBook, val:[score for the side to move per position], an:[{b,f,s,pv}]}
// Returns per move {cls,loss,w0,w1,sac}
RV.labels=function(R){
  const out=[]; let inBook=true;
  for(let i=0;i<R.sans.length;i++){
    const v0=R.val[i], v1=R.val[i+1], o={cls:'',loss:null,w0:null,w1:null,sac:null}; out.push(o);
    const drill=i<(R.drillBook||0);
    if(v0&&v1){ o.w0=wp(v0); o.w1=100-wp(v1); }
    inBook=drill||(inBook&&!R.startFen&&RV.inBook(R.fens[i+1])&&(o.w0==null||o.w0-o.w1<=5));
    if(inBook){ o.cls='book'; o.loss=0; continue; }
    if(o.w0==null) continue;
    const a=R.an[i]||{}, played=R.ucis[i];
    // Best is the engine's first move, or one it scored exactly the same in the same search. A loss of 0 is not enough:
    // in a lost (or won) position the win-chance curve is flat and every move loses "nothing".
    const isBest=a.b===played||(a.u===played&&!!a.f&&!!a.s&&a.f.cp===a.s.cp&&a.f.mate===a.s.mate)||R.sans[i].includes('#');
    const loss=o.loss=isBest?0:Math.max(0,(o.w0-o.w1)/100);
    const g=new Chess(R.fens[i]), legal=g.moves().length, second=a.s?wp(a.s):null, first=a.f?wp(a.f):null;
    if(loss<=0.02&&o.w1>=45&&legal>1){
      const sac=RV.sacrifice(R.fens[i],played);
      // "clearly winning" second choice: the next best move is already worth about +4 or more
      if(sac&&second!=null&&second<RV.CLEAR){ o.cls='brill'; o.sac=sac; continue; }
    }
    if(isBest&&legal>1&&g.moves({verbose:true}).every(m=>m.from+m.to+(m.promotion||'')!==played||!m.san.includes('#'))&&second!=null&&first-second>=10&&o.w1>=40&&second<RV.CLEAR&&!obvious(R,i)){ o.cls='great'; continue; }
    if(isBest){ o.cls='best'; continue; }
    const prev=out[i-1];
    const missedMate=v0.mate>0&&v0.mate<=3&&!(v1.mate<0||v1.mate===0);
    if(missedMate&&o.w1>=50){ o.cls='miss'; continue; }
    // they slipped, I let them off, and I am no worse than before their slip
    if(prev&&prev.loss>0.10&&loss>0.10&&o.w1>=100-prev.w0-5){ o.cls='miss'; continue; }
    const e=1e-9;
    o.cls=loss<=0.02+e?'excel':loss<=0.05+e?'good':loss<=0.10+e?'inacc':loss<=0.20+e?'mist':'blun';
  }
  return out;
};
RV.CLEAR=84; // win chance (%) of the second-best move from which the game was "already won" anyway
// taking a more valuable piece, or taking straight back: the eye finds those, so they are not "Great"
function obvious(R,i){ const u=R.ucis[i], g=new Chess(R.fens[i]), from=g.get(u.slice(0,2)), to=g.get(u.slice(2,4)); if(!to) return false;
  if(VAL[to.type]>VAL[from.type]) return true;
  if(!i) return false; const p=R.ucis[i-1]; return u.slice(2,4)===p.slice(2,4)&&!!new Chess(R.fens[i-1]).get(p.slice(2,4)); }

// ---- accuracy ----
// Fitted to the 51 of my games that carry Chess.com's own accuracy (Aug 2026 to Jan 2027), using this app's evals.
// One list item per move of one side: d = win chance given away (0-100), w = win chance before the move, best = engine's choice or book.
RV.moveList=function(lab,fens,side,keep){ const L=[]; lab.forEach((o,i)=>{ if(o.loss==null||fens[i].split(' ')[1]!==side||(keep&&!keep(i))) return;
  L.push({i,d:o.loss*100,w:o.w0==null?50:o.w0,best:o.loss===0||o.cls==='best'||o.cls==='great'||o.cls==='brill'||o.cls==='book'}); }); return L; };
RV.features=function(L){
  const n=L.length, acc=(d,k)=>Math.max(0,Math.min(100,103.1668*Math.exp(-k*d)-3.1669)), mean=f=>L.reduce((a,m)=>a+f(m),0)/n;
  const und=m=>0.1+1-Math.abs(m.w-50)/50; let uw=0, us=0; L.forEach(m=>{ uw+=und(m); us+=und(m)*acc(m.d,0.04354); });
  return [mean(m=>acc(m.d,0.015)), mean(m=>acc(m.d,0.04354)), mean(m=>acc(m.d,0.12)), us/uw, 100*mean(m=>m.best?1:0), 100*mean(m=>m.d>10?1:0), 100*mean(m=>m.d>20?1:0), n/Math.max(1,mean(m=>1/Math.max(5,acc(m.d,0.04354))))/n]; };
RV.MODEL={"w":[1.20826,0,0.79069,0.53661,-0.11343,0,0,0],"b":-144.005}; /*MODEL*/
RV.score=function(L){ if(!L.length) return null; const x=RV.features(L), M=RV.MODEL; if(!M) return Math.round(x[1]);
  let y=M.b; for(let k=0;k<x.length;k++) y+=M.w[k]*x[k]; return Math.round(Math.max(0,Math.min(100,y))*10)/10; };
RV.accuracy=function(lab,fens,side,keep){ return RV.score(RV.moveList(lab,fens,side,keep)); };
// under 15 full moves there is too little to judge: the figure is shown as rough
RV.rough=n=>n<29;

// ---- which positions deserve a deeper look ----
RV.sharp=function(R,lab){
  const s=new Set();
  lab.forEach((o,i)=>{ if(o.cls==='book'||o.loss==null) return;
    let deep=o.loss>0.035||o.cls==='great'||o.cls==='miss';
    const a=R.an[i]; if(!deep&&a&&a.f&&a.s&&wp(a.f)-wp(a.s)>=7&&a.b===R.ucis[i]) deep=true;
    if(!deep&&o.loss<=0.06&&RV.sacrifice(R.fens[i],R.ucis[i])) deep=true;
    if(deep){ s.add(i); s.add(i+1); } });
  return [...s].sort((a,b)=>a-b);
};

// ---- one plain sentence per move ----
function moveOf(fen,uci){ if(!uci) return null; const g=new Chess(fen); return g.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]||undefined}); }
RV.san=(fen,uci)=>{ const m=moveOf(fen,uci); return m?m.san:null; };
function replyFact(fen,uci){ const m=moveOf(fen,uci); if(!m) return ''; if(m.san.includes('#')) return m.san+', which is mate';
  if(m.captured) return m.san+', taking the '+NAME[m.captured]; if(m.san.includes('+')) return m.san+', with check';
  const g=new Chess(fen); g.move(m); const p=g.fen().split(' '); p[1]=p[1]==='w'?'b':'w'; p[3]='-';
  const t=new Chess(); if(t.load(p.join(' '))){ const hit=t.moves({verbose:true}).filter(x=>x.from===m.to&&x.captured&&VAL[x.captured]>VAL[x.piece]); if(hit.length) return m.san+', attacking the '+NAME[hit[0].captured]; }
  return m.san; }
RV.sentence=function(R,lab,i){
  const o=lab[i], m=moveOf(R.fens[i],R.ucis[i]); if(!m) return '';
  const me=m.color==='w'?'White':'Black', them=m.color==='w'?'Black':'White';
  const a=R.an[i]||{}, best=a.b&&a.b!==R.ucis[i]?RV.san(R.fens[i],a.b):null;
  const after=R.an[i+1]||{}, v1=R.val[i+1], mates=m.san.includes('#');
  const what=m.captured?'takes the '+NAME[m.captured]:m.san.startsWith('O-O')?'castles':m.promotion?'makes a new '+NAME[m.promotion]:'moves the '+NAME[m.piece]+' to '+m.to;
  if(mates) return me+' '+what+' and it is checkmate.';
  if(o.cls==='book') return 'A known opening move: '+me+' '+what+'.';
  if(o.cls==='brill') return me+' offers the '+NAME[o.sac.piece]+' on '+o.sac.sq+', and it works.';
  if(o.cls==='great'){ const s=a.s&&a.s.mate!=null&&a.s.mate<0?'walks into mate':'drops about '+Math.round(wp(a.f)-wp(a.s))+'% of the winning chances'; return 'The only good move: anything else '+s+'.'; }
  if(v1&&new Chess(R.fens[i+1]).in_draw()&&o.loss<=0.02) return me+' '+what+' and the game is drawn.';
  if(o.cls==='best') return (best?'As strong as the engine’s choice: ':'The engine’s first choice: ')+me+' '+what+(m.san.includes('+')?' with check':'')+'.';
  if(o.cls==='excel'||o.cls==='good') return me+' '+what+'; '+(best?best+' was slightly better.':'a sound move.');
  const reply=after.b?replyFact(R.fens[i+1],after.b):'';
  const mateNow=v1&&v1.mate>0, hadMate=R.val[i]&&R.val[i].mate>0;
  if(o.cls==='miss') return hadMate?me+' missed a forced mate'+(best?' starting with '+best:'')+'.':'A missed chance: '+them+' had just slipped'+(best?', and '+best+' would have punished it.':'.');
  if(mateNow) return 'This lets '+them+' force mate in '+v1.mate+(reply?', starting '+reply:'')+(best?'; '+best+' was needed.':'.');
  if(hadMate) return 'This lets the forced mate slip'+(best?'; '+best+' kept it.':'.');
  return (reply?'Now '+them+' has '+reply:'This gives '+them+' the better of it')+(best?'; '+best+' was better.':'.');
};
// ---- the engine run: a quick pass over every position, then a deeper look at the sharp ones ----
// time spent on each move in ms, from the [%clk] comments and the TimeControl increment; nothing where the game has no clocks
RV.times=function(P){ const tc=/^(\d+)(?:\+(\d+))?$/.exec(String((P.headers||{}).TimeControl||'').trim()), out=[]; if(!tc) return out;
  const base=+tc[1], inc=+(tc[2]||0), secs=c=>c.split(':').reduce((a,x)=>a*60+ +x,0);
  (P.clocks||[]).forEach((c,i)=>{ if(c==null) return; const first=i<2, prev=first?base:(P.clocks[i-2]!=null?secs(P.clocks[i-2]):null); if(prev==null) return;
    const now=secs(c); if(first&&now===base){ out[i]=0; return; } // lichess does not run the clock on the first move
    const t=prev-now+inc; if(t>-0.5) out[i]=Math.max(0,Math.round(t*1000)); });
  return out; };
RV.timeText=function(ms){ if(ms==null) return ''; const s=ms/1000; if(s<59.95) return s.toFixed(1)+'s'; const t=Math.round(s); return Math.floor(t/60)+':'+String(t%60).padStart(2,'0'); };

RV.terminal=function(fen){ const g=new Chess(fen); if(g.in_checkmate()) return {cp:null,mate:0}; if(g.in_stalemate()||g.insufficient_material()||g.in_draw()) return {cp:0,mate:null}; return null; };
// opts: {go(fen,{depth,multipv,ms}), quick, quickPgn, deep, pgn:[White's view or null], reps:bool[] positions drawn by repetition, onQuick(R), onProgress(phase,done,total), stop()}
RV.analyse=async function(R,opts){
  const n=R.fens.length, stm=(e,i)=>e&&R.fens[i].split(' ')[1]==='b'?{cp:e.cp==null?null:-e.cp,mate:e.mate==null?null:-e.mate}:e;
  R.val=R.val||[]; R.an=R.an||[];
  const fixed=i=>RV.terminal(R.fens[i])||(opts.reps&&opts.reps[i]?{cp:0,mate:null}:null);
  const look=async(i,depth,ms)=>{ const r=await opts.go(R.fens[i],{elo:null,depth,ms,multipv:2});
    const s=r.second; R.an[i]={b:r.best,f:{cp:r.cp,mate:r.mate},s:s?{cp:s.cp,mate:s.mate}:null,u:s&&s.pv?s.pv[0]:null,pv:(r.pv||[]).slice(0,8),d:r.depth||depth}; R.val[i]=R.an[i].f; };
  for(let i=0;i<n;i++){ if(opts.stop&&opts.stop()) return null;
    const T=fixed(i), P=opts.pgn&&opts.pgn[i]?stm(opts.pgn[i],i):null;
    if(T){ R.val[i]=T; R.an[i]={b:null,f:T,s:null,pv:[],d:99}; }
    else { await look(i,P?opts.quickPgn:opts.quick,opts.quickMs); if(P){ R.val[i]=P; R.an[i].d=0; } }
    if(opts.onProgress) opts.onProgress('quick',i+1,n); }
  if(opts.onQuick) opts.onQuick(R);
  const seen=new Set();
  for(let round=0;round<2;round++){
    const todo=RV.sharp(R,RV.labels(R)).filter(i=>!seen.has(i)&&!fixed(i));
    for(let k=0;k<todo.length;k++){ if(opts.stop&&opts.stop()) return null; seen.add(todo[k]); await look(todo[k],opts.deep,opts.deepMs);
      if(opts.onProgress) opts.onProgress('deep',k+1,todo.length); }
  }
  return R;
};
})(typeof window!=='undefined'?window:globalThis);
