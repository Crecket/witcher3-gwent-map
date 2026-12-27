// Inline SVG marker icons for the Gwent map. Plain browser script; needs Leaflet (L).
(function () {
  var MISSABLE = '#ffa63d', MISSED = '#ff5c53', WAIT = '#cbbcff';  // same as --missable, --missed and --wait in template.html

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

  // Purple lock, top left: something else has to happen first.
  function lock(o, x, y, r) {
    if (!o.locked) return '';
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + r / 5.5 + ')"><circle r="5.5" fill="' + WAIT + '" stroke="#16130f" stroke-width="1.2"/>' +
      '<path d="M-1.6 -.4 V-1.6 A1.6 1.6 0 0 1 1.6 -1.6 V-.4" fill="none" stroke="#16130f" stroke-width="1.1"/><rect x="-2.6" y="-.5" width="5.2" height="3.6" rx=".7" fill="#16130f"/></g>';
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

  // What someone does for a living, drawn in a 20x20 box: c is the colour, dark the lines on top of it.
  var dark = 'fill="none" stroke="#16130f" stroke-width="1.1" stroke-linecap="round"';
  var GLYPH = {
    smith: function (c) {  // anvil
      return '<path d="M3.6 6.2 H15.8 V7.6 C15.8 9.4 13.4 10 12.2 10.6 V12 L14.4 14.8 H6 L8.2 12 V10.6 C5.8 10.2 4 8.6 3.6 6.2 Z" fill="' + c + '"/>';
    },
    armorer: function (c) {  // breastplate
      return '<path d="M5.8 4.8 L7.8 4.2 C8.4 6 11.6 6 12.2 4.2 L14.2 4.8 L15.6 8 L13.9 9.2 V13.6 L10 15.9 L6.1 13.6 V9.2 L4.4 8 Z" fill="' + c + '"/><path d="M10 7.4 V13.6" ' + dark + '/>';
    },
    innkeep: function (c) {  // mug of ale
      return '<path d="M12 8.6 H14.8 V12.8 H12" fill="none" stroke="' + c + '" stroke-width="1.5"/><path d="M4.8 7 H12.2 V15.4 H4.8 Z" fill="' + c + '"/>' +
        '<circle cx="6.2" cy="6.2" r="1.9" fill="' + c + '"/><circle cx="8.7" cy="5.5" r="2" fill="' + c + '"/><circle cx="11" cy="6.3" r="1.7" fill="' + c + '"/><path d="M7.2 9.6 V13.2 M9.8 9.6 V13.2" ' + dark + '/>';
    },
    herbalist: function (c) {  // leaf
      return '<path d="M5.6 14 C3.4 8 8.4 4.2 15.8 4.4 C16 11.6 11.8 16.2 5.6 14 Z" fill="' + c + '"/><path d="M4.4 15.8 L11.8 8.4" ' + dark + '/>';
    },
    trader: function (c) {  // purse
      return '<path d="M7.6 4.2 H12.4 L11.4 6.8 C14.2 8.4 15.4 10.8 15 13 C14.6 15.2 12.2 15.8 10 15.8 C7.8 15.8 5.4 15.2 5 13 C4.6 10.8 5.8 8.4 8.6 6.8 Z" fill="' + c + '"/><path d="M8.2 7.2 H11.8" ' + dark + '/>';
    }
  };
  // The kind of glyph for a name such as "Smith, Svorlag"; null when there is none for it.
  function roleOf(name) {
    return /armou?rer|fergus|yoana/i.test(name) ? 'armorer' : /smith/i.test(name) ? 'smith' : /innkeep|crippledKate/i.test(name) ? 'innkeep' : /herb|alchem/i.test(name) ? 'herbalist' :
      /trader|merchant|shopkeep|store|seller|quartermaster|loan ?shark|tailor/i.test(name) ? 'trader' : null;
  }

  window.GwentIcons = {
    // Small picture of someone's trade for the list, or '' when there is none.
    trade: function (name) {
      var r = roleOf(name);
      return r ? '<svg viewBox="0 0 20 20" aria-hidden="true">' + GLYPH[r]('#cfc6b8') + '</svg>' : '';
    },

    // Quest/tournament card: upright gold-framed card with a crown.
    quest: function (opts) {
      return make(28, 36, function (o) {
        return '<g class="gw-body"><rect x="3" y="3" width="22" height="30" rx="3" fill="#2a2016" stroke="#e0b13a" stroke-width="2"/>' +
          '<rect x="6" y="6" width="16" height="24" rx="1.5" fill="none" stroke="#e0b13a" stroke-width=".7" opacity=".6"/>' +
          '<path d="M8.5 21 L8.5 13.5 L11.5 16.5 L14 11.5 L16.5 16.5 L19.5 13.5 L19.5 21 Z" fill="#e0b13a"/>' +
          '<rect x="8.5" y="22.5" width="11" height="2" rx=".5" fill="#e0b13a"/></g>' +
          corner(o, 23, 6, 5.5) + lock(o, 5, 6, 5.5) +
          (o.unsure ? warn(4, 30, 4.5) : '');
      }, opts, 35);
    },

    // Merchant: blue/silver coin stack; innkeep: blue mug.
    shop: function (opts) {
      return make(26, 26, function (o) {
        var coin = function (y) {
          return '<ellipse cx="13" cy="' + (y + 2) + '" rx="8" ry="3" fill="#3d7fb3"/>' +
            '<ellipse cx="13" cy="' + y + '" rx="8" ry="3" fill="#5aa9e6" stroke="#cfe3f3" stroke-width=".8"/>';
        };
        return '<g class="gw-body"><circle cx="13" cy="13" r="12" fill="#16130f" stroke="#5aa9e6" stroke-width="1.2" opacity=".85"/>' +
          (roleOf(o.name || '') === 'innkeep' ? '<g transform="translate(3 3)">' + GLYPH.innkeep('#8cc6f2') + '</g></g>' : coin(17) + coin(13) + coin(9) +
          '<ellipse cx="13" cy="9" rx="4" ry="1.3" fill="none" stroke="#e8f2fa" stroke-width=".8"/></g>') +
          corner(o, 21, 5, 5) + lock(o, 5, 5, 5) +
          (o.unsure ? warn(4, 21, 4) : '');
      }, opts, 13);
    },

    // Ordinary player (random card): grey disc with their trade, or a small grey card back.
    player: function (opts) {
      var r = roleOf(opts.name || '');
      if (r) return make(22, 22, function () {
        return '<circle cx="11" cy="11" r="10" fill="#2b2723" stroke="#b8aea1" stroke-width="1.3"/><g transform="translate(1 1)">' + GLYPH[r]('#e8dfcf') + '</g>';
      }, opts, 11);
      return make(14, 18, function () {
        return '<rect x="1.5" y="1.5" width="11" height="15" rx="1.5" fill="#9a9087" stroke="#e8dfcf" stroke-width="1.2"/>' +
          '<path d="M7 5 L10 9 L7 13 L4 9 Z" fill="#e8dfcf" fill-opacity=".35" stroke="#f4efe6" stroke-width=".9"/>';
      }, opts, 17);
    }
  };
})();
