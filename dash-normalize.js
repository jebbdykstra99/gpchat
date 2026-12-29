/* SubX dash-normalize.js (design review P0, Dec 29 2026).
 * Public copy must not show U+2013 EN DASH or U+2014 EM DASH.
 * Most dashes on room feeds come from stored posts, so this rewrites them at display time only.
 * Stored data is not changed. Rules:
 *   digit EN/EM digit            -> hyphen            (40-50%, 2010-present)
 *   spaced dash used as a break  -> comma + space     (Seed, AFD says...)
 *   unspaced dash between words  -> comma + space     (Nevermind, Nirvana)
 *   any other dash               -> hyphen
 * Skips script, style, textarea, code and pre (verbatim text). Same file in every room. */
(function (root) {
  'use strict';
  if (root.__subxDashNormalize) return;
  root.__subxDashNormalize = true;
  var DASH = /[\u2013\u2014]/;
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1, NOSCRIPT: 1 };
  var ATTRS = ['title', 'aria-label', 'alt', 'placeholder', 'aria-description', 'aria-valuetext'];

  function fix(s) {
    if (!s || !DASH.test(s)) return s;
    var out = s.replace(/(\d)\s*[\u2013\u2014]\s*(?=\d)/g, '$1-');
    out = out.replace(/[ \t]*[\u2013\u2014][ \t]*/g, function (m, off, str) {
      var before = str.charAt(off - 1);
      var after = str.charAt(off + m.length);
      var spaced = /\s/.test(m.charAt(0)) || /\s/.test(m.charAt(m.length - 1));
      if (!before || !after || before === '\n' || after === '\n') return spaced ? ' ' : '';
      if (spaced) return ', ';
      if (/[A-Za-z\u00C0-\u024F'"\u2019\u201D)]/.test(before) && /[A-Za-z\u00C0-\u024F'"\u2018\u201C(]/.test(after)) return ', ';
      return '-';
    });
    return out.replace(/,[ \t]*,/g, ',');
  }

  function skipped(node) {
    for (var el = node.parentNode; el && el.nodeType === 1; el = el.parentNode) {
      if (SKIP[el.nodeName]) return true;
      if (el.isContentEditable) return true;
    }
    return false;
  }

  function fixText(node) {
    if (!node || node.nodeType !== 3 || !DASH.test(node.nodeValue || '')) return;
    if (skipped(node)) return;
    node.nodeValue = fix(node.nodeValue);
  }

  function fixAttrs(el) {
    if (!el || el.nodeType !== 1 || !el.getAttribute) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var v = el.getAttribute(ATTRS[i]);
      if (v && DASH.test(v)) el.setAttribute(ATTRS[i], fix(v));
    }
    if (el.nodeName === 'META') {
      var c = el.getAttribute('content');
      if (c && DASH.test(c)) el.setAttribute('content', fix(c));
    }
  }

  function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) { fixText(node); return; }
    if (node.nodeType !== 1 && node.nodeType !== 9 && node.nodeType !== 11) return;
    if (node.nodeType === 1) {
      if (SKIP[node.nodeName] || node.isContentEditable) return;
      fixAttrs(node);
    }
    var kids = node.childNodes;
    for (var i = 0; i < kids.length; i++) walk(kids[i]);
    if (node.querySelectorAll) {
      var els = node.querySelectorAll('[title],[aria-label],[alt],[placeholder],[content]');
      for (var j = 0; j < els.length; j++) fixAttrs(els[j]);
    }
  }

  function fixTitle() {
    if (document.title && DASH.test(document.title)) document.title = fix(document.title);
  }

  function run() {
    try { walk(document.documentElement); fixTitle(); } catch (e) {}
  }

  if (root.MutationObserver) {
    var mo = new root.MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === 'characterData') fixText(r.target);
        else if (r.type === 'attributes') fixAttrs(r.target);
        else for (var k = 0; k < r.addedNodes.length; k++) walk(r.addedNodes[k]);
      }
      fixTitle();
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat(['content']) });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
  root.addEventListener('load', run);
  root.SubxDashNormalize = { fix: fix, run: run };
})(typeof window !== 'undefined' ? window : this);
