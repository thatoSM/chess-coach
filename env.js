// Inside the claude.ai sandbox (window.claude exists) the browser blocks fetches to other hosts, which would log a console error
// on every open. There the live Lichess / tablebase calls are skipped quietly (they fail with a normal rejected promise, which
// the modules already handle). On the standalone GitHub Pages copy (no window.claude) nothing changes.
(function(){
  if(!(window.claude&&window.claude.use)) { window.CKD_STANDALONE=true; return; }
  window.CKD_STANDALONE=false;
  var f=window.fetch; if(!f) return;
  window.fetch=function(u,o){
    try{ var s=typeof u==='string'?u:(u&&u.url)||''; if(/^https?:\/\/(lichess\.org|[a-z0-9.-]*\.lichess\.ovh|tablebase\.lichess\.ovh|explorer\.lichess\.ovh)\b/i.test(s)) return Promise.reject(new TypeError('Lichess is not reachable from inside the claude.ai page (open the GitHub Pages copy for live updates)')); }catch(e){}
    return f.apply(this,arguments);
  };
})();
