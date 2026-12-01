# "Setup next game"

There is no longer a weekly routine: since Dec 1 2026 the page advances itself
from the schedule, and "setup next game" is only needed when the schedule runs
out, when the NFL moves a game, or when something has gone wrong. See **The
page rolls itself forward** below for what is now automatic and what is not.

The rest of this file is the reasoning behind it, and the history.

## The rhythm

A **week is Thursday + Monday**, in that order:

| Suffix | Game |
| --- | --- |
| `a` | that week's **Thursday** night game |
| `b` | that week's **Monday** night game |

So `W6a` is the Thursday game of week 6, and `W6b` is the Monday that follows it.
Thursday starts the week.

A game stays on the board until six hours after kickoff, then settles into the
crown and the next row takes the ballot. That happens on its own, at both ends
of the week, with nobody awake for it.

## The pick alternates

`DrJ → MW → DrJ → MW`, every game, regardless of who won. The loser does not get
a consolation pick; it simply alternates. Whoever is not picking inherits the
other team automatically.

## The page rolls itself forward

Since Dec 1 2026 there is no weekly edit. `SCHEDULE` in `assets/js/app.js`
lists every game in order, and the page picks the right row by the clock: a
game stays on the board until six hours after kickoff, then becomes the settled
crown and the next row takes the ballot. Nobody has to be awake for it.

What the page works out for itself:

- **Which game is on the board, and which one settled the crown.**
- **Who held which team.** Not something a schedule can state in advance, so it
  is read back off the pick that was actually filed: the picker had the team
  they marked, the rival had the other. A row can set `people` itself for a
  game where no ballot ran, as happened at 12a.
- **The tribute.** The song is named for the game it settles, so the name is
  derived — `peon-anthemW13a.mp3` for 13a. Whether the file is *there* cannot
  be derived, so the page asks the server once. Missing, and the card says the
  tribute is owed. Upload the mp3 any time later and it simply starts playing.
- **Every bit of copy that names the game**: headings, the eyebrow, the next-up
  strip, the ballot paper, the reveal kicker, the fan poll, all six link cards,
  the countdown's location, and the two ballot and poll buttons, which are
  generated from the row rather than written in the markup.

### So what is left to do

**Twice a week: nothing.** Check it looks right if you like.

**When a song arrives:** drop the mp3 in `assets/audio/` named for its game and
push. No code change. The name is the whole interface.

**When the schedule runs out,** or the NFL flexes a game, two things must be
updated together and they must agree:

1. `SCHEDULE` in `assets/js/app.js` — week, day, event id, teams, kickoff,
   picker.
2. `GAMES` in `worker/wrangler.toml`, then `npx wrangler@4 deploy` from
   `worker/`. **This one is not optional.** The worker is what actually
   enforces whose turn it is, and a game missing from it answers
   `unknown_game`, so the ballot is dead for that game no matter how good the
   page looks.

`node tools/check-copy.mjs` cross-checks those two against each other and will
tell you if they drift apart.

**The two team colours** in `assets/css/styles.css` are still by hand. They are
decoration, and nothing breaks if they are last week's.

## The tribute song

Files live in `assets/audio/` and are never overwritten:

```
peon-anthemW<week><a|b>.mp3          one song
peon-anthemW<week><a|b>1.mp3         several songs for one game
peon-anthemW<week><a|b>2.mp3
```

In `CONFIG.tribute`:

```js
tribute: {
  file: 'assets/audio/peon-anthemW6a.mp3',
  title: '',        // optional, shown in quotes above the play button
  aside: '',        // optional italic line under the note
  url: '', host: '' // optional "Listen on ..." credit link
}
```

For more than one song that week, swap `file`/`title` for:

```js
tracks: [
  { file: '...W5b1.mp3', title: '...', short: 'Track 1' },
  { file: '...W5b2.mp3', title: '...', short: 'Track 2' }
]
```

The card works the rest out by itself: who sings, who it is for, and the
"Week 6 · Thursday game" badge, all read from the score and the file name.

**Titles are the one thing that cannot be derived.** If no title is given, the
card shows the player without one rather than inventing a name — worth asking
for it.

### When there is no song

Some weeks the peon has not handed anything in. Leave `file` empty, drop the
`title`, and set `tag` by hand — the week and day are normally read off the
file name, and here there is no file name to read:

```js
tribute: { file: '', title: '', tag: 'Week 10 \u00b7 Thursday game',
           aside: '', url: '', host: '' }
```

The card still appears under the verdict, but as an IOU: no player, no seek
bar, just a line naming who owes whom. When the mp3 turns up later, set `file`
and `title`, delete the `tag`, and the player comes back on its own.

## Drift checks

Three bugs have come from a fact that changes every week being written into the
markup or the code instead of read from `CONFIG`. None of them broke the
ballot, which the worker enforces; they just said the wrong thing for weeks:

- "The Pick" read *"This week DrJ chooses"* on every Monday game from September
  to November, because the line was hand-written with no `id`.
- The hero strip reached for `CONFIG.upcoming.teams.ATL`, gone since week 3, and
  threw on every reveal.
- The copied ledger header carried week 3's matchup all season.

A fourth followed later: the tribute was pointed at a bare `W12b.mp3` with no
directory, which rendered a play button over a file that was not there. It
looked completely normal.

So, before pushing anything:

```bash
node tools/check-copy.mjs
```

It asserts six things, and exits non-zero on any of them:

1. Every line of `index.html` naming DrJ or MW sits inside an element whose
   `id` app.js actually writes to. (The footer byline is about the rivalry
   itself, not this week, and is exempt.)
2. No team or person is reached for by hardcoded abbreviation in app.js.
3. No event id is baked into the markup, since the schedule sets those links.
4. `SCHEDULE` alternates the pick cleanly, and no row picks against itself.
5. **Every scheduled game exists in the worker's `GAMES`, with the same
   picker.** This is the one worth caring about: a game the worker does not
   know answers `unknown_game`, and the ballot is dead for it however right the
   page looks.
6. Tribute files are named so the week can be read off them, and any manual
   `CONFIG.tribute` override points at a file that actually exists.

**The rule the copy has to match:** the pick alternates every game. Because
Thursday always opens the week, that has worked out to **DrJ on Thursday, MW on
Monday**, every game since week 3 without exception. The alternation is the
rule, not the weekday — but if a weekday and a picker ever disagree with the
history table below, something has drifted.

## A late pick

If someone misses the seal, do **not** hand-edit KV. `POST /override` exists for
exactly this, it checks that the game has not kicked off, and it writes the
reason into the ledger so the bypass is on the record. The full shape is in the
README under "Late picks".

## When Pages goes dark

Happened on Nov 28 2026. The repo's visibility was flipped while a Pages build
was in flight. The build never finished and never failed: it sat on `building`
with `duration: 0` and an `updated_at` frozen at the second it started, for
over an hour. A stuck legacy build blocks every build behind it, so the next
push produced nothing and the site served GitHub's "Site not found" page.

How to tell that is what you are looking at:

```bash
gh api repos/mattwiteck/football-master/pages/builds/latest \
  --jq '.status, .created_at, .updated_at, .duration'
```

`building` with `created_at == updated_at` and `duration: 0` for more than a
few minutes is wedged, not slow. Check <https://www.githubstatus.com> first to
rule out a real outage, and confirm the repo is public and `has_pages` is true:

```bash
gh api repos/mattwiteck/football-master \
  --jq '.visibility, .has_pages'
```

Re-PUTting the same Pages source does nothing. `POST /pages/builds` answers
`queued` and then nothing appears. What clears it is turning Pages off and on,
which resets the build history to zero:

```bash
gh api -X DELETE repos/mattwiteck/football-master/pages
gh api -X POST   repos/mattwiteck/football-master/pages \
  -f 'source[branch]=main' -f 'source[path]=/'
```

Safe here only because this site has no custom domain and nothing bespoke in
its Pages config — just `main` at `/`. Check `cname` is null before doing it
anywhere else, because deleting the config takes the domain with it.

Then push a commit, because a legacy build fires off the push webhook and the
API's queue request is not a reliable substitute.

**Do not read a 404 as proof the repo went private.** During this incident
`github.com/<user>` returned 404 to anonymous requests as well, which looks
like a deleted or renamed account. It was neither. Anonymous API calls had hit
the 60/hour limit from polling the build, and GitHub answers a throttled
anonymous caller with 404 rather than 429. Authenticate and ask again before
concluding anything:

```bash
gh api repos/mattwiteck/football-master --jq '.visibility'
```

**And `git push` does not use the `gh` token.** Git here is configured with the
`manager` helper, which reads the Windows credential `git:https://github.com`.
Refreshing `gh` alone leaves the push on the old credential. `gh auth login`
answers yes to "Authenticate Git with your GitHub credentials", which runs
`gh auth setup-git` and puts them on the same token. If a stale entry needs
clearing, `git credential reject` can report success without removing
anything; `cmdkey /delete:git:https://github.com` actually removes it.

## Standing history

Week numbers are the ones used in the file names. Thursday opens each week.

| Week | Game | Picker took | Result | Crown after | Song |
| --- | --- | --- | --- | --- | --- |
| — | Giants at Rams, Sep 21 | — | LAR 28-6 | MW | — |
| 3a | Falcons at Packers, Sep 24 | DrJ took GB | ATL 35-14 | MW | — |
| 3b | Eagles at Bears, Sep 28 | MW took PHI | CHI 27-7 | DrJ | `peon-anthem` "John, The King of the Ball" |
| 4a | Steelers at Browns, Oct 1 | DrJ took CLE | CLE 27-24 | DrJ | `W4a` "John is not the Peon" |
| 4b | Falcons at Saints, Oct 5 | MW took NO | ATL 45-24 | DrJ | `W4b` "John Didn't Lose" |
| 5a | Buccaneers at Cowboys, Oct 8 | DrJ took DAL | TB 24-16 | MW | `W5a` "Dallas Dizzyness" |
| 5b | Bills at Rams, Oct 12 | MW took BUF | BUF 37-34 OT | MW | `W5b1` + `W5b2` |
| 6a | Seahawks at Broncos, Oct 15 | DrJ took SEA | DEN 17-14 OT | MW | `W6a` "Mile High Tizzy" |
| 6b | Commanders at 49ers, Oct 19 | MW took SF | SF 23-17 | MW | `W6b` "Matt Is Still The Master" |
| 7a | Patriots at Bears, Oct 22 | DrJ took CHI | CHI 30-24 | DrJ | `W7a` "Patriots Horror before Halloween" |
| 7b | Cowboys at Eagles, Oct 26 | MW took PHI | DAL 38-21 | DrJ | `W7b` "John's All Hype" |
| 8a | Panthers at Packers, Oct 29 | DrJ took GB | GB 27-19 | DrJ | `W8a` "Johnagain Winnkteck" |
| 8b | Bears at Seahawks, Nov 2 | MW took SEA | CHI 34-17 | DrJ | `W8b` "Matthew Suave" |
| 9a | Jaguars at Ravens, Nov 5 | DrJ took BAL | JAX 33-10 | MW | `W9a` "Return of Matt's Crown" |
| 9b | Bills at Vikings, Nov 9 | MW took BUF | BUF 23-6 | MW | `W9b` "Hail To The Master" |
| 10a | Commanders at Giants, Nov 12 | DrJ took NYG | WSH 24-21 | MW | none handed in |
| 10b | Chargers at Ravens, Nov 16 | MW took LAC | LAC 23-20 | MW | none handed in |
| 11a | Colts at Texans, Nov 19 | DrJ took HOU (filed late) | HOU 26-3 | DrJ | none handed in |
| 11b | Bengals at Commanders, Nov 23 | MW took WSH | WSH 22-20 | MW | none handed in |
| 12a | Chiefs at Bills, Nov 26 | DrJ took BUF (no ballot ran) | BUF 13-10 | DrJ | none handed in |
| 12b | Panthers at Buccaneers, Nov 30 | MW took CAR | CAR 38-20 | MW | `W12b` |
| 13a | Chiefs at Rams, Dec 3 | DrJ picks | — | — | — |

**Five tributes are outstanding** as of 12b: DrJ owes for 10a, 10b and 11b;
MW owes for 11a and 12a. 12b was paid on Dec 1 and was the first song handed in
since 9b on Nov 9 — six games with nothing, which is three whole weeks,
because a week is two games.

11b and 12a were settled in one go on Nov 28, because the roll-forward was
missed on both. The crown card only shows the most recent game, so 11b never
appeared on the site even though MW held the crown for those three days, and
no ballot ever opened for 12a — DrJ's Buffalo pick was made off the site and
is recorded in `CONFIG.crown.people`. If a roll-forward is ever missed again,
the skipped game still belongs in this table: it is the only place the debt
for it is written down.

The badge on the card reads the week and the day straight off the file name, so
the file name is the source of truth for what gets displayed.

**Watch the clocks.** US daylight saving ended on Nov 1 2026, so a 5:15 PM PT
kickoff is `01:15Z` the next day from November onward, not `00:15Z`. Take
`kickoffISO` from the ESPN event date rather than copying last week's.
