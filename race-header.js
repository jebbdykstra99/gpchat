/* gpchat race-header.js (design review P0, Dec 29 2026).
 * The race strip, the Room Brief kicker/footer and the Room Brief "Next" card were hard-coded to the
 * Austin pre-race weekend. This fills them from the same public Jolpica calendar the rail uses:
 *   next race scheduled  -> "<Race>: race weekend hub" and "<Place> · Next: <Race>"
 *   no next race (season over) -> "Latest: <Race> result" and "<Place> · Latest: <Race>"
 *   fetch fails -> neutral "Race weekends and results" (site.json fallback copy)
 * Room-specific file. factory.js is not changed for this. */
(function () {
  'use strict';
  var NEXT = 'https://api.jolpi.ca/ergast/f1/current/next.json';
  var LAST = 'https://api.jolpi.ca/ergast/f1/current/last.json';
  var NEUTRAL = 'Race weekends and results';
  var cardState = null;

  function raceOf(data) {
    var races = data && data.MRData && data.MRData.RaceTable && data.MRData.RaceTable.Races;
    return (races && races[0]) || null;
  }
  function getJson(url) {
    return fetch(url).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; });
  }
  function place(race) {
    var loc = (race && race.Circuit && race.Circuit.Location) || {};
    return loc.locality || loc.country || '';
  }
  function setText(el, text, keepArrow) {
    if (!el) return;
    var arrow = keepArrow ? el.querySelector('[aria-hidden="true"]') : null;
    var want = text + (arrow ? ' ' : '');
    if (!arrow && el.textContent === want) return;
    el.textContent = want;
    if (arrow) el.appendChild(arrow);
  }
  function apply(label, kicker, footer) {
    setText(document.querySelector('.race-strip-hub'), label, true);
    var ks = document.querySelectorAll('.right-panel-kicker, #page-news .page-kicker');
    for (var i = 0; i < ks.length; i++) setText(ks[i], kicker, false);
    var f = document.querySelector('.right-panel-footer p');
    if (f && footer) setText(f, footer, false);
  }
  function applyNextCard() {
    if (!cardState) return;
    var tags = document.querySelectorAll('.news-item-tag');
    for (var i = 0; i < tags.length; i++) {
      if (tags[i].textContent.trim().toLowerCase() !== 'next') continue;
      var card = tags[i].closest ? tags[i].closest('.news-item') : null;
      if (!card) continue;
      setText(card.querySelector('.news-item-headline'), cardState[0], false);
      setText(card.querySelector('.news-item-snippet'), cardState[1], false);
      setText(card.querySelector('.news-item-meta'), cardState[2], false);
    }
  }
  function shortName(race) {
    return String(race.raceName || 'Grand Prix').replace(/ Grand Prix$/, ' GP');
  }

  function start() {
    getJson(NEXT).then(function (d) {
      var next = raceOf(d);
      if (next) {
        apply(next.raceName + ': race weekend hub', (place(next) ? place(next) + ' · ' : '') + 'Next: ' + shortName(next),
          shortName(next) + ' is next. Official F1.com outbound only. Not live timing.');
        cardState = ['Next: ' + shortName(next), (place(next) ? place(next) + '. ' : '') + 'Round ' + next.round + '. Official F1.com outbound only.', 'Next race'];
        applyNextCard();
        return null;
      }
      return getJson(LAST).then(function (d2) {
        var last = raceOf(d2);
        if (!last) { apply(NEUTRAL, NEUTRAL, null); return; }
        apply('Latest: ' + last.raceName + ' result', (place(last) ? place(last) + ' · ' : '') + 'Latest: ' + shortName(last),
          'Latest result: ' + last.raceName + '. Official F1.com outbound only. Not live timing.');
        cardState = ['Season complete', 'The ' + last.season + ' season is over. Latest result: ' + last.raceName + '.', 'Season complete'];
        applyNextCard();
      });
    }).catch(function () { apply(NEUTRAL, NEUTRAL, null); });
  }

  function watchRail() {
    /* The rail swaps the porch card for the outbound cards after the first scroll, so re-apply the
       Next card text when the rail changes. Writes that change nothing are skipped, so no loop. */
    var feed = document.getElementById('news-feed');
    if (!feed || !window.MutationObserver) return;
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      setTimeout(function () { pending = false; applyNextCard(); }, 30);
    }).observe(feed, { childList: true, subtree: true });
  }

  function boot() { start(); watchRail(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
