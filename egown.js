/* egown.js — Endgame trainer from Thato's own games (final build, thread 2).
   Finds the endgame positions he mishandled (stalemate first, then won endgames not converted,
   then drawn endgames lost), tablebase-checks them (Lichess tablebase, <=7 men), and returns rows in
   the existing Spar "Win it" (WINIT) format so the existing play-out against the engine serves them.
   Keeps itself current: EGOWN.sync() fetches new Lichess games from the browser (public API, no token),
   uses Lichess's stored server analysis, falls back to the page's own Stockfish for unanalysed games,
   and stores new rows in localStorage. No Claude, no token, no server of ours.
   Works with chess.js 0.x (in_stalemate) and 1.x (isStalemate). */
(function (root) {
  'use strict';
  const USER = 'thatosm';
  const API = 'https://lichess.org';
  const TB = 'https://tablebase.lichess.ovh/standard?fen=';
  const K_ROWS = 'ckd-egown-rows', K_SYNC = 'ckd-egown-sync', K_SEEN = 'ckd-egown-seen';
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const CAT_ORDER = { stale: 0, conv: 1, hold: 2 };
  const CAT_NAME = { stale: 'Stalemate escape', conv: 'Convert it', hold: 'Hold it' };

  // ---------- small helpers ----------
  const call = (g, a, b) => (typeof g[a] === 'function' ? g[a]() : g[b]());
  const isStale = g => call(g, 'in_stalemate', 'isStalemate');
  const isMate = g => call(g, 'in_checkmate', 'isCheckmate');
  const men = fen => fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
  function material(fen) { // {w, b, npm: non-pawn material of both, q: queens on board}
    const r = { w: 0, b: 0, npm: 0, q: 0 };
    for (const ch of fen.split(' ')[0]) {
      const l = ch.toLowerCase(); if (!(l in VAL)) continue;
      const side = ch === l ? 'b' : 'w'; r[side] += VAL[l];
      if (l !== 'p' && l !== 'k') r.npm += VAL[l]; if (l === 'q') r.q++;
    }
    return r;
  }
  // endgame: Lichess's own phase split when it has one, else little material left
  function isEndgame(fen, ply, division) {
    if (division && division.end != null && ply >= division.end) return true;
    const m = material(fen); return m.npm <= 13 || (m.q === 0 && m.npm <= 20);
  }
  // eval entry -> centipawns from White's side (mate = +-10000 minus distance)
  function cpOf(e) {
    if (!e) return null;
    if (e.mate != null) return e.mate > 0 ? 10000 - e.mate : -10000 - e.mate;
    return e.eval != null ? e.eval : null;
  }
  const pov = (cp, col) => (cp == null ? null : col === 'w' ? cp : -cp);
  const fmt = cp => (Math.abs(cp) >= 9000 ? (cp > 0 ? 'mate' : 'mated') : (cp > 0 ? '+' : '') + (cp / 100).toFixed(1));
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function myColour(g) {
    const w = g.players && g.players.white && g.players.white.user;
    return w && w.name.toLowerCase() === USER ? 'w' : 'b';
  }
  function resultFor(g, col) { if (!g.winner) return 'D'; return g.winner === (col === 'w' ? 'white' : 'black') ? 'W' : 'L'; }

  // ---------- 1. scan one game (Lichess API JSON) ----------
  // Returns candidate positions (before HIS move) with category. Needs the Chess constructor.
  function scanGame(g, Chess, opts) {
    opts = opts || {};
    if (!g.moves || g.variant && g.variant !== 'standard') return [];
    if (g.initialFen && g.initialFen !== 'startpos') return [];
    const col = myColour(g), res = resultFor(g, col);
    const opp = g.players[col === 'w' ? 'black' : 'white'];
    const sans = g.moves.split(' '), an = g.analysis || null;
    const ch = new Chess(); const fens = [ch.fen()];
    for (const s of sans) { if (!ch.move(s, { sloppy: true })) return []; fens.push(ch.fen()); }
    const base = {
      gid: g.id, col, res, speed: g.speed,
      opp: (opp.user && opp.user.name) || 'Anonymous', oppelo: opp.rating || 0,
      date: new Date(g.createdAt).toISOString().slice(0, 10),
      opening: (g.opening && g.opening.name) || ''
    };
    const out = [];
    const mk = (ply, cat, before, after, extra) => {
      const fen = fens[ply - 1];
      const e = an && an[ply - 1];
      return Object.assign({}, base, {
        ply, cat, fen, after: fens[ply], cpBefore: before, cpAfter: after,
        move: Math.ceil(ply / 2), played: sans[ply - 1],
        bestUci: e && e.best ? e.best : null, men: men(fen)
      }, extra || {});
    };
    const myPly = ply => (ply % 2 === 1) === (col === 'w'); // ply 1 = White's first move
    const ev = opts.evals || (an ? an.map(cpOf) : null); // ev[i] = eval after ply i+1, White side
    // (a) stalemate he gave: the last move was his and the game ended in stalemate
    if (g.status === 'stalemate' && myPly(sans.length)) {
      const before = ev ? pov(ev[sans.length - 2], col) : null;
      const m = material(fens[sans.length - 1]); const ahead = (col === 'w' ? m.w - m.b : m.b - m.w);
      if ((before != null && before >= 200) || (before == null && ahead >= 3))
        out.push(mk(sans.length, 'stale', before, 0, { needCheck: before == null }));
    }
    // (b)/(c) eval swings on his endgame moves (needs server analysis or engine evals in opts.evals)
    if (ev) {
      let convDone = false, holdDone = false;
      for (let ply = 2; ply <= sans.length; ply++) {
        if (!myPly(ply) || !isEndgame(fens[ply - 1], ply - 1, g.division)) continue;
        const b = pov(ev[ply - 2], col), a = pov(ev[ply - 1], col);
        if (b == null || a == null || /#$/.test(sans[ply - 1])) continue;
        if (out.length && out[0].cat === 'stale' && ply === sans.length) continue;
        // win thrown: clearly winning before, not winning after (first such move of the game)
        if (!convDone && b >= 200 && a <= 80 && res !== 'W' || !convDone && b >= 300 && a <= 50) {
          out.push(mk(ply, 'conv', b, a)); convDone = true; continue;
        }
        // draw thrown: level before, lost after, and the game was not won
        if (!holdDone && b >= -60 && b <= 80 && a <= -200 && res !== 'W') {
          out.push(mk(ply, 'hold', b, a)); holdDone = true;
        }
      }
    }
    return out;
  }

  // ---------- 2. tablebase check (Lichess, <=7 men) ----------
  const tbCache = {};
  async function tbProbe(fen) {
    const k = fen.split(' ').slice(0, 4).join(' ');
    if (tbCache[k]) return tbCache[k];
    for (let tries = 0; tries < 4; tries++) {
      const r = await fetch(TB + encodeURIComponent(fen));
      if (r.status === 429) { await sleep(60000); continue; }
      if (!r.ok) return null;
      return (tbCache[k] = await r.json());
    }
    return null;
  }
  // win/draw/loss for the side to move; cursed-win / blessed-loss count as draws (50-move rule)
  const wdl = c => (c === 'win' ? 1 : c === 'loss' ? -1 : c === 'unknown' ? null : 0);
  // a move's category in the TB reply is from the OPPONENT's side after the move
  const wdlAfter = c => (c === 'loss' ? 1 : c === 'win' ? -1 : c === 'unknown' ? null : 0);

  // Confirms a candidate. Returns the row (with tb fields) or null if the position was not really
  // what the category says (e.g. a "thrown win" that the tablebase calls a draw all along).
  async function tbCheck(c) {
    if (c.men > 7) return Object.assign(c, { tb: null });
    const t = await tbProbe(c.fen); if (!t) return Object.assign(c, { tb: null });
    const v = wdl(t.category);
    const pm = (t.moves || []).find(m => m.san === c.played);
    const vp = pm ? wdlAfter(pm.category) : null;
    const good = (t.moves || []).filter(m => wdlAfter(m.category) === v).map(m => m.san);
    const best = t.moves && t.moves[0] ? t.moves[0].san : null;
    const need = c.cat === 'hold' ? 0 : 1; // stalemate + convert = winning, hold = drawing
    if (v !== need) return null;           // tablebase says the goal was not there
    if (vp != null && vp >= v) return null; // his move kept the result: not an error
    return Object.assign(c, { tb: t.category, tbBest: best, tbGood: good.slice(0, 8), tbPlayed: pm ? pm.category : null });
  }

  // ---------- 3. rows in the existing WINIT format (Spar "Win it" pile, eg:1) ----------
  function toRow(c) {
    const goal = c.cat === 'hold' ? 'draw' : 'win';
    const cp = c.cpBefore == null ? (c.tb ? (goal === 'win' ? 500 : 0) : 300) : Math.max(-9999, Math.min(9999, c.cpBefore));
    const best = c.tbBest || c.bestSan || c.bestUci || '';
    const why = c.cat === 'stale'
      ? 'you were winning and your <b>' + c.played + '</b> stalemated them'
      : c.cat === 'conv'
        ? 'you were ' + fmt(cp) + ' here and <b>' + c.played + '</b> threw the win (' + fmt(c.cpAfter == null ? 0 : c.cpAfter) + ' after it)'
        : 'this was a draw and <b>' + c.played + '</b> lost it (' + fmt(c.cpAfter == null ? -300 : c.cpAfter) + ' after it)';
    const desc = CAT_NAME[c.cat] + ': your ' + c.speed + ' game vs ' + c.opp + ' (' + c.oppelo + '), ' + c.date +
      ', move ' + c.move + ': ' + why + (c.tb ? ' (tablebase: ' + (goal === 'win' ? 'won' : 'drawn') + ' with best play)' : '') + '.';
    return {
      id: 'eo_' + c.gid + '_' + c.ply, fen: c.fen, col: c.col, cp, res: c.res, opp: c.opp, oppelo: c.oppelo,
      date: c.date, move: c.move, opening: c.opening, played: c.played, best,
      eg: 1, own: 1, goal, desc, cat: c.cat, men: c.men, tb: c.tb || null, tbGood: c.tbGood || null,
      gid: c.gid, ply: c.ply, speed: c.speed
    };
  }
  // stalemate first, then convert, then hold; newest first inside each
  function order(rows) {
    return rows.slice().sort((a, b) => (CAT_ORDER[a.cat] - CAT_ORDER[b.cat]) || (b.date < a.date ? -1 : b.date > a.date ? 1 : 0));
  }

  // ---------- 4. play-out support (Spar): tablebase verdict and tablebase replies ----------
  // After his move in an EGOWN play-out: returns null (fine) or a short warning string.
  async function judgeMove(fenBefore, san, goal) {
    if (men(fenBefore) > 7) return null;
    const t = await tbProbe(fenBefore); if (!t || !t.moves) return null;
    const v = wdl(t.category), pm = t.moves.find(m => m.san === san); if (!pm) return null;
    const vp = wdlAfter(pm.category);
    if (vp == null || v == null || vp >= v) return null;
    const best = t.moves.filter(m => wdlAfter(m.category) === v).map(m => m.san).slice(0, 3).join(', ');
    return (v === 1 ? 'Tablebase: ' + san + ' throws the win' : 'Tablebase: ' + san + ' loses the draw') + (best ? ' (' + best + ' kept it).' : '.');
  }
  // Best defence for the engine side when <=7 men: the tablebase's first move (longest resistance).
  async function tbReply(fen) {
    if (men(fen) > 7) return null;
    const t = await tbProbe(fen); if (!t || !t.moves || !t.moves.length) return null;
    return t.moves[0].uci;
  }

  // ---------- 5. stored rows, seed, played marks ----------
  function load(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  let SEED = [];
  // seed = {rows, since}: rows built from his games up to `since` (ms); on-open fetches start after it
  function setSeed(seed) {
    const rowsIn = Array.isArray(seed) ? seed : (seed && seed.rows) || [];
    SEED = rowsIn;
    if (seed && seed.since && !load(K_SYNC, 0)) save(K_SYNC, seed.since);
  }
  // seed (built once from his last 600 games) + rows found on open since; newest copy of an id wins
  function rows() {
    const m = new Map(); SEED.concat(load(K_ROWS, [])).forEach(r => m.set(r.id, r));
    return order(Array.from(m.values()));
  }
  const K_PLAYED = 'ckd-egown-played';
  function markPlayed(id, clean) { const p = load(K_PLAYED, {}); const x = p[id] || { n: 0, won: 0 }; x.n++; if (clean) x.won++; x.t = Date.now(); p[id] = x; save(K_PLAYED, p); }
  function played(id) { return load(K_PLAYED, {})[id] || null; }
  // first never-played row in priority order (stalemate, convert, hold); null when all were tried once
  function nextUnplayed(pool) { const p = load(K_PLAYED, {}); return order(pool || rows()).find(r => !p[r.id]) || null; }

  // ---------- 6. self-update on open ----------
  // engine(fen) -> Promise<{cp: centipawns for the side to move, best: uci}> (the page's Stockfish 19)
  async function evalsByEngine(g, Chess, engine) {
    const sans = g.moves.split(' '), ev = new Array(sans.length).fill(null);
    const ch = new Chess(); let firstEg = -1; const fens = [ch.fen()];
    for (let i = 0; i < sans.length; i++) { ch.move(sans[i], { sloppy: true }); fens.push(ch.fen()); if (firstEg < 0 && isEndgame(ch.fen(), i + 1, g.division)) firstEg = i; }
    if (firstEg < 0) return null;
    const c2 = new Chess();
    for (let i = Math.max(0, firstEg - 1); i < sans.length; i++) {
      c2.load(fens[i + 1]);
      if (isMate(c2)) { ev[i] = c2.turn() === 'w' ? -10000 : 10000; continue; }
      if (isStale(c2)) { ev[i] = 0; continue; }
      const r = await engine(fens[i + 1]); if (r && r.cp != null) ev[i] = c2.turn() === 'w' ? r.cp : -r.cp;
    }
    return ev;
  }

  // Scan a batch of his games (raw Lichess API objects), tablebase-check, store new rows.
  // opts: {Chess (required), engine (optional), onProgress(text)}
  async function ingest(games, opts) {
    const Chess = opts.Chess, say = opts.onProgress || (() => {});
    const seen = new Set(load(K_SEEN, [])), have = load(K_ROWS, []);
    const ids = new Set(have.map(x => x.id).concat(SEED.map(x => x.id))); const seedGames = new Set(SEED.map(x => x.gid));
    const added = [];
    for (const g of games) {
      if (!g || !g.id || seen.has(g.id) || seedGames.has(g.id)) continue;
      if (g.perf && !/rapid|classical/.test(g.perf) && g.speed && !/rapid|classical/.test(g.speed)) { seen.add(g.id); continue; }
      let cands = [];
      try {
        if (g.analysis) cands = scanGame(g, Chess);
        else if (opts.engine && (resultFor(g, myColour(g)) !== 'W' || g.status === 'stalemate')) {
          say('Checking the endgame of a new game with Stockfish…');
          const ev = await evalsByEngine(g, Chess, opts.engine);
          cands = ev ? scanGame(g, Chess, { evals: ev }) : scanGame(g, Chess);
        } else cands = scanGame(g, Chess);
        for (const c of cands) {
          const ok = await tbCheck(c); if (!ok) continue;
          if (!ok.bestSan && ok.bestUci) { try { const c2 = new Chess(ok.fen); const m = c2.move({ from: ok.bestUci.slice(0, 2), to: ok.bestUci.slice(2, 4), promotion: ok.bestUci[4] }); if (m) ok.bestSan = m.san; } catch (e) {} }
          const row = toRow(ok); row.srcEval = g.analysis ? 'lichess' : 'sf19'; if (ids.has(row.id)) continue;
          ids.add(row.id); have.push(row); added.push(row);
        }
      } catch (e) { /* one bad game never stops the rest */ }
      seen.add(g.id);
    }
    save(K_ROWS, have); save(K_SEEN, Array.from(seen).slice(-3000));
    if (added.length) say(added.length + ' new endgame position' + (added.length > 1 ? 's' : '') + ' from your games added to Win it.');
    if (typeof opts.onAdded === 'function' && added.length) opts.onAdded(added);
    return added;
  }

  // Own fetch, used only when no other module shares the games (see init).
  async function fetchGames(max) {
    const since = load(K_SYNC, 0);
    const q = 'max=' + (max || 60) + '&rated=true&perfType=rapid,classical&evals=true&opening=true&division=true&moves=true' + (since ? '&since=' + (since + 1) : '');
    const r = await fetch(API + '/api/games/user/' + USER + '?' + q, { headers: { Accept: 'application/x-ndjson' } });
    if (!r.ok) throw new Error('Lichess ' + r.status);
    const games = (await r.text()).trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
    let newest = since; games.forEach(g => { newest = Math.max(newest, g.createdAt || 0); }); // Lichess 'since' filters by game start
    save(K_SYNC, newest); return games;
  }
  async function sync(opts) { const games = await fetchGames(opts.max); const added = await ingest(games, opts); return { games: games.length, added }; }

  // On open: take the games another module already fetched (window event 'owngames', detail.games),
  // else fetch them ourselves after waitMs (at most every 6 h). Never throws; offline = no change.
  function init(opts) {
    let got = false;
    const run = games => ingest(games, opts).catch(() => {});
    root.addEventListener && root.addEventListener('owngames', e => { got = true; if (e && e.detail && e.detail.games) run(e.detail.games); });
    setTimeout(() => {
      if (got) return;
      const last = load('ckd-egown-fetched', 0); if (Date.now() - last < 6 * 3600e3) return;
      save('ckd-egown-fetched', Date.now());
      sync(opts).catch(() => { (opts.onProgress || (() => {}))('Could not reach Lichess for new games (offline?). Your saved endgames still work.'); });
    }, opts.waitMs == null ? 20000 : opts.waitMs);
  }

  root.EGOWN = { scanGame, tbProbe, tbCheck, toRow, order, judgeMove, tbReply, ingest, fetchGames, sync, init, rows, setSeed,
    markPlayed, played, nextUnplayed, evalsByEngine, men, material, isEndgame, cpOf, CAT_NAME,
    keys: { K_ROWS, K_SYNC, K_SEEN, K_PLAYED } };
})(typeof window !== 'undefined' ? window : globalThis);
