// Fullscreen helper for Five Nights at TClark's on the web.
// Google Sites (and other embeds) block fullscreen inside iframes, so there the
// DISPLAY button (and the F key) open the game in its own tab, which offers real fullscreen.
(function () {
  var embedded = window.self !== window.top;
  var fsUrl = location.href.replace(/[?#].*$/, '') + '?fs=1';
  function goFullscreen() {
    var el = document.documentElement;
    var req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) Promise.resolve(req.call(el)).catch(function () {});
  }
  if (embedded) {
    Element.prototype.requestFullscreen = function () {
      return Promise.reject(new Error('Fullscreen opens in a new tab when embedded'));
    };
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('#fullscreenBtn')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.open(fsUrl, '_blank');
      }
    }, true);
    document.addEventListener('DOMContentLoaded', function () {
      var b = document.getElementById('fullscreenBtn');
      if (b) b.title = 'Opens the game in a new tab so it can go fullscreen';
    });
  } else if (/[?&]fs=1\b/.test(location.search)) {
    document.addEventListener('DOMContentLoaded', function () {
      var b = document.createElement('button');
      b.innerHTML = 'CLICK TO PLAY FULLSCREEN<small style="display:block;font-size:14px;opacity:.65;margin-top:12px;letter-spacing:2px">PRESS ESC TO LEAVE FULLSCREEN</small>';
      b.style.cssText = 'position:fixed;inset:0;z-index:99999;width:100%;height:100%;border:0;background:rgba(0,0,0,.86);color:#ff4b4b;font:700 30px "Courier New",monospace;letter-spacing:4px;cursor:pointer;text-shadow:0 0 18px rgba(255,40,40,.7)';
      b.onclick = function () { b.remove(); goFullscreen(); };
      document.body.appendChild(b);
    });
  }
})();
