
/* Endgames: when the prepared tree ends in a won position that isn't mate yet, keep playing against full-strength Stockfish until you checkmate */
(function(){
  const origFinish=pvFinish, origMove=pvMove;
  const fin=P=>{ P.play=false; P.done=true; P.busy=false; P.sel=null; if(pv===P) pvDraw(); };
  window.pvFinish=function(P){
    origFinish(P);
    try{
      const g=P.game, e=P.cur;
      if(P.kind!=='eg'||!e||e.goal!=='win'||g.game_over()) return;
      if(typeof autoCancel==='function') autoCancel();
      P.play=true; P.done=false; P.busy=false; P.playMoves=0; P.playBase=$('eStatus').innerHTML;
      const me=e.orient||g.turn();
      pvMsg(P.playBase+'<br><b>Now finish it: checkmate.</b> Stockfish defends at full strength. Your move.','',P);
      if(g.turn()!==me) egReply(P);
      sfInit().catch(()=>pvMsg('Stockfish couldn’t load, so the play-out can’t continue. Check your connection and press Restart.','bad',P));
    }catch(err){}
  };
  function endCheck(P){
    const g=P.game, e=P.cur;
    if(g.in_checkmate()){ const won=g.turn()!==(e.orient||'w');
      fin(P); pvMsg(won?'<b>Checkmate.</b> Won and finished in '+P.playMoves+' moves.':'You got mated — the win slipped. Press Restart and try again.',won?'good':'bad',P);
      if(!won) try{ mRec('eg:'+e.id,false); }catch(x){}
      if(typeof autoQueue==='function') autoQueue('eg',won&&P.clean); return true; }
    if(g.in_draw()||g.in_stalemate()){ fin(P);
      pvMsg((g.in_stalemate()?'<b>Stalemate</b>':'<b>Draw</b>')+' — the win slipped away. '+(g.in_stalemate()?'Before every queen move, check the king still has a square.':'Make progress every move: push them to the edge, bring your king.')+' Press Restart to try again.','bad',P);
      try{ mRec('eg:'+e.id,false); }catch(x){} return true; }
    return false;
  }
  function egReply(P){
    const tk=P.token; P.busy=true; if(pv===P) pvDraw();
    sfGo(P.game.fen(),{elo:null,ms:700}).then(r=>{
      if(P.token!==tk||!P.play) return;
      if(!r.best){ endCheck(P); return; }
      const mv=P.game.move({from:r.best.slice(0,2),to:r.best.slice(2,4),promotion:r.best[4]||undefined});
      P.last=mv?{from:mv.from,to:mv.to}:null; P.marks={}; P.busy=false;
      if(endCheck(P)) return;
      let note='';
      if(r.mate!=null&&r.mate<0) note=' You have mate in '+(-r.mate)+'.';
      else if(r.mate==null&&(r.cp==null||r.cp>-300)) note=' <b>Careful — that last move let the win slip.</b> Find the best try.';
      pvMsg('They play <b>'+(mv?mv.san:'')+'</b>.'+note+' Your move.',note.includes('slip')?'bad':'',P);
      if(pv===P) pvDraw();
    }).catch(()=>{ P.busy=false; pvMsg('Stockfish didn’t answer. Press Restart.','bad',P); });
  }
  window.pvMove=function(from,to){
    const P=pv;
    if(!(P&&P.kind==='eg'&&P.play)) return origMove(from,to);
    const g=P.game, mv=g.move({from,to,promotion:'q'}); P.sel=null;
    if(!mv){ pvDraw(); return; }
    P.playMoves++; P.last={from:mv.from,to:mv.to}; P.marks={[mv.to]:'good'}; pvDraw();
    if(endCheck(P)) return;
    pvMsg('<b>'+mv.san+'</b>.','',P); egReply(P);
  };
  // Restart / Next ending stop any play-out
  ['eAgain','eNext'].forEach(id=>{ const b=$(id); if(b) b.addEventListener('click',()=>{ PV.eg.play=false; },true); });
})();
