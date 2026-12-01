/* ==========================================================================
   Football Master — app logic

   Two games are in play at once:
     CONFIG.crown    the settled game that decided who wears the crown
                     (drives the thrones and the peon's tribute song)
     CONFIG.upcoming the next game, which is what gets picked and voted on

   Everything else — the pick ballot, the ledger, the fan poll, the takes —
   hangs off CONFIG.upcoming and is keyed by its event id, so rolling the
   site to next week's game is a config change, not a code change.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- config

     Everything that changes week to week lives in SCHEDULE below. The page
     works out which row is on the board from the clock, so a game finishing
     rolls the site forward on its own: no edit, no deploy, no push.

     Two things still have to agree with it by hand:
       - the worker's GAMES table, which is what actually enforces whose turn
         it is. A game missing from there cannot be picked at all.
       - the tribute mp3, named for the game it settles. The page works the
         name out and asks the server whether it is there, so a song can be
         uploaded weeks later and simply starts playing.                     */

  var TEAMS = {
    ARI:  { city: 'Arizona', name: 'Cardinals' },
    ATL:  { city: 'Atlanta', name: 'Falcons' },
    BAL:  { city: 'Baltimore', name: 'Ravens' },
    BUF:  { city: 'Buffalo', name: 'Bills' },
    CAR:  { city: 'Carolina', name: 'Panthers' },
    CHI:  { city: 'Chicago', name: 'Bears' },
    CIN:  { city: 'Cincinnati', name: 'Bengals' },
    CLE:  { city: 'Cleveland', name: 'Browns' },
    DAL:  { city: 'Dallas', name: 'Cowboys' },
    DEN:  { city: 'Denver', name: 'Broncos' },
    DET:  { city: 'Detroit', name: 'Lions' },
    GB:   { city: 'Green Bay', name: 'Packers' },
    HOU:  { city: 'Houston', name: 'Texans' },
    IND:  { city: 'Indianapolis', name: 'Colts' },
    JAX:  { city: 'Jacksonville', name: 'Jaguars' },
    KC:   { city: 'Kansas City', name: 'Chiefs' },
    LAC:  { city: 'Los Angeles', name: 'Chargers' },
    LAR:  { city: 'Los Angeles', name: 'Rams' },
    LV:   { city: 'Las Vegas', name: 'Raiders' },
    MIA:  { city: 'Miami', name: 'Dolphins' },
    MIN:  { city: 'Minnesota', name: 'Vikings' },
    NE:   { city: 'New England', name: 'Patriots' },
    NO:   { city: 'New Orleans', name: 'Saints' },
    NYG:  { city: 'New York', name: 'Giants' },
    NYJ:  { city: 'New York', name: 'Jets' },
    PHI:  { city: 'Philadelphia', name: 'Eagles' },
    PIT:  { city: 'Pittsburgh', name: 'Steelers' },
    SEA:  { city: 'Seattle', name: 'Seahawks' },
    SF:   { city: 'San Francisco', name: '49ers' },
    TB:   { city: 'Tampa Bay', name: 'Buccaneers' },
    TEN:  { city: 'Tennessee', name: 'Titans' },
    WSH:  { city: 'Washington', name: 'Commanders' }
  };

  /** ESPN's logo path is just the lower-cased abbreviation. */
  function teamInfo(abbr) {
    var t = TEAMS[abbr] || { city: abbr, name: abbr };
    return {
      city: t.city, name: t.name, full: t.city + ' ' + t.name,
      slug: (t.city + ' ' + t.name).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      logo: 'https://a.espncdn.com/i/teamlogos/nfl/500/scoreboard/' + abbr.toLowerCase() + '.png'
    };
  }

  /* The rivalry in order. `week` and `day` name the tribute file: day 'a' is
     the Thursday game, 'b' the Monday one, so 13a -> peon-anthemW13a.mp3.
     `picker` must match the worker's GAMES table for that event id.
     `people` is optional, and only needed for a game where no ballot ran: the
     crown normally works out who held which team from the pick on record. */
  var SCHEDULE = [
    { week: 12, day: 'b', eventId: '401873094', away: 'CAR', home: 'TB',
      kickoffISO: '2026-12-01T01:15Z', label: 'Monday Night Football',
      navLabel: 'Monday', network: 'ESPN', picker: 'MW', rival: 'DrJ' },
    { week: 13, day: 'a', eventId: '401873096', away: 'KC', home: 'LAR',
      kickoffISO: '2026-12-04T01:15Z', label: 'Thursday Night Football',
      navLabel: 'Thursday', network: 'Prime Video', picker: 'DrJ', rival: 'MW' },
    { week: 13, day: 'b', eventId: '401873108', away: 'DAL', home: 'SEA',
      kickoffISO: '2026-12-08T01:15Z', label: 'Monday Night Football',
      navLabel: 'Monday', network: 'ESPN', picker: 'MW', rival: 'DrJ' },
    { week: 14, day: 'a', eventId: '401873109', away: 'MIN', home: 'NE',
      kickoffISO: '2026-12-11T01:15Z', label: 'Thursday Night Football',
      navLabel: 'Thursday', network: 'Prime Video', picker: 'DrJ', rival: 'MW' },
    { week: 14, day: 'b', eventId: '401873123', away: 'PIT', home: 'JAX',
      kickoffISO: '2026-12-15T01:15Z', label: 'Monday Night Football',
      navLabel: 'Monday', network: 'ESPN', picker: 'MW', rival: 'DrJ' },
    { week: 15, day: 'a', eventId: '401873124', away: 'SF', home: 'LAC',
      kickoffISO: '2026-12-18T01:15Z', label: 'Thursday Night Football',
      navLabel: 'Thursday', network: 'Prime Video', picker: 'DrJ', rival: 'MW' },
    { week: 15, day: 'b', eventId: '401873139', away: 'NE', home: 'KC',
      kickoffISO: '2026-12-22T01:15Z', label: 'Monday Night Football',
      navLabel: 'Monday', network: 'ESPN', picker: 'MW', rival: 'DrJ' },
    { week: 16, day: 'a', eventId: '401873140', away: 'HOU', home: 'PHI',
      kickoffISO: '2026-12-25T01:15Z', label: 'Thursday Night Football',
      navLabel: 'Thursday', network: 'Prime Video', picker: 'DrJ', rival: 'MW' },
    { week: 16, day: 'b', eventId: '401873155', away: 'NYG', home: 'DET',
      kickoffISO: '2026-12-29T01:15Z', label: 'Monday Night Football',
      navLabel: 'Monday', network: 'ESPN', picker: 'MW', rival: 'DrJ' },
    { week: 17, day: 'a', eventId: '401873156', away: 'BAL', home: 'CIN',
      kickoffISO: '2027-01-01T01:15Z', label: 'Thursday Night Football',
      navLabel: 'Thursday', network: 'Prime Video', picker: 'DrJ', rival: 'MW' },
    { week: 17, day: 'b', eventId: '401873171', away: 'HOU', home: 'GB',
      kickoffISO: '2027-01-05T01:15Z', label: 'Monday Night Football',
      navLabel: 'Monday', network: 'ESPN', picker: 'MW', rival: 'DrJ' }
  ];

  /* A game stays on the board until this long after kickoff, so it is still
     the live game while it is being played, and becomes the settled crown
     once it is comfortably over. Six hours covers overtime and a long review. */
  var BOARD_GRACE_MS = 6 * 3600000;

  function scheduleRow(row) {
    var teams = {};
    teams[row.away] = teamInfo(row.away);
    teams[row.home] = teamInfo(row.home);
    return {
      eventId: row.eventId,
      summaryUrl: 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=' + row.eventId,
      label: row.label, navLabel: row.navLabel,
      kickoffISO: row.kickoffISO, kickoffLabel: '5:15 PM PT',
      network: row.network, lockMinutesBefore: 120,
      picker: row.picker, rival: row.rival,
      week: row.week, day: row.day,
      people: row.people || null,
      teams: teams,
      gameLinks: {
        gamecast: 'https://www.espn.com/nfl/game/_/gameId/' + row.eventId,
        boxscore: 'https://www.espn.com/nfl/boxscore/_/gameId/' + row.eventId,
        pbp: 'https://www.espn.com/nfl/playbyplay/_/gameId/' + row.eventId
      }
    };
  }

  /** Which row is being picked, and which one settled the crown before it. */
  function selectGames(now) {
    var rows = SCHEDULE.map(scheduleRow).sort(function (a, b) {
      return Date.parse(a.kickoffISO) - Date.parse(b.kickoffISO);
    });
    var i = 0;
    while (i < rows.length - 1 && Date.parse(rows[i].kickoffISO) + BOARD_GRACE_MS <= now) i++;
    return { upcoming: rows[i], crown: rows[i > 0 ? i - 1 : 0] };
  }

  var PICKED = selectGames(Date.now());

  var CONFIG = {
    crown: PICKED.crown,
    upcoming: PICKED.upcoming,

    /* Normally left alone: the song's name is worked out from the crown's
       week and day, and the card falls back to "owed" when the file is not
       there yet. Fill `file` or `tracks` in only to override that, which is
       what the two-song week 5b needed. */
    tribute: {
      file: '',
      title: '',
      tag: '',
      aside: '',
      url: '',
      host: 'Suno'
    },

    scoreboardUrl: 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard',
    pollMs: 30000,

    // Sync service (Cloudflare Worker). Leave base empty and the whole site
    // falls back to per-browser localStorage, which is how it shipped first.
    api: { base: 'https://football-master-sync.mwiteck.workers.dev' },

    // Logins live in the Worker's USERS secret now and are checked server
    // side, so nothing sensitive sits in this file.
    users: {}
  };

  var EVT = CONFIG.upcoming.eventId;

  var STORE = {
    takes:   'fm.takes.v1',
    votes:   'fm.votes.v1',
    session: 'fm.session.v1',
    fan:     'fm.fanpoll.' + EVT,   // per-game so next week starts clean
    pick:    'fm.pick.' + EVT,
    ledger:  'fm.ledger.' + EVT,
    crown:   'fm.game.' + CONFIG.crown.eventId,
    upcoming:'fm.game.' + EVT
  };

  var $ = function (id) { return document.getElementById(id); };

  /* --------------------------------------------------------------- storage */

  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;   // private mode / blocked storage: the UI still works, it just forgets
    }
  }

  function houseRule() {
    return Object.keys(CONFIG.crown.people).map(function (abbr) {
      var p = CONFIG.crown.people[abbr];
      return p.team + ' ahead → ' + p.who + ' is Football Master.';
    }).join(' ');
  }


  /* ------------------------------------------- the page follows the row */

  function weekTag(g) {
    return 'Week ' + g.week + ' \u00b7 ' + (g.day === 'a' ? 'Thursday' : 'Monday') + ' game';
  }

  /** Away first, then home: the order the row was written in. */
  function sideKeys(g) { return Object.keys(g.teams); }

  /** Build the two ballot papers from the row, rather than from the markup. */
  function buildChoices() {
    var box = $('paperChoices');
    if (!box) return;
    var up = CONFIG.upcoming;
    box.innerHTML = '';
    sideKeys(up).forEach(function (abbr, i) {
      var t = up.teams[abbr];
      var b = document.createElement('button');
      b.className = 'choice';
      b.type = 'button';
      b.setAttribute('data-team', abbr);
      b.innerHTML =
        '<span class="choice__box" aria-hidden="true"><span class="choice__mark">\u2715</span></span>' +
        '<img class="choice__logo" alt="" width="36" height="36" />' +
        '<span class="choice__name"><b></b><em></em></span>';
      b.querySelector('.choice__logo').src = t.logo;
      b.querySelector('b').textContent = t.full;
      b.querySelector('em').textContent = i === 0 ? 'visiting' : 'at home';
      box.appendChild(b);
    });
  }

  /** The fan poll sides, likewise. */
  function buildFanSides() {
    var up = CONFIG.upcoming;
    var sides = sideKeys(up);
    [['away', sides[0]], ['home', sides[1]]].forEach(function (pair) {
      var el = document.querySelector('.ballot__side--' + pair[0]);
      if (!el || !pair[1]) return;
      el.setAttribute('data-ballot', pair[1]);
      el.querySelector('.ballot__who').textContent = pair[1];
      el.querySelector('.ballot__team').textContent = up.teams[pair[1]].full;
    });
  }

  /** Every bit of copy that names this week's game. */
  function applySchedule() {
    var up = CONFIG.upcoming;
    var sides = sideKeys(up);
    var away = up.teams[sides[0]];
    var home = up.teams[sides[1]];

    var set = function (id, text) { var el = $(id); if (el) el.textContent = text; };
    var href = function (id, url) { var el = $(id); if (el) el.href = url; };

    set('gameHeading', up.label);
    set('nextUpTag', up.navLabel);
    set('gameNavLink', up.navLabel);
    set('eyebrowLine', CONFIG.crown.navLabel + ' settled \u00b7 Next up: ' + up.label);
    set('paperMeta', up.label + ' \u00b7 ' + away.name + ' at ' + home.name);
    set('revealKicker', 'Official selection \u00b7 ' + up.navLabel + ' Night');
    set('fanSub', 'Not binding, not official \u2014 just the crowd\u2019s read on ' +
        up.navLabel + '.');
    set('gameClock', up.kickoffLabel);
    set('gameTv', up.network);

    href('linkGamecast', up.gameLinks.gamecast);
    href('linkBoxscore', up.gameLinks.boxscore);
    href('linkPbp', up.gameLinks.pbp);
    [[0, 'Away'], [1, 'Home']].forEach(function (p) {
      var abbr = sides[p[0]];
      var t = up.teams[abbr];
      href('link' + p[1] + 'Hub',
        'https://www.espn.com/nfl/team/_/name/' + abbr.toLowerCase() + '/' + t.slug);
      set('link' + p[1] + 'HubK', t.name + ' Hub');
    });

    // Placeholder board copy. ESPN replaces all of it the moment it answers,
    // but this keeps the first paint from showing last week's teams.
    set('awayCity', away.city); set('awayTeam', away.name); set('awayRecord', ' ');
    set('homeCity', home.city); set('homeTeam', home.name); set('homeRecord', ' ');
    var al = $('awayLogo'); var hl = $('homeLogo');
    if (al) { al.src = away.logo; al.alt = away.full + ' logo'; }
    if (hl) { hl.src = home.logo; hl.alt = home.full + ' logo'; }

    buildChoices();
    buildFanSides();
  }

  /* The crown needs to know who held which team. That is not something a
     schedule can say in advance, so it is read back off the pick that was
     actually filed: the picker had the team they marked, the rival had the
     other. A row can set `people` itself for a game where no ballot ran. */
  function resolveCrownPeople() {
    var c = CONFIG.crown;
    if (c.people || !CONFIG.api.base) return Promise.resolve();
    return fetch(apiUrl('/state?game=' + c.eventId), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var pick = d && d.state && d.state.pick;
        if (!pick || !c.teams[pick.team]) return;
        var other = sideKeys(c).filter(function (k) { return k !== pick.team; })[0];
        var people = {};
        people[pick.team] = { who: pick.by, team: c.teams[pick.team].full };
        if (other) {
          people[other] = {
            who: pick.by === c.picker ? c.rival : c.picker,
            team: c.teams[other].full
          };
        }
        c.people = people;
      })
      .catch(function () {});
  }

  /* The song is named for the game it settles, so the name can be worked out.
     Whether the file is actually there cannot be, so ask the server once. A
     missing file leaves the card saying the tribute is owed, and uploading the
     mp3 later is all it takes to make it play. */
  var tributeProbe = false;
  var tributeChecked = false;

  function derivedTributeFile(g) {
    return 'assets/audio/peon-anthemW' + g.week + g.day + '.mp3';
  }

  function manualSong() {
    var m = CONFIG.tribute;
    return ((m.tracks && m.tracks.length) || m.file || m.url) ? m : null;
  }

  function probeTribute() {
    if (manualSong()) { tributeChecked = true; return Promise.resolve(); }
    var guess = derivedTributeFile(CONFIG.crown);
    return fetch(guess, { method: 'HEAD', cache: 'no-store' })
      .then(function (r) { tributeProbe = r.ok ? guess : false; })
      .catch(function () { tributeProbe = false; })
      .then(function () { tributeChecked = true; });
  }

  function currentSong() {
    var m = CONFIG.tribute;
    var manual = manualSong();
    if (manual) return manual;
    if (tributeProbe) {
      return { file: tributeProbe, title: m.title || '', tag: '',
               aside: m.aside || '', url: '', host: m.host };
    }
    return { file: '', title: '', tag: weekTag(CONFIG.crown),
             aside: m.aside || '', url: '', host: m.host };
  }

  /* ============================================================ SCORE FEED */

  /** Normalize either ESPN payload shape into one flat game object. */
  function parseCompetition(comp) {
    var away = null;
    var home = null;

    comp.competitors.forEach(function (c) {
      var team = c.team || {};
      var record = '';
      if (Array.isArray(c.record) && c.record.length) record = c.record[0].summary || '';
      else if (Array.isArray(c.records) && c.records.length) record = c.records[0].summary || '';

      var logo = team.logo;
      if (!logo && Array.isArray(team.logos) && team.logos.length) logo = team.logos[0].href;

      var side = {
        abbr: team.abbreviation || '',
        location: team.location || team.displayName || '',
        name: team.name || team.shortDisplayName || '',
        displayName: team.displayName || '',
        logo: logo || '',
        record: record,
        score: parseInt(c.score, 10)
      };
      if (isNaN(side.score)) side.score = 0;

      if (c.homeAway === 'home') home = side; else away = side;
    });

    var status = comp.status || {};
    var type = status.type || {};

    return {
      away: away,
      home: home,
      date: comp.date || '',
      state: type.state || 'pre',          // 'pre' | 'in' | 'post'
      completed: !!type.completed,
      detail: type.detail || type.shortDetail || '',
      shortDetail: type.shortDetail || '',
      period: status.period || 0,
      clock: status.displayClock || '',
      fetchedAt: Date.now()
    };
  }

  function fetchGame(cfg) {
    return fetch(cfg.summaryUrl, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('summary ' + res.status);
        return res.json();
      })
      .then(function (data) {
        var comp = data && data.header && data.header.competitions && data.header.competitions[0];
        if (!comp) throw new Error('no competition in summary');
        var game = parseCompetition(comp);
        var venue = data.gameInfo && data.gameInfo.venue;
        if (venue) {
          var addr = venue.address || {};
          game.venue = [venue.fullName, [addr.city, addr.state].filter(Boolean).join(', ')]
            .filter(Boolean).join(' · ');
        }
        var b = data.broadcasts && data.broadcasts[0];
        if (b) game.tv = (b.media && b.media.shortName) || (b.names && b.names[0]) || '';
        return game;
      })
      .catch(function () {
        // Fallback: the league-wide scoreboard, in case the summary endpoint hiccups.
        return fetch(CONFIG.scoreboardUrl, { cache: 'no-store' })
          .then(function (res) {
            if (!res.ok) throw new Error('scoreboard ' + res.status);
            return res.json();
          })
          .then(function (data) {
            var events = (data && data.events) || [];
            for (var i = 0; i < events.length; i++) {
              if (events[i].id === cfg.eventId) return parseCompetition(events[i].competitions[0]);
            }
            throw new Error('game not on the scoreboard');
          });
      });
  }

  /* ================================================== THE CROWN (settled) */

  /** Who is Master, who is Peon, and how do we say it. */
  function resolveThrone(game) {
    var people = CONFIG.crown.people || {};
    var away = game.away;
    var home = game.home;
    var margin = Math.abs(away.score - home.score);
    var tied = away.score === home.score;
    var leader = tied ? null : (away.score > home.score ? away : home);
    var trailer = tied ? null : (leader === away ? home : away);
    var person = leader ? people[leader.abbr] : null;
    var loser = trailer ? people[trailer.abbr] : null;

    var out = {
      state: game.state,
      margin: margin,
      leader: leader,
      trailer: trailer,
      master: person ? person.who : 'TBD',
      peon: loser ? loser.who : 'TBD',
      masterTeam: leader,
      peonTeam: trailer
    };

    var scoreLine = leader
      ? leader.location + ' ' + leader.score + '–' + trailer.score + ' ' + trailer.location
      : away.location + ' ' + away.score + '–' + home.score + ' ' + home.location;

    if (game.state === 'pre') {
      out.chip = 'Pregame';
      out.headline = 'The throne is still vacant.';
      out.detail = houseRule();
      out.masterMeta = 'Awaiting kickoff';
      out.peonMeta = 'Awaiting kickoff';
    } else if (game.state === 'post') {
      out.chip = 'Final';
      if (tied) {
        out.headline = 'It ended in a tie — nobody takes the Football Master spot.';
        out.detail = 'Final: ' + scoreLine + '. Shared custody of the throne.';
        out.masterMeta = 'Tie game';
        out.peonMeta = 'Tie game';
      } else {
        out.headline = '<b>' + out.master + '</b> holds the Football Master spot.';
        out.detail = 'Final: ' + scoreLine + '. ' + out.peon + ' takes the Peon seat.';
        out.masterMeta = 'Won by ' + margin;
        out.peonMeta = 'Lost by ' + margin;
      }
    } else {
      out.chip = 'Live';
      if (tied) {
        out.headline = 'All square — the Football Master spot is up for grabs.';
        out.detail = scoreLine + ' · ' + (game.detail || 'in progress') + '.';
        out.masterMeta = 'Tied game';
        out.peonMeta = 'Tied game';
      } else {
        out.headline = '<b>' + out.master + '</b> is currently ahead for the Football Master spot.';
        out.detail = scoreLine + ' · ' + (game.detail || 'in progress') + '.';
        out.masterMeta = 'Up ' + margin + ' · ' + (game.shortDetail || 'live');
        out.peonMeta = 'Down ' + margin + ' · ' + (game.shortDetail || 'live');
      }
    }

    return out;
  }

  function setThrone(prefix, who, meta, team) {
    var nameEl = $(prefix + 'Name');
    nameEl.textContent = who;
    nameEl.classList.toggle('is-tbd', who === 'TBD');
    $(prefix + 'Meta').textContent = meta;

    var wrap = $(prefix + 'Team');
    if (team && team.displayName) {
      $(prefix + 'Logo').src = team.logo || '';
      $(prefix + 'TeamName').textContent = team.displayName + (team.record ? ' (' + team.record + ')' : '');
      wrap.hidden = false;
    } else {
      wrap.hidden = true;
    }
  }

  function renderCrown(game) {
    var verdict = resolveThrone(game);

    setThrone('master', verdict.master, verdict.masterMeta, verdict.masterTeam);
    setThrone('peon', verdict.peon, verdict.peonMeta, verdict.peonTeam);

    $('verdictChip').textContent = verdict.chip;
    $('verdictChip').setAttribute('data-state', game.state);
    $('verdictText').innerHTML = verdict.headline;
    $('verdictDetail').textContent = verdict.detail;
    $('verdictMini').hidden = game.state === 'pre';
    $('miniAwayAbbr').textContent = game.away.abbr;
    $('miniAwayScore').textContent = game.away.score;
    $('miniHomeAbbr').textContent = game.home.abbr;
    $('miniHomeScore').textContent = game.home.score;

    if (game.state === 'post' && verdict.leader) {
      $('crownedLine').innerHTML = 'Crowned on ' + CONFIG.crown.label + ': <b>' +
        verdict.leader.location + ' ' + verdict.leader.score + '–' + verdict.trailer.score + ' ' +
        verdict.trailer.location + '</b>';
    }

    renderTribute(verdict, game);
  }

  /** The loser owes a song. When one is on file, the middle card plays it. */
  var tributeArmed = false;
  var tributeTracks = [];
  var tributeIndex = 0;

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) return '--:--';
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /** 'Week 5 \u00b7 Monday game', read off a name like peon-anthemW5b1.mp3. */
  function tributeTag(song) {
    if (song.tag) return song.tag;
    var first = (song.tracks && song.tracks.length) ? song.tracks[0].file : song.file;
    var m = /W(\d+)([ab])/i.exec(first || '');
    if (!m) return '';
    return 'Week ' + m[1] + ' \u00b7 ' +
      (m[2].toLowerCase() === 'a' ? 'Thursday' : 'Monday') + ' game';
  }

  /** One track or several, normalised to a list. */
  function trackList(song) {
    if (song.tracks && song.tracks.length) return song.tracks;
    if (song.file) return [{ file: song.file, title: song.title || '' }];
    return [];
  }

  function renderTribute(verdict, game) {
    var wrap = $('verdictTribute');
    if (!wrap) return;

    var song = currentSong();
    var known = verdict.master !== 'TBD' && verdict.peon !== 'TBD';
    tributeTracks = trackList(song);
    var hasSong = tributeTracks.length > 0 || !!song.url;
    var settled = game.state === 'post' && known && tributeChecked;

    // The card appears as soon as the crown is settled. Whether it holds a
    // player or just an IOU depends on whether a song has been handed in.
    wrap.hidden = !settled;
    if (!settled) return;
    wrap.setAttribute('data-state', hasSong ? 'ready' : 'owed');

    $('tributeTag').textContent = tributeTag(song);

    var aside = $('tributeAside');
    if (aside) {
      aside.textContent = song.aside || '';
      aside.hidden = !song.aside;
    }

    if (!hasSong) {
      $('tributeTitle').hidden = true;
      $('tributePlay').hidden = true;
      $('tributeSwitch').hidden = true;
      $('tributeTrack').hidden = true;
      $('tributeLink').hidden = true;
      $('tributeNote').textContent = verdict.peon + ' owes ' + verdict.master +
        ' a tribute. Nothing handed in yet \u2014 the studio is still quiet.';
      return;
    }

    $('tributePlay').hidden = false;
    $('tributeLabel').textContent = 'Play ' + verdict.peon + '\u2019s tribute';
    $('tributeNote').textContent = verdict.peon + ' lost the crown and paid up. Written for ' +
      verdict.master + '.';

    var link = $('tributeLink');
    link.hidden = !song.url;
    if (song.url) {
      link.href = song.url;
      link.textContent = 'Listen on ' + (song.host || 'the original') + ' \u2197';
    }

    buildSwitcher();
    showTrackTitle();
    if (tributeTracks.length) armTribute();
  }

  /** A row of pills, only when there is more than one track to choose between. */
  function buildSwitcher() {
    var box = $('tributeSwitch');
    box.innerHTML = '';
    box.hidden = tributeTracks.length < 2;
    if (box.hidden) return;

    tributeTracks.forEach(function (track, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tribute__pill' + (i === tributeIndex ? ' is-active' : '');
      b.textContent = track.short || ('Track ' + (i + 1));
      b.setAttribute('aria-pressed', String(i === tributeIndex));
      b.addEventListener('click', function () { selectTrack(i); });
      box.appendChild(b);
    });
  }

  function showTrackTitle() {
    var track = tributeTracks[tributeIndex];
    var title = track && track.title ? '\u201c' + track.title + '\u201d' : '';
    $('tributeTitle').textContent = title;
    $('tributeTitle').hidden = !title;
  }

  function selectTrack(i) {
    if (i === tributeIndex || !tributeTracks[i]) return;
    var audio = $('tributeAudio');
    var wasPlaying = !audio.paused;

    tributeIndex = i;
    audio.src = tributeTracks[i].file;
    $('tributeSeek').value = 0;
    $('tributeSeek').style.setProperty('--progress', '0%');
    $('tributeNow').textContent = '0:00';
    $('tributeDur').textContent = '--:--';

    buildSwitcher();
    showTrackTitle();
    if (wasPlaying) audio.play().catch(function () { /* the button is still there */ });
  }

  /** Wire the audio element once; a missing file falls back to the link. */
  function armTribute() {
    if (tributeArmed) return;
    tributeArmed = true;

    var wrap = $('verdictTribute');
    var audio = $('tributeAudio');
    var btn = $('tributePlay');
    var seek = $('tributeSeek');

    btn.addEventListener('click', function () {
      if (audio.paused) {
        audio.play().catch(function () {
          if (audio.paused) $('tributeLabel').textContent = 'Tap play once more';
        });
      } else {
        audio.pause();
      }
    });

    audio.addEventListener('play', function () {
      wrap.classList.add('is-playing');
      $('tributeLabel').textContent = 'Pause';
    });

    audio.addEventListener('pause', function () {
      wrap.classList.remove('is-playing');
      $('tributeLabel').textContent = 'Resume';
    });

    audio.addEventListener('ended', function () {
      wrap.classList.remove('is-playing');
      seek.value = 0;
      seek.style.setProperty('--progress', '0%');
      $('tributeNow').textContent = '0:00';

      // Roll straight into the next track when there is one.
      if (tributeIndex < tributeTracks.length - 1) {
        selectTrack(tributeIndex + 1);
        audio.play().catch(function () { /* leave it to the button */ });
      } else {
        $('tributeLabel').textContent = 'Play it again';
      }
    });

    // Playable straight away; duration catches up when the header is read.
    btn.disabled = false;
    $('tributeTrack').hidden = false;

    ['loadedmetadata', 'durationchange'].forEach(function (evt) {
      audio.addEventListener(evt, function () {
        $('tributeDur').textContent = fmtTime(audio.duration);
      });
    });

    audio.addEventListener('timeupdate', function () {
      if (!audio.duration) return;
      var pct = (audio.currentTime / audio.duration) * 100;
      seek.value = pct;
      seek.style.setProperty('--progress', pct + '%');
      $('tributeNow').textContent = fmtTime(audio.currentTime);
    });

    audio.addEventListener('error', function () {
      // No local file: the link below is still the way in.
      btn.disabled = true;
      $('tributeTrack').hidden = true;
      $('tributeLabel').textContent = 'Play the tribute';
    });

    seek.addEventListener('input', function () {
      if (!audio.duration) return;
      audio.currentTime = (seek.value / 100) * audio.duration;
      seek.style.setProperty('--progress', seek.value + '%');
    });

    audio.src = tributeTracks[tributeIndex].file;
  }

  /* ================================================ THE UPCOMING GAME */

  function kickoffMs(game) {
    var iso = (game && game.date) || CONFIG.upcoming.kickoffISO;
    var t = Date.parse(iso);
    return isNaN(t) ? Date.parse(CONFIG.upcoming.kickoffISO) : t;
  }

  function lockMs(game) {
    return kickoffMs(game) - CONFIG.upcoming.lockMinutesBefore * 60000;
  }

  var latestUpcoming = null;

  function renderUpcoming(game) {
    latestUpcoming = game;
    var board = $('board');
    board.setAttribute('data-state', game.state);

    var leader = game.away.score === game.home.score ? null
      : (game.away.score > game.home.score ? game.away : game.home);

    ['away', 'home'].forEach(function (side) {
      var team = game[side];
      var col = $(side === 'away' ? 'awayCol' : 'homeCol');
      if (team.logo) $(side + 'Logo').src = team.logo;
      $(side + 'Logo').alt = team.displayName + ' logo';
      $(side + 'City').textContent = team.location;
      $(side + 'Team').textContent = team.name;
      $(side + 'Record').textContent = team.record || ' ';
      $(side + 'Score').textContent = game.state === 'pre' ? '–' : team.score;

      var tag = $(side + 'Tag');
      var leading = leader && leader.abbr === team.abbr && game.state !== 'pre';
      tag.hidden = !leading;
      tag.textContent = game.state === 'post' ? 'Winner' : 'Leading';
      col.classList.toggle('is-trailing',
        game.state !== 'pre' && !!leader && leader.abbr !== team.abbr);
    });

    $('gameState').textContent = game.state === 'in' ? 'Live now'
      : (game.state === 'post' ? 'Final' : 'Scheduled');
    $('gameClock').textContent = game.state === 'pre'
      ? CONFIG.upcoming.kickoffLabel : (game.detail || game.shortDetail || '');
    if (game.venue) $('gameVenue').textContent = game.venue;

    var cd = $('cdLabel');
    if (cd) {
      var where = game.venue && game.venue.indexOf('\u00b7') > -1
        ? game.venue.split('\u00b7')[1].trim().split(',')[0].trim() : '';
      cd.textContent = where ? 'until kickoff in ' + where : 'until kickoff';
    }
    if (game.tv) $('gameTv').textContent = game.tv;

    var pct = game.state === 'post' ? 100 : Math.min(100, Math.round(((game.period || 0) / 4) * 100));
    $('gameBarFill').style.width = (game.state === 'pre' ? 0 : pct) + '%';

    var pulse = $('navPulse');
    pulse.setAttribute('data-state',
      game.state === 'in' ? 'live' : (game.state === 'post' ? 'final' : 'idle'));
    $('navStatus').textContent = game.state === 'pre'
      ? new Date(kickoffMs(game)).toLocaleDateString([], { weekday: 'short' }) +
        ' · ' + CONFIG.upcoming.kickoffLabel
      : (game.state === 'in' ? 'Live · ' : 'Final · ') +
        game.away.abbr + ' ' + game.away.score + ' – ' + game.home.abbr + ' ' + game.home.score;

    $('updatedStamp').textContent = 'Updated ' +
      new Date(game.fetchedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    $('boardNote').hidden = true;

    tickCountdown();
    renderPick();
  }

  function renderError(err, cached) {
    $('navPulse').setAttribute('data-state', 'error');
    $('navStatus').textContent = 'Score unavailable';

    var note = $('boardNote');
    note.hidden = false;
    note.innerHTML = 'Live feed unreachable (' + String(err.message || err) + '). ' +
      (cached ? 'Showing the last data this browser saw. ' : '') +
      'Check the <a href="' + CONFIG.upcoming.gameLinks.gamecast + '" target="_blank" rel="noopener">ESPN Gamecast</a> ' +
      'or <a href="https://www.nfl.com/scores/" target="_blank" rel="noopener">NFL.com</a>.';
  }

  function refresh() {
    var btn = $('refreshBtn');
    btn.disabled = true;

    var crownJob = fetchGame(CONFIG.crown)
      .then(function (game) { save(STORE.crown, game); renderCrown(game); })
      .catch(function () {
        var cached = load(STORE.crown, null);
        if (cached) renderCrown(cached);
      });

    var upcomingJob = fetchGame(CONFIG.upcoming)
      .then(function (game) { save(STORE.upcoming, game); renderUpcoming(game); })
      .catch(function (err) {
        var cached = load(STORE.upcoming, null);
        if (cached) renderUpcoming(cached);
        renderError(err, !!cached);
      });

    var syncJob = DB.sync().then(function () {
      // Someone else may have picked, posted or voted since the last tick.
      renderIdentity();
    });

    return Promise.all([crownJob, upcomingJob, syncJob]).then(function () { btn.disabled = false; });
  }

  /* ================================================================ CLOCK */

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function tickCountdown() {
    var now = Date.now();
    var kick = kickoffMs(latestUpcoming);
    var lock = lockMs(latestUpcoming);
    var left = kick - now;
    var wrap = $('countdown');

    if (left <= 0) {
      $('cdD').textContent = '00'; $('cdH').textContent = '00';
      $('cdM').textContent = '00'; $('cdS').textContent = '00';
      wrap.setAttribute('data-state', 'locked');
      $('cdLabel').textContent = latestUpcoming && latestUpcoming.state === 'post'
        ? 'Final in ' + CONFIG.upcoming.teams[Object.keys(CONFIG.upcoming.teams)[1]].city
        : 'Kickoff has arrived';
    } else {
      var secs = Math.floor(left / 1000);
      $('cdD').textContent = pad(Math.floor(secs / 86400));
      $('cdH').textContent = pad(Math.floor(secs / 3600) % 24);
      $('cdM').textContent = pad(Math.floor(secs / 60) % 60);
      $('cdS').textContent = pad(secs % 60);
      wrap.setAttribute('data-state', 'running');

      var toLock = lock - now;
      $('cdLabel').textContent = toLock > 0
        ? 'until kickoff · ballot seals in ' + humanGap(toLock)
        : 'until kickoff · the ballot is already sealed';
    }

    // lock chip
    var chip = $('lockChip');
    var lockLeft = lock - now;
    if (lockLeft <= 0) {
      chip.setAttribute('data-state', 'closed');
      chip.textContent = 'Ballot sealed';
    } else if (lockLeft < 6 * 3600000) {
      chip.setAttribute('data-state', 'closing');
      chip.textContent = 'Closes in ' + humanGap(lockLeft);
    } else {
      chip.setAttribute('data-state', 'open');
      chip.textContent = 'Ballot open';
    }
  }

  function humanGap(ms) {
    var mins = Math.max(1, Math.round(ms / 60000));
    if (mins < 60) return mins + 'm';
    var hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + 'h ' + (mins % 60) + 'm';
    return Math.floor(hrs / 24) + 'd ' + (hrs % 24) + 'h';
  }

  function isLocked() { return Date.now() >= lockMs(latestUpcoming); }

  /* ================================================================== DB

     One store with two backends.

     Offline (CONFIG.api.base empty) everything lives in localStorage, exactly
     as it did before the Worker existed: it survives refreshes but never
     leaves the device.

     Online it all lives in Cloudflare KV behind the sync Worker, so DrJ's
     pick, the ledger, the takes and the votes are the same on every device.
     Writes carry a signed token; reads are public.

     Both backends are normalised to one shape so nothing downstream cares:
       { pick, ledger, takes, votes, fan }
     ====================================================================== */

  var DB = {
    online: !!(CONFIG.api && CONFIG.api.base),
    reachable: null,          // null = not tried yet
    state: { pick: null, ledger: [], takes: [], votes: {}, fan: {} },
    rules: null,              // server-declared picker/lockAt, when online
    session: null
  };

  function apiUrl(path) {
    return String(CONFIG.api.base).replace(/\/+$/, '') + path;
  }

  function apiCall(path, opts) {
    opts = opts || {};
    var headers = { 'Content-Type': 'application/json' };
    if (DB.session && DB.session.token) headers.Authorization = 'Bearer ' + DB.session.token;

    return fetch(apiUrl(path), {
      method: opts.method || 'GET',
      headers: headers,
      cache: 'no-store',
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          // A rejected token is a dead token. Clear it so the page stops
          // claiming to be signed in while every write fails behind the scenes.
          if (res.status === 401 && path !== '/login' && path !== '/register') {
            DB.logout();
          }
          var err = new Error(data.error || ('http_' + res.status));
          err.status = res.status;
          err.data = data;
          throw err;
        }
        return data;
      });
    });
  }

  /** Local storage shaped like the server payload. */
  function localState() {
    var fan = load(STORE.fan, null) || {};
    var counts = {};
    fanKeys().forEach(function (k) { if (fan[k]) counts[k] = fan[k]; });

    return {
      pick: load(STORE.pick, null),
      ledger: load(STORE.ledger, []),
      takes: load(STORE.takes, []),
      votes: load(STORE.votes, {}),
      fan: { counts: counts, mine: fan.choice || null }
    };
  }

  DB.loadSession = function () {
    DB.session = load(STORE.session, null);
    // A token from a previous deploy of the Worker is no use offline, and a
    // bare offline session is no use online.
    if (DB.online && DB.session && !DB.session.token) DB.session = null;
    // Tokens last 30 days. An expired one would sit there looking signed in
    // while every write came back 401, so retire it up front.
    if (DB.session && DB.session.exp && Date.now() > DB.session.exp) {
      DB.logout();
      DB.sessionExpired = true;
    }
    return DB.session;
  };

  DB.sync = function () {
    if (!DB.online) {
      DB.state = localState();
      DB.reachable = true;
      return Promise.resolve(DB.state);
    }
    return apiCall('/state?game=' + encodeURIComponent(EVT))
      .then(function (data) {
        var s = data.state || {};
        DB.state = {
          pick: s.pick || null,
          ledger: s.ledger || [],
          takes: s.takes || [],
          votes: s.votes || {},
          fan: { counts: (s.fan && s.fan.counts) || {}, byUser: (s.fan && s.fan.byUser) || {} }
        };
        DB.rules = data.rules || null;
        DB.reachable = true;
        return DB.state;
      })
      .catch(function () {
        DB.reachable = false;
        return DB.state;
      });
  };

  DB.login = function (user, pass) {
    if (!DB.online) {
      var key = String(user || '').trim().toLowerCase();
      var entry = CONFIG.users[key];
      if (!entry || entry.pass !== pass) return Promise.resolve(null);
      DB.session = { who: entry.who, at: Date.now() };
      save(STORE.session, DB.session);
      return Promise.resolve(DB.session);
    }
    return apiCall('/login', { method: 'POST', body: { user: user, pass: pass } })
      .then(function (data) {
        DB.session = { who: data.who, token: data.token, at: Date.now(), exp: data.exp || 0 };
        save(STORE.session, DB.session);
        return DB.session;
      })
      .catch(function () { return null; });
  };

  DB.register = function (user, pass) {
    if (!DB.online) {
      return Promise.resolve({ error: 'offline', message: 'Accounts need the sync service.' });
    }
    return apiCall('/register', { method: 'POST', body: { user: user, pass: pass } })
      .then(function (data) {
        DB.session = { who: data.who, token: data.token, at: Date.now() };
        save(STORE.session, DB.session);
        return DB.session;
      })
      .catch(function (err) {
        return { error: (err.data && err.data.error) || err.message,
                 message: (err.data && err.data.message) || 'That did not work.' };
      });
  };

  DB.logout = function () {
    DB.session = null;
    try { localStorage.removeItem(STORE.session); } catch (e) { /* ignore */ }
  };

  DB.castPick = function (team) {
    if (!DB.session) return Promise.reject(new Error('unauthorized'));

    if (!DB.online) {
      var prev = DB.state.pick;
      var record = {
        team: team, by: DB.session.who, at: Date.now(),
        changes: prev ? (prev.changes || 0) + 1 : 0
      };
      var rows = DB.state.ledger.slice();
      rows.push({
        at: Date.now(), who: DB.session.who,
        kind: prev ? 'changed' : 'cast',
        from: prev ? prev.team : null, to: team
      });
      save(STORE.pick, record);
      save(STORE.ledger, rows);
      DB.state.pick = record;
      DB.state.ledger = rows;
      return Promise.resolve(DB.state);
    }

    return apiCall('/pick', { method: 'POST', body: { game: EVT, team: team } })
      .then(function () { return DB.sync(); });
  };

  DB.addTake = function (text) {
    if (!DB.online) {
      var mine = DB.state.takes.slice();
      mine.push({ id: 'u' + Date.now(), text: text, createdAt: Date.now() });
      save(STORE.takes, mine);
      DB.state.takes = mine;
      return Promise.resolve(DB.state);
    }
    if (!DB.session) return Promise.reject(new Error('unauthorized'));
    return apiCall('/take', { method: 'POST', body: { game: EVT, text: text } })
      .then(function () { return DB.sync(); });
  };

  DB.voteTake = function (id, dir) {
    if (!DB.online) {
      var votes = load(STORE.votes, {});
      votes[id] = votes[id] === dir ? 0 : dir;
      save(STORE.votes, votes);
      DB.state.votes = votes;
      return Promise.resolve(DB.state);
    }
    if (!DB.session) return Promise.reject(new Error('unauthorized'));
    var next = DB.myVote(id) === dir ? 0 : dir;
    return apiCall('/vote', { method: 'POST', body: { game: EVT, id: id, dir: next } })
      .then(function () { return DB.sync(); });
  };

  DB.castFan = function (team) {
    if (!DB.online) {
      var fan = load(STORE.fan, null) || { choice: null };
      fanKeys().forEach(function (k) { if (typeof fan[k] !== 'number') fan[k] = 0; });
      if (fan.choice === team) return Promise.resolve(DB.state);
      if (fan.choice) fan[fan.choice] = Math.max(0, fan[fan.choice] - 1);
      fan[team] += 1;
      fan.choice = team;
      save(STORE.fan, fan);
      DB.state = localState();
      return Promise.resolve(DB.state);
    }
    if (!DB.session) return Promise.reject(new Error('unauthorized'));
    return apiCall('/fan', { method: 'POST', body: { game: EVT, team: team } })
      .then(function () { return DB.sync(); });
  };

  /* ---- shape helpers, so renderers never branch on the backend ---- */

  /** Net score contributed by stored votes for one take. */
  DB.voteSum = function (id) {
    var v = DB.state.votes[id];
    if (v == null) return 0;
    if (typeof v === 'number') return v;                 // offline: one voter
    return Object.keys(v).reduce(function (n, who) { return n + (v[who] || 0); }, 0);
  };

  /** This viewer's own direction on a take: 1, -1 or 0. */
  DB.myVote = function (id) {
    var v = DB.state.votes[id];
    if (v == null) return 0;
    if (typeof v === 'number') return v;
    if (!DB.session) return 0;
    return v[DB.session.who] || 0;
  };

  DB.fanCount = function (team) {
    return (DB.state.fan.counts && DB.state.fan.counts[team]) || 0;
  };

  DB.myFan = function () {
    if (!DB.online) return DB.state.fan.mine || null;
    if (!DB.session) return null;
    return (DB.state.fan.byUser && DB.state.fan.byUser[DB.session.who]) || null;
  };

  /** Writes need an identity only when there is a server to talk to. */
  DB.needsLoginToPost = function () { return DB.online && !DB.session; };

  function syncChipText() {
    var chip = $('syncChip');
    if (!chip) return;
    if (!DB.online) {
      chip.setAttribute('data-state', 'local');
      chip.textContent = 'This device only';
      chip.title = 'No sync server configured — picks and takes stay in this browser.';
    } else if (DB.reachable === false) {
      chip.setAttribute('data-state', 'down');
      chip.textContent = 'Sync offline';
      chip.title = 'The sync service did not answer. Showing the last data this browser received.';
    } else {
      chip.setAttribute('data-state', 'synced');
      chip.textContent = 'Synced';
      chip.title = 'Picks, takes and votes are shared across devices.';
    }
  }

  /* ======================================================= NAV SIGN-IN */

  var navMode = 'signin';   // or 'signup'

  function setNavMode(mode) {
    navMode = mode;
    var signup = mode === 'signup';
    $('navAuthTitle').textContent = signup
      ? 'Create an account'
      : (DB.online ? 'Sign in to pick, post and vote' : 'Sign in to file a pick');
    $('navAuthSubmit').textContent = signup ? 'Create account' : 'Sign in';
    $('navAuthSwitch').textContent = signup
      ? 'Already have an account? Sign in'
      : 'New here? Create an account';
    $('navAuthHint').hidden = !signup;
    $('navAuthError').hidden = true;
    $('navUser').setAttribute('autocomplete', signup ? 'off' : 'username');
    $('navPass').setAttribute('autocomplete', signup ? 'new-password' : 'current-password');
  }

  function navAuthOpen(open) {
    var panel = $('navAuthPanel');
    var btn = $('navAuthBtn');
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', String(!!open));
    if (open) {
      renderNavAuth();
      setNavMode(navMode);
      var first = DB.session ? null : $('navUser');
      if (first) setTimeout(function () { first.focus(); }, 30);
    }
  }

  function renderNavAuth() {
    var wrap = $('navAuth');
    var s = DB.session;

    wrap.classList.toggle('is-in', !!s);
    $('navAuthLabel').textContent = s ? s.who : 'Sign in';
    $('navAuthForm').hidden = !!s;
    $('navAuthSigned').hidden = !s;

    if (s) {
      $('navAuthWho').textContent = s.who;
      $('navAuthNote').textContent = s.who === CONFIG.upcoming.picker
        ? 'It is your turn to pick this week.'
        : CONFIG.upcoming.picker + ' picks this week; you get the other team.';
    } else {
      $('navAuthTitle').textContent = DB.online
        ? 'Sign in to pick, post and vote'
        : 'Sign in to file a pick';
    }
  }

  /** Everything that depends on who is signed in. */
  function renderIdentity() {
    renderNavAuth();
    renderLedger();
    renderFeed();
    renderFanPoll();
    renderPick();
  }

  function submitLogin(userEl, passEl, errEl, btnEl, onDone) {
    if (btnEl) btnEl.disabled = true;
    return DB.login(userEl.value, passEl.value).then(function (s) {
      if (btnEl) btnEl.disabled = false;
      if (!s) {
        errEl.hidden = false;
        errEl.textContent = DB.online && DB.reachable === false
          ? 'The sync service did not answer, so the login could not be checked.'
          : 'That login and password do not match anyone on the roster.';
        return false;
      }
      errEl.hidden = true;
      passEl.value = '';
      return DB.sync().then(function () {
        renderIdentity();
        if (onDone) onDone();
        return true;
      });
    });
  }

  function wireNavAuth() {
    var btn = $('navAuthBtn');
    var panel = $('navAuthPanel');

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      navAuthOpen(panel.hidden);
    });

    panel.addEventListener('click', function (e) { e.stopPropagation(); });

    document.addEventListener('click', function () {
      if (!panel.hidden) navAuthOpen(false);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) {
        navAuthOpen(false);
        btn.focus();
      }
    });

    $('navAuthSwitch').addEventListener('click', function () {
      setNavMode(navMode === 'signup' ? 'signin' : 'signup');
      $('navUser').focus();
    });

    $('navAuthForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var err = $('navAuthError');
      var btn = $('navAuthSubmit');

      if (navMode === 'signin') {
        submitLogin($('navUser'), $('navPass'), err, btn, function () { navAuthOpen(false); });
        return;
      }

      btn.disabled = true;
      DB.register($('navUser').value, $('navPass').value).then(function (result) {
        btn.disabled = false;
        if (!result || result.error) {
          err.hidden = false;
          err.textContent = (result && result.message) || 'That did not work.';
          return;
        }
        err.hidden = true;
        $('navPass').value = '';
        setNavMode('signin');
        DB.sync().then(function () {
          renderIdentity();
          navAuthOpen(false);
        });
      });
    });

    $('navSignOut').addEventListener('click', function () {
      DB.logout();
      marked = null;
      navAuthOpen(false);
      renderIdentity();
    });
  }

  /* ============================================================== THE PICK */

  function session() { return DB.session; }
  function currentPick() { return DB.state.pick; }
  function ledger() { return DB.state.ledger || []; }

  function teamOf(abbr) { return CONFIG.upcoming.teams[abbr] || { full: abbr, name: abbr, logo: '' }; }

  function otherTeam(abbr) {
    var keys = Object.keys(CONFIG.upcoming.teams);
    return keys[0] === abbr ? keys[1] : keys[0];
  }

  var marked = null;   // team marked on the ballot but not yet sealed

  function setStage(stage) { $('pickStage').setAttribute('data-stage', stage); }

  function showPanels(which) {
    ['authPanel', 'ballotPanel', 'tubePanel', 'revealPanel', 'closedPanel'].forEach(function (id) {
      $(id).hidden = (id !== which);
    });
  }

  /** One place decides what the pick section looks like. */
  function renderPick(stageOverride) {
    var s = session();
    var pick = currentPick();
    var locked = isLocked();

    // Whose turn it is is configuration, not copy. This line used to be
    // hand-written in the HTML, so it read "DrJ chooses" on every Monday
    // game from September on, while the ballot itself was MW's.
    var intro = $('pickIntro');
    if (intro) {
      intro.innerHTML = 'This week <b>' + CONFIG.upcoming.picker + '</b> chooses. <b>' +
        CONFIG.upcoming.rival + '</b> inherits whatever is left on the table. ' +
        'The ballot seals two hours before kickoff.';
    }

    if (stageOverride === 'transit') { setStage('transit'); showPanels('tubePanel'); return; }

    // Locked with no pick on file: nothing to do but say so.
    if (locked && !pick) {
      setStage('closed');
      showPanels('closedPanel');
      $('closedHint').textContent = 'Voting closed two hours before kickoff and no pick was filed.';
      return;
    }

    if (pick) {
      setStage('result');
      showPanels('revealPanel');
      renderReveal(pick, locked);
      return;
    }

    if (!s) {
      setStage('auth');
      showPanels('authPanel');
      if (DB.sessionExpired) {
        var err = $('authError');
        err.hidden = false;
        err.textContent = 'Your sign-in expired. Sign in again to file a pick.';
        DB.sessionExpired = false;
      }
      return;
    }

    setStage('ballot');
    showPanels('ballotPanel');
    $('whoName').textContent = s.who;

    var isPicker = s.who === CONFIG.upcoming.picker;
    var note = $('spectatorNote');
    note.hidden = isPicker;
    if (!isPicker) {
      note.innerHTML = '<b>' + s.who + '</b>, this one is not yours. ' + CONFIG.upcoming.picker +
        ' picks this week and you inherit whatever is left. You can watch, but the pen stays capped.';
    }

    Array.prototype.forEach.call(document.querySelectorAll('.choice'), function (btn) {
      btn.disabled = !isPicker;
      btn.classList.toggle('is-marked', marked === btn.getAttribute('data-team'));
    });

    var paper = $('paper');
    paper.classList.remove('is-sealing');
    paper.classList.toggle('is-signed', !!marked && isPicker);
    $('paperSig').textContent = marked && isPicker ? s.who : '';

    $('sealBtn').disabled = !isPicker || !marked;
    $('ballotHint').classList.remove('pick__hint--error');
    $('ballotHint').textContent = !isPicker
      ? 'Only ' + CONFIG.upcoming.picker + ' can file a ballot this week.'
      : (marked ? 'Signed. Send it down the tube.' : 'Mark a team to sign the ballot.');
  }

  function renderReveal(pick, locked) {
    var team = teamOf(pick.team);
    var other = teamOf(otherTeam(pick.team));

    $('revealLogo').src = team.logo;
    $('revealLogo').alt = team.full + ' logo';
    $('revealTeam').textContent = team.full;
    $('revealBy').textContent = pick.by;
    $('revealOther').textContent = CONFIG.upcoming.rival + ' gets the ' + other.full + '.';

    var when = new Date(pick.at);
    $('revealStamp').textContent = 'Filed ' + when.toLocaleString([], {
      weekday: 'short', hour: 'numeric', minute: '2-digit'
    }) + (pick.changes ? ' · changed ' + pick.changes + (pick.changes === 1 ? ' time' : ' times') : '');

    var s = session();
    var canChange = !locked && s && s.who === CONFIG.upcoming.picker;
    $('changeBtn').hidden = !canChange;
    $('changeBtn').textContent = 'Change the pick';

    // Re-run the zoom so a fresh delivery lands with impact.
    var card = $('revealCard');
    card.style.animation = 'none';
    void card.offsetWidth;
    card.style.animation = '';

    // Mirror the decision up in the hero strip.
    var sides = Object.keys(CONFIG.upcoming.teams);
    $('nextUpText').innerHTML = teamOf(sides[0]).name + ' at ' + teamOf(sides[1]).name +
      ' &middot; <b>' + pick.by + '</b> picked the <b>' + team.name + '</b>';
  }

  /* ---- the delivery animation ---- */

  var TRANSIT_MS = 3400;
  var transitTimers = [];

  function clearTransit() {
    transitTimers.forEach(clearTimeout);
    transitTimers = [];
  }

  function runDelivery(onDone) {
    clearTransit();
    var paper = $('paper');
    paper.classList.add('is-sealing');
    $('tubeStatus').textContent = 'Sealing the ballot…';

    transitTimers.push(setTimeout(function () {
      renderPick('transit');
      $('tubeStatus').textContent = 'Ballot in the tube…';

      var motion = $('podMotion');
      if (motion && typeof motion.beginElement === 'function') {
        try { motion.beginElement(); } catch (e) { /* SMIL unavailable; the timer still carries us */ }
      }

      transitTimers.push(setTimeout(function () {
        $('tubeStatus').textContent = 'Delivered to the vault';
        transitTimers.push(setTimeout(onDone, 500));
      }, TRANSIT_MS));
    }, 560));
  }

  function castPick(team) {
    var s = session();
    if (!s || s.who !== CONFIG.upcoming.picker) return;
    if (isLocked()) { renderPick(); return; }

    // Start the delivery immediately; the write rides along with it.
    var written = DB.castPick(team).then(function () { return true; }, function (err) { return err; });

    runDelivery(function () {
      written.then(function (result) {
        marked = null;
        renderLedger();

        if (result === true) {
          renderPick();
          return;
        }

        // The write failed. renderPick is about to drop us back on the ballot,
        // so the message has to land there, not in the hidden reveal panel.
        var why = (result && result.message) || 'write_failed';
        var note = why === 'ballot_sealed'
            ? 'The ballot sealed before that landed. The pick was not saved.'
          : why === 'not_your_turn'
            ? 'The server says it is not your turn this week. The pick was not saved.'
          : why === 'unauthorized'
            ? 'Your sign-in expired, so the pick was not saved. Sign in again and re-send it.'
          : 'The pick could not be saved. Check your connection and try again.';

        renderIdentity();
        showPickError(note);
      });
    });
  }

  /** Put a failure in front of whoever just pressed the button. */
  function showPickError(message) {
    var hint = $('ballotHint');
    if (hint && !$('ballotPanel').hidden) {
      hint.textContent = message;
      hint.classList.add('pick__hint--error');
      return;
    }
    // Signed out by the failure: the auth panel is showing instead.
    var err = $('authError');
    if (err) {
      err.hidden = false;
      err.textContent = message;
    }
  }

  /* ---- ledger ---- */

  // A late ballot filed through the worker's override route reads as what it
  // is. Anything unrecognised falls back to a plain cast.
  var LEDGER_BADGE = { changed: 'Changed', override: 'Filed late', locked: 'Locked' };

  function renderLedger() {
    var rows = ledger().slice().reverse();   // newest first
    syncChipText();
    var list = $('ledgerList');
    list.innerHTML = '';

    $('ledgerCount').textContent = rows.length + (rows.length === 1 ? ' entry' : ' entries');

    if (!rows.length) {
      var empty = document.createElement('li');
      empty.className = 'ledger__empty';
      empty.textContent = 'No ballot filed yet for this game.';
      list.appendChild(empty);
      return;
    }

    rows.forEach(function (row) {
      var li = document.createElement('li');
      li.className = 'ledger__row';

      var badge = document.createElement('span');
      badge.className = 'ledger__badge';
      badge.setAttribute('data-kind', row.kind);
      badge.textContent = LEDGER_BADGE[row.kind] || 'Cast';

      var what = document.createElement('span');
      what.className = 'ledger__what';
      var toName = teamOf(row.to).full;
      what.innerHTML = row.from
        ? '<b>' + row.who + '</b> moved off the ' + teamOf(row.from).name + ' to the <b>' + toName + '</b>'
        : '<b>' + row.who + '</b> picked the <b>' + toName + '</b>';

      var when = document.createElement('span');
      when.className = 'ledger__when';
      when.textContent = new Date(row.at).toLocaleString([], {
        month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
      });

      li.appendChild(badge);
      li.appendChild(what);
      li.appendChild(when);

      // An entry filed out of band carries its own explanation. Built as a
      // text node rather than innerHTML: the note is the one part of a row
      // that is not generated by the worker.
      if (row.note) {
        var note = document.createElement('span');
        note.className = 'ledger__note';
        note.textContent = row.note;
        li.appendChild(note);
      }

      list.appendChild(li);
    });
  }

  function ledgerText() {
    var rows = ledger();
    if (!rows.length) return 'Football Master ledger — no entries yet.';
    var sides = Object.keys(CONFIG.upcoming.teams);
    var matchup = teamOf(sides[0]).name + ' at ' + teamOf(sides[1]).name;
    return ['Football Master — ballot ledger',
            CONFIG.upcoming.label + ' · ' + matchup, ''].concat(
      rows.map(function (r, i) {
        return (i + 1) + '. ' + new Date(r.at).toLocaleString() + ' — ' + r.who + ' ' +
          (r.kind === 'changed' ? 'changed to ' : 'picked ') + teamOf(r.to).full +
          (r.from ? ' (was ' + teamOf(r.from).full + ')' : '') +
          (r.note ? ' [' + r.note + ']' : '');
      })
    ).join('\n');
  }

  function copyLedger() {
    var text = ledgerText();
    var btn = $('ledgerCopy');
    var done = function () {
      var old = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(function () { btn.textContent = old; }, 1600);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }

    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* nothing else to try */ }
      document.body.removeChild(ta);
    }
  }

  /* ---- auth ---- */

  function signOut() {
    DB.logout();
    marked = null;
    renderIdentity();
  }

  /* ============================================================= FAN POLL */

  function fanKeys() { return Object.keys(CONFIG.upcoming.teams); }   // away first, then home

  function renderFanPoll() {
    var k = fanKeys();
    var mine = DB.myFan();
    var a = DB.fanCount(k[0]);
    var h = DB.fanCount(k[1]);
    var total = a + h;
    var aPct = total ? Math.round((a / total) * 100) : 50;

    $('ballotFill').style.width = aPct + '%';
    $('ballotAwayPct').textContent = aPct + '%';
    $('ballotHomePct').textContent = (total ? 100 - aPct : 50) + '%';
    $('ballotTotal').textContent = total + (total === 1 ? ' vote' : ' votes');
    $('fanHint').textContent = DB.needsLoginToPost()
      ? 'Sign in under The Pick to vote \u2014 tallies are shared between you two.'
      : (mine ? 'You picked the ' + teamOf(mine).name + '. Tap the other side to switch.'
              : (DB.online ? 'Tap a side to vote. Tallies are shared across devices.'
                           : 'Tap a side to vote. Tallies are stored in your browser.'));

    Array.prototype.forEach.call(document.querySelectorAll('[data-ballot]'), function (el) {
      var isMine = mine === el.getAttribute('data-ballot');
      el.classList.toggle('is-voted', isMine);
      el.setAttribute('aria-pressed', String(isMine));
    });
  }

  function castFanVote(choice) {
    if (DB.needsLoginToPost()) { nudgeLogin(); return; }
    DB.castFan(choice).then(renderFanPoll, function () { renderFanPoll(); });
  }

  /** A write needs an identity: open the sign-in right where they are. */
  function nudgeLogin() {
    // Deferred: this runs inside a click, and the document-level handler that
    // closes the panel is still bubbling. Opening now would be undone instantly.
    setTimeout(function () { navAuthOpen(true); }, 0);
    var err = $('navAuthError');
    err.hidden = false;
    err.textContent = 'Sign in first \u2014 posts and votes are shared, so they carry your name.';
    $('navAuth').scrollIntoView({ block: 'nearest' });
  }

  /* ========================================================== VOTING FLOOR */

  var HOUR = 3600000;

  // Seeded debate topics. Scores are demo starting values; real votes stack on top.
  var SEED_TAKES = [
    { id: 'w22a', text: 'Thirty eight to twenty in Tampa. MW called Carolina, Carolina ran away with it, and the crown is back.', side: 'MW', base: 39, agoH: 3, link: 'https://www.espn.com/nfl/game/_/gameId/401873094', linkLabel: 'How it ended' },
    { id: 'w22b', text: 'And a song finally landed. The first tribute handed in since the ninth of November, and it is one of DrJ’s.', side: 'MW', base: 35, agoH: 5, link: '#verdict', linkLabel: 'Hear it' },
    { id: 'w22c', text: 'Five of the last six picks have gone MW’s way. Both of the ones that did not were Thursdays.', side: 'MW', base: 30, agoH: 7, link: '#throne', linkLabel: 'The throne' },
    { id: 'w22d', text: 'Kansas City are 8-3 and have not lost at home all year. They are not at home on Thursday.', side: null, base: 26, agoH: 9, link: 'https://www.espn.com/nfl/team/_/name/kc/kansas-city-chiefs', linkLabel: 'Chiefs hub' },
    { id: 'w22e', text: 'The Rams are 7-4 and four and one on the road, which is a strange way to be a home team. SoFi decides it.', side: null, base: 22, agoH: 11, link: 'https://www.espn.com/nfl/team/_/name/lar/los-angeles-rams', linkLabel: 'Rams hub' },
    { id: 'w22f', text: 'Five still owed between them — three from DrJ, two from MW — and the studio has been quiet since October.', side: null, base: 18, agoH: 13, link: CONFIG.upcoming.gameLinks.pbp, linkLabel: 'Play-by-play' }
  ];

  var sortMode = 'hot';

  function allTakes() {
    var now = Date.now();
    var seeded = SEED_TAKES.map(function (t) {
      return {
        id: t.id, text: t.text, side: t.side, base: t.base,
        createdAt: now - t.agoH * HOUR, link: t.link, linkLabel: t.linkLabel
      };
    });
    var posted = (DB.state.takes || []).map(function (t) {
      return {
        id: t.id, text: t.text,
        side: t.by || 'You',            // shared takes carry their author
        base: 1, createdAt: t.createdAt, link: null, linkLabel: null,
        masked: !!t.masked
      };
    });
    return seeded.concat(posted);
  }

  function scoreOf(take) { return take.base + DB.voteSum(take.id); }

  function sortTakes(takes) {
    var now = Date.now();
    return takes.slice().sort(function (a, b) {
      if (sortMode === 'new') return b.createdAt - a.createdAt;
      if (sortMode === 'top') return scoreOf(b) - scoreOf(a);
      var hot = function (t) {
        var hours = Math.max(0.5, (now - t.createdAt) / HOUR);
        return scoreOf(t) / Math.pow(hours + 2, 0.55);
      };
      return hot(b) - hot(a);
    });
  }

  function timeAgo(ts) {
    var mins = Math.max(1, Math.round((Date.now() - ts) / 60000));
    if (mins < 60) return mins + 'm ago';
    var hrs = Math.round(mins / 60);
    if (hrs < 24) return hrs + 'h ago';
    return Math.round(hrs / 24) + 'd ago';
  }

  function renderFeed() {
    var list = sortTakes(allTakes());
    var feed = $('feed');
    feed.innerHTML = '';

    var composer = $('takeInput');
    var locked = DB.needsLoginToPost();
    composer.placeholder = locked
      ? 'Sign in under The Pick to post a take\u2026'
      : 'Drop your hot take on Thursday\u2019s game\u2026';

    var note = $('feedNote');
    if (note) {
      note.textContent = !DB.online
        ? 'Takes and votes are saved in this browser only.'
        : (DB.reachable === false
            ? 'The sync service is not answering, so this is the last shared copy this browser saw.'
            : 'Takes and votes are shared \u2014 you both see the same board.');
    }

    list.forEach(function (take, index) {
      var li = document.createElement('li');
      li.className = 'take' + (index === 0 ? ' is-top' : '');

      var votesWrap = document.createElement('div');
      votesWrap.className = 'take__votes';

      var up = document.createElement('button');
      up.type = 'button';
      up.className = 'vote vote--up';
      up.innerHTML = '&#9650;';
      up.title = 'Upvote';
      up.setAttribute('aria-label', 'Upvote: ' + take.text);
      up.setAttribute('aria-pressed', String(DB.myVote(take.id) === 1));

      var scoreEl = document.createElement('span');
      scoreEl.className = 'take__score';
      scoreEl.textContent = scoreOf(take);

      var down = document.createElement('button');
      down.type = 'button';
      down.className = 'vote vote--down';
      down.innerHTML = '&#9660;';
      down.title = 'Downvote';
      down.setAttribute('aria-label', 'Downvote: ' + take.text);
      down.setAttribute('aria-pressed', String(DB.myVote(take.id) === -1));

      up.addEventListener('click', function () { vote(take.id, 1); });
      down.addEventListener('click', function () { vote(take.id, -1); });

      votesWrap.appendChild(up);
      votesWrap.appendChild(scoreEl);
      votesWrap.appendChild(down);

      var body = document.createElement('div');
      body.className = 'take__body';

      var text = document.createElement('p');
      text.className = 'take__text';
      text.textContent = take.text;

      var meta = document.createElement('div');
      meta.className = 'take__meta';

      if (take.side) {
        var badge = document.createElement('span');
        badge.className = 'take__badge';
        badge.setAttribute('data-side', take.side);
        badge.textContent = take.side === 'You' ? 'Your take' : take.side;
        meta.appendChild(badge);
      }

      var when = document.createElement('span');
      when.textContent = timeAgo(take.createdAt);
      meta.appendChild(when);

      if (take.masked) {
        var flag = document.createElement('span');
        flag.className = 'take__flag';
        flag.textContent = 'filtered';
        flag.title = 'A word in this take was replaced by the language filter.';
        meta.appendChild(flag);
      }

      if (take.link) {
        var a = document.createElement('a');
        a.href = take.link;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = take.linkLabel + ' ↗';
        meta.appendChild(a);
      }

      body.appendChild(text);
      body.appendChild(meta);
      li.appendChild(votesWrap);
      li.appendChild(body);
      feed.appendChild(li);
    });
  }

  function vote(id, direction) {
    if (DB.needsLoginToPost()) { nudgeLogin(); return; }
    DB.voteTake(id, direction).then(renderFeed, function () { renderFeed(); });
  }

  function addTake(text) {
    if (DB.needsLoginToPost()) { nudgeLogin(); return; }
    DB.addTake(text).then(function () {
      sortMode = 'new';
      Array.prototype.forEach.call(document.querySelectorAll('[data-sort]'), function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-sort') === 'new');
      });
      renderFeed();
    }, function () { renderFeed(); });
  }

  /* ================================================================== init */

  function wirePick() {
    $('authForm').addEventListener('submit', function (e) {
      e.preventDefault();
      submitLogin($('authUser'), $('authPass'), $('authError'),
        $('authForm').querySelector('button[type="submit"]'));
    });

    $('signOut').addEventListener('click', signOut);

    Array.prototype.forEach.call(document.querySelectorAll('.choice'), function (btn) {
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        marked = btn.getAttribute('data-team');
        renderPick();
      });
    });

    $('sealBtn').addEventListener('click', function () {
      if (!marked) return;
      castPick(marked);
    });

    $('changeBtn').addEventListener('click', function () {
      if (isLocked()) { renderPick(); return; }
      marked = null;
      var pick = currentPick();
      if (pick) marked = pick.team;
      setStage('ballot');
      showPanels('ballotPanel');
      renderPickBallotOnly();
    });

    $('replayBtn').addEventListener('click', function () {
      runDelivery(function () { renderPick(); });
    });

    $('ledgerCopy').addEventListener('click', copyLedger);
  }

  /** Change-the-pick reopens the ballot even though a pick already exists. */
  function renderPickBallotOnly() {
    var s = session();
    if (!s) { renderPick(); return; }
    $('whoName').textContent = s.who;
    $('spectatorNote').hidden = true;

    Array.prototype.forEach.call(document.querySelectorAll('.choice'), function (btn) {
      btn.disabled = false;
      btn.classList.toggle('is-marked', marked === btn.getAttribute('data-team'));
    });

    var paper = $('paper');
    paper.classList.remove('is-sealing');
    paper.classList.toggle('is-signed', !!marked);
    $('paperSig').textContent = marked ? s.who : '';
    $('sealBtn').disabled = !marked;
    $('ballotHint').textContent = marked
      ? 'Mark a different team, or send this one again.'
      : 'Mark a team to sign the ballot.';
  }

  /** The info menu: same open/close manners as the sign-in panel. */
  function wireNavMenu() {
    var btn = $('navMenuBtn');
    var panel = $('navMenuPanel');
    if (!btn || !panel) return;

    function open(show) {
      panel.hidden = !show;
      btn.setAttribute('aria-expanded', String(!!show));
    }

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      open(panel.hidden);
    });

    panel.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { if (!panel.hidden) open(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) { open(false); btn.focus(); }
    });
  }

  function init() {
    // The section heading and its nav entry come from the config now.
    if ($('gameHeading')) $('gameHeading').textContent = CONFIG.upcoming.label;
    if ($('gameNavLink')) {
      $('gameNavLink').textContent = CONFIG.upcoming.navLabel ||
        CONFIG.upcoming.label.split(' ')[0];
    }

    $('refreshBtn').addEventListener('click', refresh);

    Array.prototype.forEach.call(document.querySelectorAll('[data-ballot]'), function (el) {
      el.addEventListener('click', function () { castFanVote(el.getAttribute('data-ballot')); });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-sort]'), function (el) {
      el.addEventListener('click', function () {
        sortMode = el.getAttribute('data-sort');
        Array.prototype.forEach.call(document.querySelectorAll('[data-sort]'), function (b) {
          b.classList.remove('is-active');
        });
        el.classList.add('is-active');
        renderFeed();
      });
    });

    $('composer').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('takeInput');
      var text = input.value.trim();
      if (!text) return;
      addTake(text);
      input.value = '';
    });

    applySchedule();

    wirePick();
    wireNavAuth();
    wireNavMenu();

    DB.loadSession();
    renderNavAuth();

    DB.sync().then(function () {
      renderIdentity();
    });

    tickCountdown();
    refresh();
    Promise.all([resolveCrownPeople(), probeTribute()]).then(function () { refresh(); });

    setInterval(tickCountdown, 1000);
    setInterval(refresh, CONFIG.pollMs);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) refresh();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
