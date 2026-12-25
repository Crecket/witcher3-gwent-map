// Inline SVG marker icons for the Gwent map. Plain browser script; needs Leaflet (L).
(function () {
  var MISSABLE = '#ffa63d', MISSED = '#ff5c53';  // same as --missable and --missed in template.html

  // One-time CSS: no default divIcon box, drop shadow, hover lift.
  var css = document.createElement('style');
  css.textContent =
    '.gw-icon{background:none;border:none}' +
    '.gw-icon svg{display:block;overflow:visible;transition:transform .12s;transform-origin:50% 100%;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.9))}' +
    '.gw-icon:hover svg{transform:scale(1.15)}' +
    '.gw-icon.gw-done svg{opacity:.45;filter:grayscale(.85) drop-shadow(0 1px 1px rgba(0,0,0,.6))}' +
    '.gw-icon.gw-lost .gw-body{opacity:.5;filter:grayscale(1)}';
  document.head.appendChild(css);

  // Corner badge: an orange clock while a place can still be missed, a red cross once it is gone.
  function corner(o, x, y, r) {
    if (!o.missable && !o.lost) return '';
    var d = r * 0.42, line = o.lost
      ? 'M' + (x - d) + ' ' + (y - d) + ' L' + (x + d) + ' ' + (y + d) + ' M' + (x + d) + ' ' + (y - d) + ' L' + (x - d) + ' ' + (y + d)
      : 'M' + x + ' ' + (y - r * 0.6) + ' V' + y + ' H' + (x + r * 0.45);
    return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + (o.lost ? MISSED : MISSABLE) + '" stroke="#16130f" stroke-width="1.2"/>' +
      '<path d="' + line + '" fill="none" stroke="#16130f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  // Quiet warning triangle for sources we couldn't confirm.
  function warn(x, y, s) {
    return '<path d="M' + x + ' ' + (y - s) + ' L' + (x + s * 1.1) + ' ' + (y + s * 0.8) + ' L' + (x - s * 1.1) + ' ' + (y + s * 0.8) + ' Z" fill="#d8cbb5" stroke="#16130f" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<text x="' + x + '" y="' + (y + s * 0.62) + '" font-size="' + (s * 1.25) + '" font-weight="800" font-family="sans-serif" text-anchor="middle" fill="#16130f">!</text>';
  }

  function make(w, h, body, opts, anchorY) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + body(opts) + '</svg>';
    return L.divIcon({
      className: 'gw-icon' + (opts.done ? ' gw-done' : opts.lost ? ' gw-lost' : ''),
      html: svg,
      iconSize: [w, h],
      iconAnchor: [w / 2, anchorY],
      popupAnchor: [0, -anchorY],
      tooltipAnchor: [0, -anchorY]
    });
  }

  window.GwentIcons = {
    // Quest/tournament card: upright gold-framed card with a crown.
    quest: function (opts) {
      return make(28, 36, function (o) {
        return '<g class="gw-body"><rect x="3" y="3" width="22" height="30" rx="3" fill="#2a2016" stroke="#e0b13a" stroke-width="2"/>' +
          '<rect x="6" y="6" width="16" height="24" rx="1.5" fill="none" stroke="#e0b13a" stroke-width=".7" opacity=".6"/>' +
          '<path d="M8.5 21 L8.5 13.5 L11.5 16.5 L14 11.5 L16.5 16.5 L19.5 13.5 L19.5 21 Z" fill="#e0b13a"/>' +
          '<rect x="8.5" y="22.5" width="11" height="2" rx=".5" fill="#e0b13a"/></g>' +
          corner(o, 23, 6, 5.5) +
          (o.unsure ? warn(4, 30, 4.5) : '');
      }, opts, 35);
    },

    // Merchant: blue/silver coin stack.
    shop: function (opts) {
      return make(26, 26, function (o) {
        var coin = function (y) {
          return '<ellipse cx="13" cy="' + (y + 2) + '" rx="8" ry="3" fill="#3d7fb3"/>' +
            '<ellipse cx="13" cy="' + y + '" rx="8" ry="3" fill="#5aa9e6" stroke="#cfe3f3" stroke-width=".8"/>';
        };
        return '<g class="gw-body"><circle cx="13" cy="13" r="12" fill="#16130f" stroke="#5aa9e6" stroke-width="1.2" opacity=".85"/>' +
          coin(17) + coin(13) + coin(9) +
          '<ellipse cx="13" cy="9" rx="4" ry="1.3" fill="none" stroke="#e8f2fa" stroke-width=".8"/></g>' +
          corner(o, 21, 5, 5) +
          (o.unsure ? warn(4, 21, 4) : '');
      }, opts, 13);
    },

    // Ordinary player (random card): small grey card back.
    player: function (opts) {
      return make(14, 18, function () {
        return '<rect x="1.5" y="1.5" width="11" height="15" rx="1.5" fill="#9a9087" stroke="#e8dfcf" stroke-width="1.2"/>' +
          '<path d="M7 5 L10 9 L7 13 L4 9 Z" fill="#e8dfcf" fill-opacity=".35" stroke="#f4efe6" stroke-width=".9"/>';
      }, opts, 17);
    }
  };
})();
