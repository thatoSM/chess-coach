// Maia (CSSLab/maia-chess, GPL-3.0) move model in plain JavaScript: reads the lc0 weight file and runs the policy head. No search.
(function(root){
'use strict';
function fields(b){ const out=[]; let i=0; const v=()=>{ let x=0,s=1,c; do{ c=b[i++]; x+=(c&127)*s; s*=128; }while(c&128); return x; };
  while(i<b.length){ const k=v(), f=Math.floor(k/8), w=k%8; let val;
    if(w===0) val=v(); else if(w===2){ const n=v(); val=b.subarray(i,i+n); i+=n; } else if(w===5){ val=b.subarray(i,i+4); i+=4; } else if(w===1){ val=b.subarray(i,i+8); i+=8; } else break;
    out.push([f,val]); }
  return out; }
const one=(m,f)=>{ const x=m.find(a=>a[0]===f); return x?x[1]:null; };
const f32=u=>new DataView(u.buffer,u.byteOffset,4).getFloat32(0,true);
function layer(b){ if(!b) return null; const m=fields(b), lo=m.some(a=>a[0]===1)?f32(one(m,1)):0, hi=m.some(a=>a[0]===2)?f32(one(m,2)):0, p=one(m,3)||new Uint8Array(0);
  const out=new Float32Array(p.length/2), r=(hi-lo)/65535; for(let i=0;i<out.length;i++) out[i]=lo+r*(p[2*i]|(p[2*i+1]<<8)); return out; }
function conv(b){ const m=fields(b); const c={w:layer(one(m,1)),b:layer(one(m,2)),mean:layer(one(m,3)),std:layer(one(m,4)),gamma:layer(one(m,5)),beta:layer(one(m,6))}; return c; }
// fold batch norm into one scale and shift per output channel
function prep(c,inC,k){ const out=c.w.length/(inC*k*k), w=Float32Array.from(c.w), bias=new Float32Array(out);
  for(let o=0;o<out;o++){ let b=c.b&&c.b.length?c.b[o]:0, s=1, t=0;
    if(c.mean&&c.mean.length){ const g=c.gamma&&c.gamma.length?c.gamma[o]:1, be=c.beta&&c.beta.length?c.beta[o]:0; s=g/Math.sqrt(c.std[o]+1e-5); t=be-c.mean[o]*s; }
    bias[o]=b*s+t; const n=inC*k*k; for(let i=0;i<n;i++) w[o*n+i]*=s; }
  return {w,bias,out,inC,k}; }
function run(c,x){ const {w,bias,out,inC,k}=c, y=new Float32Array(out*64);
  for(let o=0;o<out;o++){ const yo=o*64; for(let s=0;s<64;s++) y[yo+s]=bias[o];
    for(let i=0;i<inC;i++){ const xi=i*64, wi=(o*inC+i)*k*k;
      let any=false; for(let s=0;s<64;s++) if(x[xi+s]!==0){ any=true; break; } if(!any) continue;
      if(k===1){ const a=w[wi]; for(let s=0;s<64;s++) y[yo+s]+=a*x[xi+s]; continue; }
      for(let dr=-1;dr<=1;dr++) for(let df=-1;df<=1;df++){ const a=w[wi+(dr+1)*3+(df+1)];
        const r0=dr<0?1:0, r1=dr>0?7:8, f0=df<0?1:0, f1=df>0?7:8;
        for(let r=r0;r<r1;r++){ const yb=yo+r*8, xb=xi+(r+dr)*8+df; for(let f=f0;f<f1;f++) y[yb+f]+=a*x[xb+f]; } } } }
  return y; }
const relu=a=>{ for(let i=0;i<a.length;i++) if(a[i]<0) a[i]=0; return a; };
function fc(w,b,x){ const n=b.length, m=x.length, y=new Float32Array(n); for(let o=0;o<n;o++){ let s=b[o]; const row=o*m; for(let i=0;i<m;i++) s+=w[row+i]*x[i]; y[o]=s; } return y; }

// where each move sits in the 80 output planes: 56 queen planes, 8 knight, then promotions
const PLANE=(()=>{ const P=new Map(), DQ=[[0,1],[1,1],[1,0],[1,-1],[0,-1],[-1,-1],[-1,0],[-1,1]], DN=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
  const name=(f,r)=>'abcdefgh'[f]+(r+1), put=(pl,f,r,d,n,pr)=>{ const tf=f+d[0]*n, tr=r+d[1]*n; if(tf>=0&&tf<8&&tr>=0&&tr<8) P.set(name(f,r)+name(tf,tr)+pr,pl*64+r*8+f); };
  let pl=0;
  for(const d of DQ){ for(let n=1;n<8;n++){ for(let r=0;r<8;r++) for(let f=0;f<8;f++) put(pl,f,r,d,n,''); pl++; } }
  for(const d of DN){ for(let r=0;r<8;r++) for(let f=0;f<8;f++) put(pl,f,r,d,1,''); pl++; }
  for(const d of [[-1,1],[0,1],[1,1]]) for(const pr of 'rbq'){ for(let f=0;f<8;f++) put(pl,f,6,d,1,pr); pl++; }
  return P; })();

function load(bytes){
  const net=fields(bytes), W=fields(one(net,10));
  const input=prep(conv(one(W,1)),112,3), C=input.out;
  // move-count plane: the training code scales it by 1/99
  for(let o=0;o<C;o++) for(let i=0;i<9;i++) input.w[(o*112+109)*9+i]/=99;
  const blocks=W.filter(a=>a[0]===2).map(a=>{ const m=fields(a[1]), se=one(m,3);
    const S=se?fields(se):null;
    return {a:prep(conv(one(m,1)),C,3),b:prep(conv(one(m,2)),C,3),se:S?{w1:layer(one(S,1)),b1:layer(one(S,2)),w2:layer(one(S,3)),b2:layer(one(S,4))}:null}; });
  // convolution policy head: 64->64 with batch norm, then 64->80 planes
  const pol1=prep(conv(one(W,11)),C,3), pol=prep(conv(one(W,3)),C,3);
  return {input,blocks,pol1,pol,C}; }

// fens: positions of the game so far, oldest first; the last one is the position to move in
function planes(fens){
  const x=new Float32Array(112*64), now=fens[fens.length-1].split(' '), us=now[1];
  const reps=[]; { const seen={}; fens.forEach((f,i)=>{ const k=f.split(' ').slice(0,3).join(' '); reps[i]=seen[k]?1:0; seen[k]=1; }); }
  const start=fens[0].startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq');
  for(let h=0;h<8;h++){ let i=fens.length-1-h; if(i<0){ if(start) break; i=0; }
    const rows=fens[i].split(' ')[0].split('/');
    for(let r=0;r<8;r++){ const rank=7-r; let f=0; for(const ch of rows[r]){ if(ch>='1'&&ch<='8'){ f+=+ch; continue; }
      const white=ch===ch.toUpperCase(), mine=(white?'w':'b')===us, p='pnbrqk'.indexOf(ch.toLowerCase()), rr=us==='w'?rank:7-rank;
      x[(h*13+(mine?0:6)+p)*64+rr*8+f]=1; f++; } }
    if(reps[i]) x.fill(1,(h*13+12)*64,(h*13+13)*64); }
  const c=now[2], mine=us==='w'?['Q','K']:['q','k'], theirs=us==='w'?['q','k']:['Q','K'];
  [[104,mine[0]],[105,mine[1]],[106,theirs[0]],[107,theirs[1]]].forEach(([p,l])=>{ if(c.includes(l)) x.fill(1,p*64,(p+1)*64); });
  if(us==='b') x.fill(1,108*64,109*64);
  x.fill(+now[4]||0,109*64,110*64); x.fill(1,111*64,112*64);
  return x; }

function forward(N,x){
  let y=relu(run(N.input,x));
  for(const B of N.blocks){ let t=relu(run(B.a,y)); t=run(B.b,t);
    if(B.se){ const C=N.C, avg=new Float32Array(C); for(let c=0;c<C;c++){ let s=0; for(let i=0;i<64;i++) s+=t[c*64+i]; avg[c]=s/64; }
      const h=relu(fc(B.se.w1,B.se.b1,avg)), g=fc(B.se.w2,B.se.b2,h);
      for(let c=0;c<C;c++){ const a=1/(1+Math.exp(-g[c])), b=g[C+c]; for(let i=0;i<64;i++) t[c*64+i]=a*t[c*64+i]+b; } }
    for(let i=0;i<t.length;i++) t[i]+=y[i]; y=relu(t); }
  return run(N.pol,relu(run(N.pol1,y))); }

// legal: uci moves. Returns [{u,p}] most likely first.
function policy(N,fens,legal){
  const us=fens[fens.length-1].split(' ')[1], board=fens[fens.length-1].split(' ')[0];
  const flip=s=>us==='w'?s:s[0]+(9-+s[1]);
  const kingAt=sq=>{ const row=board.split('/')[8-+sq[1]]; let f=0; for(const ch of row){ if(ch>='1'&&ch<='8') f+=+ch; else { if(f===sq.charCodeAt(0)-97) return ch.toLowerCase()==='k'; f++; } } return false; };
  const out=forward(N,planes(fens));
  const L=legal.map(u=>{ let f=flip(u.slice(0,2)), t=flip(u.slice(2,4)), pr=u[4]||'';
    if(f==='e1'&&(t==='g1'||t==='c1')&&kingAt(u.slice(0,2))) t=t==='g1'?'h1':'a1';
    const i=PLANE.get(f+t+(pr==='n'?'':pr)); return {u,z:i==null?-30:out[i]}; });
  const m=Math.max(...L.map(a=>a.z)); let s=0; L.forEach(a=>{ a.p=Math.exp(a.z-m); s+=a.p; }); L.forEach(a=>{ a.p/=s; delete a.z; });
  return L.sort((a,b)=>b.p-a.p); }
root.MAIA={load,policy,planes};
})(typeof self!=='undefined'?self:globalThis);
