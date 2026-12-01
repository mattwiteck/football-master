/* Catches the class of bug that has bitten this site repeatedly: a fact that
   changes every week — who picks, which teams, which event, which song —
   written straight into the markup instead of being read from the schedule.

   None of these break the ballot, which the worker enforces. They just quietly
   say the wrong thing for weeks. "The Pick" told everyone DrJ was choosing on
   every Monday game from September to November, and a tribute with a bare file
   name rendered a play button that did nothing.

   Run: node tools/check-copy.mjs                                           */
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../assets/js/app.js', import.meta.url), 'utf8');
const toml = readFileSync(new URL('../worker/wrangler.toml', import.meta.url), 'utf8');

let bad = 0;
const fail = (what, where, why) => {
  bad++;
  console.log('  FAIL ' + what + '\n       ' + where + '\n       ' + why);
};
const ok = (what) => console.log('  ok   ' + what);

/* ---- 1. any copy naming a person must be driven by the JS ---------------- */

// The footer byline is about the rivalry itself, not about this week.
const BYLINE = /built for the MW vs\. DrJ rivalry/;

// Which element a bit of text sits in needs the open tags tracked properly:
// the name is usually wrapped in a <b>, and it is the <p> around it that
// carries the id the JS writes to.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr']);

function enclosingIds(upToIndex) {
  const stack = [];
  const tag = /<(\/?)(\w+)([^>]*?)(\/?)>/g;
  let m;
  while ((m = tag.exec(html)) && m.index < upToIndex) {
    const [, closing, name, attrs, selfClose] = m;
    if (closing) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].name === name) { stack.length = i; break; }
      }
    } else if (!selfClose && !VOID.has(name.toLowerCase())) {
      const id = /id="([A-Za-z0-9_]+)"/.exec(attrs);
      stack.push({ name, id: id ? id[1] : null });
    }
  }
  return stack.map((e) => e.id).filter(Boolean);
}

const lines = html.split('\n');
const offsets = [];
let run = 0;
for (const line of lines) { offsets.push(run); run += line.length + 1; }

const named = [];
lines.forEach((line, i) => {
  if (!/\bDrJ\b|\bMW\b/.test(line) || BYLINE.test(line)) return;
  const ids = enclosingIds(offsets[i] + line.search(/\bDrJ\b|\bMW\b/));
  const driven = [...ids].reverse().find((id) => js.includes("$('" + id + "')"));
  named.push({
    n: i + 1,
    text: line.trim().slice(0, 72),
    id: driven || ids[ids.length - 1] || null,
    driven: !!driven
  });
});

for (const row of named) {
  if (row.driven) continue;
  if (!row.id) {
    fail('copy names a person but sits in no identified element',
      'index.html:' + row.n + '  ' + row.text,
      'nothing can update it, so it will be wrong the moment the pick alternates');
  } else {
    fail('copy names a person and nothing writes to its element',
      'index.html:' + row.n + '  #' + row.id + '  ' + row.text,
      "app.js never does $('" + row.id + "'), so this text is frozen");
  }
}
if (named.length && !bad) {
  ok(named.length + ' person-named line(s), all driven by app.js: ' +
     named.map((r) => '#' + r.id).join(', '));
}

/* ---- 2. no team or person reached for by abbreviation in the code -------- */

const byName = [...js.matchAll(/\.(teams|people)\.([A-Z]{2,3})\b/g)];
if (byName.length) {
  for (const m of byName) {
    const n = js.slice(0, m.index).split('\n').length;
    fail('team reached for by name', 'assets/js/app.js:' + n + '  ' + m[0],
      'that key disappears the week the matchup changes, and this throws');
  }
} else {
  ok('no team or person looked up by hardcoded abbreviation');
}

/* ---- 3. no event id baked into the markup ------------------------------- */

// The page advances itself now, so a game id written into index.html is a
// link that silently points at some earlier week.
const baked = [...new Set([...html.matchAll(/gameId\/(\d+)/g)].map((m) => m[1]))];
if (baked.length) {
  fail('index.html has a game id written into it', 'gameId ' + baked.join(', '),
    'the schedule sets these links now, so a baked one goes stale on its own');
} else {
  ok('no game id baked into the markup');
}

/* ---- 4. the schedule alternates, and never picks against itself ---------- */

const rows = [...js.matchAll(
  /\{\s*week:\s*(\d+),\s*day:\s*'([ab])',\s*eventId:\s*'(\d+)'[\s\S]*?picker:\s*'(\w+)',\s*rival:\s*'(\w+)'\s*\}/g
)].map((m) => ({ week: +m[1], day: m[2], eventId: m[3], picker: m[4], rival: m[5] }));

if (rows.length < 2) {
  fail('cannot read SCHEDULE', 'assets/js/app.js', 'config shape changed?');
} else {
  let problems = 0;
  rows.forEach((r, i) => {
    const tag = 'W' + r.week + r.day;
    if (r.picker === r.rival) {
      problems++;
      fail('picker and rival are the same person', tag + ' ' + r.picker,
        'one of them was not swapped');
    }
    if (i > 0 && rows[i - 1].picker === r.picker) {
      problems++;
      fail('the pick does not alternate',
        'W' + rows[i - 1].week + rows[i - 1].day + ' and ' + tag + ' are both ' + r.picker,
        'the pick alternates every game, whoever won');
    }
  });
  if (!problems) {
    ok(rows.length + ' scheduled games, alternating cleanly from ' +
       rows[0].picker + ' at W' + rows[0].week + rows[0].day +
       ' to ' + rows[rows.length - 1].picker +
       ' at W' + rows[rows.length - 1].week + rows[rows.length - 1].day);
  }
}

/* ---- 5. the worker agrees about every scheduled game -------------------- */

// This is the one that matters most. A game the worker does not know about
// answers unknown_game, and nobody can file a pick for it at all.
const gamesJson = /GAMES = '''([\s\S]*?)'''/.exec(toml);
if (!gamesJson) {
  fail('cannot find GAMES in wrangler.toml', 'worker/wrangler.toml', 'shape changed?');
} else {
  let games;
  try {
    games = JSON.parse(gamesJson[1]);
  } catch (err) {
    games = null;
    fail('GAMES is not valid JSON', 'worker/wrangler.toml: ' + err.message,
      'JSON.parse throws, gameRules returns null for every game, nobody can pick');
  }
  if (games) {
    let missing = 0;
    for (const r of rows) {
      const g = games[r.eventId];
      const tag = 'W' + r.week + r.day;
      if (!g) {
        missing++;
        fail('scheduled game is not in the worker', tag + '  ' + r.eventId,
          'the worker answers unknown_game, so the ballot is dead for it');
      } else if (g.picker !== r.picker) {
        missing++;
        fail('page and worker disagree about whose turn it is',
          tag + '  page says ' + r.picker + ', worker says ' + g.picker,
          'the worker wins, so the page would be lying');
      }
    }
    if (!missing) ok('all ' + rows.length + ' scheduled games present in the worker, pickers agree');
  }
}

/* ---- 6. the tribute audio is named so the page can find it -------------- */

const AUDIO = new URL('../assets/audio/', import.meta.url);
const NAME = /^peon-anthemW\d+[ab]\d*\.mp3$/;
// From before the naming settled, in week 3 and 4. They are reached by an
// explicit CONFIG.tribute override, never worked out from a week, so they are
// allowed to keep their names. Anything NEW must carry its week.
const LEGACY = new Set(['peon-anthem.mp3', 'peon-anthem1.mp3', 'JohnStillDizzy.mp3']);
const files = existsSync(AUDIO) ? readdirSync(AUDIO).filter((f) => f.endsWith('.mp3')) : [];
const odd = files.filter((f) => !NAME.test(f) && !LEGACY.has(f));
if (odd.length) {
  fail('tribute file is named so the page cannot place it', odd.join(', '),
    'the card reads the week and day off the name: peon-anthemW<week><a|b>.mp3');
} else {
  ok(files.length + ' tribute file(s): ' + (files.length - LEGACY.size) + ' carry their week, ' + LEGACY.size + ' legacy');
}

// A manual override still has to point at something real.
const tribute = js.slice(js.indexOf('tribute: {'), js.indexOf('scoreboardUrl:'));
for (const m of tribute.matchAll(/file:\s*'([^']+)'/g)) {
  const f = m[1];
  if (!f.startsWith('assets/audio/')) {
    fail('tribute override is not a path from the site root', "file: '" + f + "'",
      'the audio element resolves it beside index.html, so play does nothing');
  } else if (!existsSync(new URL('../' + f, import.meta.url))) {
    fail('tribute override points at a file that is not there', f,
      'the mp3 was never committed, or the name is wrong');
  } else {
    ok('tribute override exists: ' + f);
  }
}

console.log(bad ? '\n' + bad + ' problem(s)\n' : '\nall copy checks passed\n');
process.exit(bad ? 1 : 0);
