/* eg_glue.js — connects egown.js to the live drill. Load AFTER the main drill script and egown.js.
   Everything runs through the existing Spar "Win it" pile (WINIT), so there is no second endgame screen:
   1. adds the seed rows (egown_seed.json) + rows found on open to WINIT (skips games already there as we_<id>);
   2. serves never-played own-game endgames first: stalemate, then thrown wins, then lost draws;
   3. in those play-outs, <=7 men: the engine side plays the tablebase's best defence, and a move of his that
      changes the tablebase result gets a one-line warning (Lichess tablebase API, from the browser);
   4. on open, scans his new Lichess games (shared 'owngames' event from plan.js, else its own fetch);
   5. registers with the spaced-repetition review (srsAddSource) when that exists.
   Every hook is guarded: if a name is missing the drill runs as before and EGO.err says what. */
(function () {
  'use strict';
  const S = window.EGO = { err: null, seed: 0, added: 0, live: 0, tbReplies: 0, tbWarnings: 0, hooks: [] };
  const has = n => { try { return typeof eval(n) !== 'undefined'; } catch (e) { return false; } }; // eslint-disable-line no-eval
  const isOwn = w => !!(w && w.own && /^eo_/.test(w.id));

  function addRows(rows) {
    if (!has('WINIT')) return 0;
    const ids = new Set(WINIT.map(w => w.id));
    const gids = new Set(WINIT.filter(w => /^we_/.test(w.id)).map(w => w.id.slice(3)));
    let n = 0;
    for (const r of rows) { if (ids.has(r.id)) continue; if (gids.has(r.gid) && r.goal === 'win') { S.sameGame = (S.sameGame || 0) + 1; continue; } WINIT.push(r); ids.add(r.id); n++; }
    return n;
  }

  // ---- 2. priority: never-played own-game endgames first, in EGOWN order
  function hookNext() {
    if (typeof window.wiNext !== 'function' || typeof window.wiPool !== 'function') return;
    const orig = window.wiNext;
    window.wiNext = function () {
      try { const u = EGOWN.nextUnplayed(wiPool().filter(isOwn)); if (u) return u; } catch (e) {}
      return orig.apply(this, arguments);
    };
    S.hooks.push('wiNext');
  }

  // ---- Endgames tab buttons (egPlay -> egPlayPool): same priority for the never-played own rows
  function hookPlayPool() {
    if (typeof window.egPlayPool !== 'function') return;
    const orig = window.egPlayPool;
    window.egPlayPool = function (k) {
      const L = orig.apply(this, arguments);
      try { const u = EGOWN.nextUnplayed(L.filter(isOwn)); if (u) return [u]; } catch (e) {}
      return L;
    };
    S.hooks.push('egPlayPool');
  }

  // ---- results: every Win it result goes through mRec('wi:<id>', clean)
  let srsActive = false;
  function hookRec() {
    if (typeof window.mRec !== 'function') return;
    const orig = window.mRec;
    window.mRec = function (key, clean) {
      try {
        if (typeof key === 'string' && key.indexOf('wi:eo_') === 0) {
          EGOWN.markPlayed(key.slice(3), !!clean);
          if (srsActive) { srsActive = false; if (typeof window.srsItemDone === 'function') setTimeout(() => window.srsItemDone(!!clean), 0); }
        }
      } catch (e) {}
      return orig.apply(this, arguments);
    };
    S.hooks.push('mRec');
  }

  // ---- 3. tablebase inside the play-out (engine side + warnings), by wrapping the engine call Spar uses
  function sparOwnGame(fen) {
    try { return has('sp') && sp && isOwn(sp.wi) && sp.game && sp.game.fen() === fen && sp.game.turn() !== sp.col; } catch (e) { return false; }
  }
  function lastUserMove() {
    try {
      const h = sp.game.history({ verbose: true }); const m = h[h.length - 1]; if (!m || m.color !== sp.col) return null;
      const b = new Chess(sp.startFen || sp.wi.fen), all = sp.game.history();
      for (let i = 0; i < all.length - 1; i++) b.move(all[i]);
      return { fenBefore: b.fen(), san: m.san };
    } catch (e) { return null; }
  }
  function wrapEngine(objName) {
    let obj; try { obj = eval(objName); } catch (e) { return; } // eslint-disable-line no-eval
    if (!obj || typeof obj.go !== 'function' || obj.__ego) return;
    const orig = obj.go.bind(obj);
    obj.go = async function (fen, opts) {
      if (!sparOwnGame(fen)) return orig(fen, opts);
      const u = lastUserMove();
      if (u) EGOWN.judgeMove(u.fenBefore, u.san, sp.wi.goal).then(msg => {
        if (msg && typeof window.spMsg === 'function') { S.tbWarnings++; window.spMsg('<b>' + msg + '</b>'); }
      }).catch(() => {});
      let best = null;
      try { best = await EGOWN.tbReply(fen); } catch (e) {}
      const r = await orig(fen, opts);
      if (best && r && typeof r === 'object') { S.tbReplies++; return Object.assign({}, r, { best }); }
      return r;
    };
    obj.__ego = 1; S.hooks.push(objName + '.go');
  }

  // ---- 4. engine for unanalysed new games: plan.js's shared Stockfish if present, else the page's own
  function pageEngine() {
    if (window.PLAN && typeof PLAN.search === 'function') return async fen => {
      const r = await PLAN.search(fen, 12, 1); const x = r && r[1]; if (!x) return null;
      const cp = x.t === 'mate' ? (x.v > 0 ? 10000 - x.v : -10000 - x.v) : x.v; return { cp, best: x.pv && x.pv[0] };
    };
    for (const n of ['SFR', 'SF']) { if (has(n) && eval(n) && typeof eval(n).go === 'function') { // eslint-disable-line no-eval
      const e = eval(n); return async fen => { const r = await e.go(fen, { ms: 400 }); if (!r) return null; // eslint-disable-line no-eval
        const cp = r.cp != null ? r.cp : (r.mate != null ? (r.mate > 0 ? 10000 - r.mate : -10000 - r.mate) : (r.eval != null ? r.eval : null));
        return { cp, best: r.best }; }; } }
    return null;
  }

  // ---- 5. spaced repetition: due = played before and back in the Win it pool (missed or due again)
  function dueRows() {
    try { return EGOWN.order(wiPool().filter(w => isOwn(w) && EGOWN.played(w.id))); } catch (e) { return []; }
  }
  function runOne() {
    const r = dueRows()[0]; if (!r) { if (window.srsItemDone) window.srsItemDone(true); return; }
    srsActive = true;
    try { sp.nextWi = r; store.set('ckd-spfull', 2); } catch (e) {}
    if (typeof window.EGO_START === 'function') return window.EGO_START(r);
    // same start as the live egPlay(): Spar plays sp.nextWi next
    try { fromDaily = false; } catch (e) {}
    if (typeof window.setMode === 'function') window.setMode('spar');
    const go = () => { try { if (mode === 'spar' && sp.state !== 'play' && sp.state !== 'book') spNew(false); } catch (e) {} };
    if (typeof window.sfInit === 'function' || has('sfInit')) { try { sfInit().then(go).catch(() => {}); } catch (e) { go(); } } else go();
  }

  async function boot() {
    try {
      if (!window.EGOWN) throw new Error('egown.js not loaded');
      let seed = window.EGOWN_SEED || null;
      if (!seed) { try { seed = await fetch('egown_seed.json').then(r => r.json()); } catch (e) { seed = null; } }
      EGOWN.setSeed(seed || { rows: [] }); S.seed = seed && seed.rows ? seed.rows.length : 0;
      S.added = addRows(EGOWN.rows());
      hookNext(); hookPlayPool(); hookRec(); wrapEngine('SFR'); wrapEngine('SF');
      if (typeof window.srsAddSource === 'function')
        window.srsAddSource({ name: 'endgames', due: () => dueRows().length, run: runOne, max: 20 });
      EGOWN.init({
        Chess: window.Chess, engine: pageEngine(),
        onProgress: t => { S.last = t; },
        onAdded: rows => { S.live += addRows(rows); }
      });
    } catch (e) { S.err = String(e && e.message || e); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
