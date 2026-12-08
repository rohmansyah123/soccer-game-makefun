// The Monsoon League: a 12-club league over a 5-round short season. Every club
// plays once per round (circle-method round robin, first five rounds of the full
// 11-round calendar); the player's club plays its fixture for real and the other
// five fixtures of the round are simulated with the same seeded random the match
// uses, so a season is repeatable from its seed. The table is live after every
// round: points, then goal difference, then goals scored. A draw stands — no
// shootouts in the league.
//
// Records (titles, best finish, goals) are kept in localStorage between visits.

import { CLUBS, LEAGUE_RECORD_KEY } from './config.js';

/** A short season: five rounds, every club playing five matches. */
export const LEAGUE_ROUNDS = 5;

/** A simulated score: 0–2 usually, sometimes 3, weighted a touch by the club's shooting. */
function simulatedScore(random, clubId) {
  const club = CLUBS[clubId];
  const shooting = club.players.reduce((sum, p) => sum + p.shooting, 0) / club.players.length;
  let goals = Math.floor(random() * 3);
  if (random() < 0.3 + (shooting - 1) * 0.8) goals += 1;
  return Math.min(4, goals);
}

/** Simulate one fixture until it has a score (draws stand in the league). */
function simulateFixture(random, fixture) {
  fixture.homeScore = simulatedScore(random, fixture.home);
  fixture.awayScore = simulatedScore(random, fixture.away);
  fixture.played = true;
}

function readRecords() {
  try {
    const raw = window.localStorage.getItem(LEAGUE_RECORD_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Storage off: records last this visit only.
  }
  return { titles: 0, best: null, played: 0, goals: 0 };
}

function saveRecords(records) {
  try {
    window.localStorage.setItem(LEAGUE_RECORD_KEY, JSON.stringify(records));
  } catch {
    // Storage off: ignore.
  }
}

function ordinal(position) {
  if (position === 1) return '1st';
  if (position === 2) return '2nd';
  if (position === 3) return '3rd';
  return `${position}th`;
}

export function createLeague(playerClubId, random) {
  // Circle method: one club fixed, the other eleven rotate. Twelve clubs give
  // eleven rounds of six fixtures; the season plays the first five.
  const ids = CLUBS.map((c) => c.id);
  const fixed = ids[0];
  const rotating = ids.slice(1);
  const rounds = [];
  for (let r = 0; r < LEAGUE_ROUNDS; r += 1) {
    const arr = [fixed, ...rotating];
    const fixtures = [];
    for (let i = 0; i < 6; i += 1) {
      fixtures.push({ home: arr[i], away: arr[11 - i], homeScore: null, awayScore: null, played: false });
    }
    rounds.push({ name: `Round ${r + 1}`, fixtures });
    rotating.unshift(rotating.pop());
  }

  const league = {
    playerClubId,
    rounds,
    champion: null,
    over: false,
    records: readRecords(),

    /** The player's next unplayed fixture, or null when the season is decided. */
    get current() {
      for (let r = 0; r < rounds.length; r += 1) {
        for (const fixture of rounds[r].fixtures) {
          if (!fixture.played && (fixture.home === playerClubId || fixture.away === playerClubId)) {
            return { roundIndex: r, fixture };
          }
        }
      }
      return null;
    },

    /** The live table, sorted by points, then goal difference, then goals scored. */
    table() {
      const rows = CLUBS.map((c) => ({
        id: c.id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0,
      }));
      for (const round of rounds) {
        for (const fixture of round.fixtures) {
          if (!fixture.played) continue;
          const home = rows[fixture.home];
          const away = rows[fixture.away];
          home.played += 1;
          away.played += 1;
          home.gf += fixture.homeScore;
          home.ga += fixture.awayScore;
          away.gf += fixture.awayScore;
          away.ga += fixture.homeScore;
          if (fixture.homeScore > fixture.awayScore) {
            home.won += 1;
            away.lost += 1;
            home.pts += 3;
          } else if (fixture.homeScore < fixture.awayScore) {
            away.won += 1;
            home.lost += 1;
            away.pts += 3;
          } else {
            home.drawn += 1;
            away.drawn += 1;
            home.pts += 1;
            away.pts += 1;
          }
        }
      }
      rows.sort(
        (a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.id - b.id,
      );
      return rows;
    },

    /** The player's position in the live table (1–12), or null before a ball is kicked. */
    position() {
      const table = league.table();
      const index = table.findIndex((row) => row.id === playerClubId);
      return index === -1 ? null : index + 1;
    },

    /**
     * Record the player's fixture at `roundIndex` and simulate the rest of the
     * round. Returns 'advanced' after a round, 'champion' when the player's club
     * tops the table after the last round, 'done' when the season ends below first.
     */
    recordMatch(roundIndex, homeScore, awayScore) {
      const round = rounds[roundIndex];
      const fixture = round.fixtures.find(
        (f) => !f.played && (f.home === playerClubId || f.away === playerClubId),
      );
      if (!fixture) return 'done';
      fixture.homeScore = homeScore;
      fixture.awayScore = awayScore;
      fixture.played = true;
      for (const other of round.fixtures) {
        if (!other.played) simulateFixture(random, other);
      }
      const playerGoals = fixture.home === playerClubId ? homeScore : awayScore;
      league.records.played += 1;
      league.records.goals += playerGoals;
      if (roundIndex === rounds.length - 1) {
        league.over = true;
        league.champion = league.table()[0].id;
        const position = league.position();
        if (league.records.best === null || position < league.records.best) {
          league.records.best = position;
        }
        if (league.champion === playerClubId) league.records.titles += 1;
        saveRecords(league.records);
        return league.champion === playerClubId ? 'champion' : 'done';
      }
      saveRecords(league.records);
      return 'advanced';
    },

    /** One line for the title screen: titles and the best finish so far. */
    recordLine() {
      const { titles, best, played, goals } = league.records;
      if (played === 0) return 'No Monsoon League season yet — five rounds, twelve clubs, one table.';
      const bestText = best !== null && best !== undefined ? ` · Best finish: ${ordinal(best)}` : '';
      return `${titles === 1 ? '1 Monsoon League title' : `${titles} Monsoon League titles`} · ${played} matches · ${goals} goals${bestText}`;
    },
  };
  return league;
}
