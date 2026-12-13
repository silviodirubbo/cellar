/**
 * Cellar calendar sync (Google Apps Script)
 *
 * Keeps the "places left" count on the Cellar site in step with the
 * Google Calendar invites. Not part of the website: this file lives in the
 * repo only so it is versioned. Setup steps are in README.md next to it.
 *
 * How it works
 *   1. A calendar trigger runs syncAll() whenever an event in the Cellar
 *      calendar changes (a guest accepts, declines, is added or removed).
 *      An hourly trigger runs it too, as a safety net.
 *   2. syncAll() reads the tasting list from the site's public
 *      _data/tastings.yml and looks at the calendar's events from today to
 *      LOOKAHEAD_DAYS ahead.
 *   3. An event belongs to the tasting its description links to
 *      (cellargeneve.com/tastings/<slug>/, or the old address
 *      silviodirubbo.github.io/cellar/tastings/<slug>/), whatever date the
 *      event sits on, so a reschedule never moves guests between tastings.
 *      Every invite should carry its tasting's own link. Only an event
 *      without such a link falls back to the date (Geneva time): a bare
 *      tastings link, or failing that a title match (at least half of the
 *      tasting title's significant words appear in the event title). Events
 *      that match neither way are skipped and logged. When several events
 *      match the same tasting, the first is kept and a warning is logged.
 *   4. Places taken = guests whose status is not "no" (yes, maybe and
 *      awaiting all count), excluding only the organiser account. The host
 *      counts like any other guest. A guest's "+1" (additional guests, as
 *      Google Calendar stores it) takes places too: a guest with +1 counts
 *      as 2. The organiser's own seat is not counted, but +1s added on the
 *      organiser row are.
 *   5. When a count differs from the last one sent (or the last send is
 *      older than a day), it calls GitHub's repository_dispatch API with
 *      event type "availability-update". The GitHub Action then updates
 *      _data/availability.yml and the site redeploys. If GitHub refuses
 *      any update, the run fails after trying all of them, so Apps
 *      Script sends its failure email.
 *
 * Script Properties (Project Settings > Script properties)
 *   GITHUB_TOKEN     fine-grained token, Contents read and write on
 *                    silviodirubbo/cellar (required)
 *   CALENDAR_ID      ID of the Cellar calendar (required)
 *   ORGANISER_EMAIL  the organiser account left out of the count (required)
 *   GITHUB_REPO      optional, defaults to silviodirubbo/cellar
 */

var DEFAULT_REPO = 'silviodirubbo/cellar';
var TIME_ZONE = 'Europe/Zurich';
var LOOKAHEAD_DAYS = 120;
var RESEND_AFTER_MS = 24 * 60 * 60 * 1000;
// Tastings page links an invite description may carry. The new domain
// first; the old GitHub Pages address stays accepted so invites written
// before the move to cellargeneve.com keep matching. A www. prefix is
// covered too, since this is a substring match. Drop the old entry once
// no upcoming invite carries it.
var TASTINGS_LINKS = [
  'cellargeneve.com/tastings',
  'silviodirubbo.github.io/cellar/tastings'
];
var STOP_WORDS = ['and', 'the', 'from', 'across', 'with', 'des', 'les', 'del', 'della', 'et'];

// ── Entry points ──────────────────────────────────────────────

/** Run once by hand: installs the calendar trigger and the hourly trigger. */
function setup() {
  var props = config_();
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onCalendarChange')
    .forUserCalendar(props.calendarId)
    .onEventUpdated()
    .create();
  ScriptApp.newTrigger('syncAll')
    .timeBased()
    .everyHours(1)
    .create();
  Logger.log('Triggers installed for calendar ' + props.calendarId + '. Running a first sync.');
  syncAll();
}

/** Calendar trigger target. The event object does not say which event changed, so recount all. */
function onCalendarChange(e) {
  syncAll();
}

/** Recounts every upcoming tasting and dispatches the counts that changed. */
function syncAll() {
  run_(false, false);
}

/** Logs what would be sent, without calling GitHub or touching the stored counts. */
function dryRun() {
  run_(true, false);
}

/** Sends every current count again, even unchanged ones (the GitHub side ignores repeats). */
function forceResend() {
  run_(false, true);
}

// ── Core ──────────────────────────────────────────────────────

function run_(dry, force) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) {
    Logger.log('Another sync is running, skipping this one.');
    return;
  }
  try {
    var cfg = config_();
    var tastings = fetchTastings_(cfg.repo);
    var counts = countByTasting_(cfg, tastings);
    var store = PropertiesService.getScriptProperties();
    var now = Date.now();
    var failed = [];

    Object.keys(counts).forEach(function (slug) {
      var taken = counts[slug];
      var key = 'sent:' + slug;
      var last = null;
      try { last = JSON.parse(store.getProperty(key) || 'null'); } catch (err) { last = null; }
      var fresh = last && last.taken === taken && now - last.at < RESEND_AFTER_MS;
      if (fresh && !force) {
        Logger.log(slug + ': ' + taken + ' taken, unchanged');
        return;
      }
      if (dry) {
        Logger.log('[dry run] would send ' + slug + ': ' + taken + ' taken');
        return;
      }
      if (dispatch_(cfg, slug, taken)) {
        store.setProperty(key, JSON.stringify({ taken: taken, at: now }));
        Logger.log(slug + ': sent ' + taken + ' taken');
      } else {
        failed.push(slug);
      }
    });

    // A refused update is otherwise only logged. Failing the run makes
    // Apps Script send its failure email (an expired GITHUB_TOKEN shows up
    // here first). The other tastings were still sent, and a failed one is
    // not marked as sent, so the next run retries it.
    if (failed.length) {
      throw new Error('GitHub refused the update for ' + failed.join(', ') +
        '. See the log above; HTTP 401 means GITHUB_TOKEN has expired or been revoked.');
    }
  } finally {
    lock.releaseLock();
  }
}

/** Returns { slug: taken } for every upcoming tasting that has a matching calendar event. */
function countByTasting_(cfg, tastings) {
  var calendar = CalendarApp.getCalendarById(cfg.calendarId);
  if (!calendar) throw new Error('Calendar not found: ' + cfg.calendarId + '. Check CALENDAR_ID.');

  var start = new Date();
  start.setHours(0, 0, 0, 0);
  var end = new Date(start.getTime() + LOOKAHEAD_DAYS * 24 * 60 * 60 * 1000);
  var events = calendar.getEvents(start, end).map(function (ev) {
    return {
      date: Utilities.formatDate(ev.getStartTime(), TIME_ZONE, 'yyyy-MM-dd'),
      title: ev.getTitle(),
      description: ev.getDescription(),
      source: ev
    };
  });

  var counts = {};
  var matches = matchEvents_(events, tastings);
  Object.keys(matches).forEach(function (slug) {
    counts[slug] = takenPlaces_(matches[slug].source, cfg.organiser);
  });
  return counts;
}

/**
 * Guests whose status is not "no", plus each guest's additional guests ("+1").
 * The organiser account itself is left out, its additional guests are not.
 * Never below 0.
 */
function takenPlaces_(ev, organiser) {
  var seen = {};
  var taken = 0;
  ev.getGuestList(true).forEach(function (guest) {
    var email = String(guest.getEmail() || '').trim().toLowerCase();
    if (!email || seen[email]) return;
    seen[email] = true;
    if (email === organiser) {
      // The organiser's own seat is not a place, but the +1s added to the
      // organiser row by hand are guests like any other.
      taken += additionalGuests_(guest);
      return;
    }
    if (guest.getGuestStatus() === CalendarApp.GuestStatus.NO) return;
    taken += 1 + additionalGuests_(guest);
  });
  return Math.max(0, taken);
}

/** The guest's "+1" count as stored by Google Calendar. 0 when absent or not a number. */
function additionalGuests_(guest) {
  var n = Number(guest.getAdditionalGuests());
  return isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

// ── Matching ──────────────────────────────────────────────────
//
// The tasting link decides first, the date only as a fallback, so a
// reschedule never moves guests from one tasting to another:
//   1. An event whose description holds a link naming a tasting
//      (an entry of TASTINGS_LINKS + /<slug>/) belongs to that tasting, whatever date
//      the event sits on. A link naming a slug that is not an upcoming
//      tasting is skipped and logged, never guessed from the date.
//   2. Any other event (bare tastings link, or no link) goes to the one
//      tasting its title clearly names (see titleMatches_), whatever the
//      date. Only when the title names none, or several, does the date
//      (Geneva time) decide: with a bare link, the single tasting on that
//      date, or, when two share it, the one whose title matches; without a
//      link, the tasting on that date whose title matches.
//      A tasting already matched by a named link is not offered again.
// Events that match neither way are skipped and logged. When several
// events match the same tasting, the first (earliest start) is kept and
// a warning is logged.

/**
 * Pure matching step, kept free of Calendar calls so it can be tested.
 * events: [{ date: 'yyyy-MM-dd', title, description, source }] in start order.
 * tastings: as returned by fetchTastings_.
 * Returns { slug: event } with the event kept for each tasting.
 */
function matchEvents_(events, tastings) {
  var bySlug = {};
  tastings.forEach(function (t) { bySlug[t.slug] = t; });

  var kept = {};
  var keep = function (ev, tasting, by) {
    if (kept.hasOwnProperty(tasting.slug)) {
      Logger.log('Warning: "' + ev.title + '" on ' + ev.date + ' also matches ' + tasting.slug +
        '; keeping the first event, "' + kept[tasting.slug].title + '".');
      return;
    }
    Logger.log('"' + ev.title + '" on ' + ev.date + ' matched ' + tasting.slug + ' by ' + by + '.');
    kept[tasting.slug] = ev;
  };

  // 1. Named links, whatever the date.
  var rest = [];
  events.forEach(function (ev) {
    var named = linkedSlug_(ev.description);
    if (named === null) { rest.push(ev); return; }
    if (!bySlug.hasOwnProperty(named)) {
      Logger.log('Skipped "' + ev.title + '" on ' + ev.date + ': its link names "' + named +
        '", which is not an upcoming tasting.');
      return;
    }
    keep(ev, bySlug[named], 'link');
  });

  // 2. Title, then date, only for tastings no named link has claimed.
  var open = tastings.filter(function (t) { return !kept.hasOwnProperty(t.slug); });
  var byDate = {};
  open.forEach(function (t) { (byDate[t.date] = byDate[t.date] || []).push(t); });
  rest.forEach(function (ev) {
    var named = open.filter(function (t) { return titleMatches_(t.title, ev.title); });
    if (named.length === 1) { keep(ev, named[0], 'title'); return; }
    var candidates = byDate[ev.date];
    if (!candidates) return;
    var match = matchByDate_(ev, candidates);
    if (!match) {
      Logger.log('Skipped "' + ev.title + '" on ' + ev.date + ': date matches ' +
        candidates.map(function (t) { return '"' + t.title + '"'; }).join(', ') +
        ' but the description has no Cellar tastings link and the title does not match.');
      return;
    }
    keep(ev, match.tasting, match.by);
  });
  return kept;
}

/**
 * The first Cellar tastings link in a lower-cased text, as
 * { at, end } (end is just past the ".../tastings" part), or null.
 * Any entry of TASTINGS_LINKS counts; the earliest one in the text wins.
 */
function findTastingsLink_(text) {
  var best = null;
  TASTINGS_LINKS.forEach(function (link) {
    var at = text.indexOf(link);
    if (at !== -1 && (!best || at < best.at)) best = { at: at, end: at + link.length };
  });
  return best;
}

/**
 * The slug named by the Cellar tastings link in a description
 * ("cellargeneve.com/tastings/<slug>/", or the old
 * "silviodirubbo.github.io/cellar/tastings/<slug>/"), or null when there
 * is no link or the link names no tasting (a bare ".../tastings/").
 */
function linkedSlug_(description) {
  var text = String(description || '').toLowerCase();
  var found = findTastingsLink_(text);
  if (!found) return null;
  var m = text.slice(found.end).match(/^\/([a-z0-9-]+)/);
  return m ? m[1] : null;
}

/** Date fallback for one event: { tasting, by } or null. */
function matchByDate_(ev, candidates) {
  var description = String(ev.description || '').toLowerCase();
  if (findTastingsLink_(description)) {
    if (candidates.length === 1) return { tasting: candidates[0], by: 'date (bare link)' };
    var byTitle = candidates.filter(function (t) { return titleMatches_(t.title, ev.title); })[0];
    return byTitle ? { tasting: byTitle, by: 'date and title (bare link)' } : null;
  }
  var fallback = candidates.filter(function (t) { return titleMatches_(t.title, ev.title); })[0];
  return fallback ? { tasting: fallback, by: 'title (fallback, no link)' } : null;
}

function words_(text) {
  return String(text || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(function (w) { return w.length >= 3 && STOP_WORDS.indexOf(w) === -1; });
}

/** True when at least half of the tasting title's significant words appear in the event title. */
function titleMatches_(tastingTitle, eventTitle) {
  var wanted = words_(tastingTitle);
  if (wanted.length === 0) return false;
  var have = words_(eventTitle);
  var hits = wanted.filter(function (w) { return have.indexOf(w) !== -1; }).length;
  return hits >= Math.ceil(wanted.length / 2);
}

// ── Data in and out ───────────────────────────────────────────

/** Upcoming tastings with a fixed date, read from the site's _data/tastings.yml. */
function fetchTastings_(repo) {
  var url = 'https://raw.githubusercontent.com/' + repo + '/main/_data/tastings.yml?t=' + Date.now();
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) {
    throw new Error('Could not read tastings.yml (HTTP ' + res.getResponseCode() + ').');
  }
  var text = res.getContentText();
  var starts = [];
  var re = /^- slug: (\S+)\s*$/gm;
  var m;
  while ((m = re.exec(text)) !== null) starts.push({ slug: m[1], index: m.index });

  var field = function (block, name) {
    var f = block.match(new RegExp('^ {2}' + name + ':\\s*(.*)$', 'm'));
    return f ? f[1].trim().replace(/^"(.*)"$/, '$1') : null;
  };

  return starts.map(function (s, i) {
    var block = text.slice(s.index, i + 1 < starts.length ? starts[i + 1].index : text.length);
    return {
      slug: s.slug,
      title: field(block, 'title'),
      date: field(block, 'date'),
      dateTbd: field(block, 'date_tbd') === 'true',
      status: field(block, 'status')
    };
  }).filter(function (t) {
    return t.status === 'upcoming' && !t.dateTbd && /^\d{4}-\d{2}-\d{2}$/.test(t.date || '');
  });
}

/** Calls repository_dispatch. Returns true on success (HTTP 204). */
function dispatch_(cfg, slug, taken) {
  var res = UrlFetchApp.fetch('https://api.github.com/repos/' + cfg.repo + '/dispatches', {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + cfg.token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    payload: JSON.stringify({
      event_type: 'availability-update',
      client_payload: { slug: slug, taken: taken }
    }),
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  if (code === 204) return true;
  Logger.log('GitHub refused the update for ' + slug + ' (HTTP ' + code + '): ' + res.getContentText());
  return false;
}

function config_() {
  var p = PropertiesService.getScriptProperties();
  var token = p.getProperty('GITHUB_TOKEN');
  var calendarId = p.getProperty('CALENDAR_ID');
  var organiser = p.getProperty('ORGANISER_EMAIL');
  var missing = [];
  if (!token) missing.push('GITHUB_TOKEN');
  if (!calendarId) missing.push('CALENDAR_ID');
  if (!organiser) missing.push('ORGANISER_EMAIL');
  if (missing.length) throw new Error('Missing Script Properties: ' + missing.join(', '));
  return {
    token: token,
    calendarId: calendarId,
    organiser: organiser.trim().toLowerCase(),
    repo: p.getProperty('GITHUB_REPO') || DEFAULT_REPO
  };
}
