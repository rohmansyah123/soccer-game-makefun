// The Monsoon Cup: an 8-club knockout bracket — quarter-finals, semi-finals, the final.
// The player's club plays its ties for real; every other tie is simulated with the same
// seeded random the match uses, so a cup run is repeatable from its seed. A drawn tie is
// decided by a penalty shootout, never by a coin toss in the dark.
//
// Records (titles, best run, goals) are kept in localStorage between visits.

import { CLUBS, CUP_RECORD_KEY } from './config.js';

const ROUND_NAMES = ['Quarter-finals', 'Semi-finals', 'The Final'];

/** A simulated score: 0–2 usually, sometimes 3, weighted a touch by the club's shooting. */
function simulatedScore(random, clubId) {
  const club = CLUBS[clubId];
  const shooting = club.players.reduce((sum, p) => sum + p.shooting, 0) / club.players.length;
  let goals = Math.floor(random() * 3);
  if (random() < 0.3 + (shooting - 1) * 0.8) goals += 1;
  return Math.min(4, goals);
}

/** Simulate one tie until it has a winner (no drawn ties in the bracket). */
function simulateTie(random, fixture) {
  let home = simulatedScore(random, fixture.home);
  let away = simulatedScore(random, fixture.away);
  while (home === away) {
    home = simulatedScore(random, fixture.home);
    away = simulatedScore(random, fixture.away);
  }
  fixture.homeScore = home;
  fixture.awayScore = away;
  fixture.played = true;
  return fixture.homeScore > fixture.awayScore ? fixture.home : fixture.away;
}

function readRecords() {
  try {
    const raw = window.localStorage.getItem(CUP_RECORD_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Storage off: records last this visit only.
  }
  return { titles: 0, best: '', played: 0, goals: 0 };
}

function saveRecords(records) {
  try {
    window.localStorage.setItem(CUP_RECORD_KEY, JSON.stringify(records));
  } catch {
    // Storage off: ignore.
  }
}

export function createCup(playerClubId, random) {
  // Shuffle the 8 clubs, then put the player's club in the first quarter-final so the
  // bracket always reads top-down from the player's tie.
  const ids = CLUBS.map((c) => c.id);
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const playerSlot = ids.indexOf(playerClubId);
  [ids[0], ids[playerSlot]] = [ids[playerSlot], ids[0]];

  const rounds = ROUND_NAMES.map((name) => ({ name, fixtures: [] }));
  for (let i = 0; i < 4; i += 1) {
    rounds[0].fixtures.push({ home: ids[i * 2], away: ids[i * 2 + 1], homeScore: null, awayScore: null, played: false });
  }

  const cup = {
    playerClubId,
    rounds,
    champion: null,
    over: false,
    records: readRecords(),

    /** The player's next unplayed tie, or null when the cup is decided. */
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

    /** The winner of a played tie, or null while it is undecided. */
    winnerOf(fixture) {
      if (!fixture.played) return null;
      return fixture.homeScore > fixture.awayScore ? fixture.home : fixture.away;
    },

    /**
     * Record the player's tie at `roundIndex`. A win advances the bracket (the rest of
     * the round is simulated and winners are seeded into the next round); a draw means a
     * replay; a loss ends the run. A tie decided by a shootout arrives with its
     * shootout score and `decidedByPens`, and is never a replay.
     * Returns 'advanced' | 'champion' | 'eliminated' | 'replay'.
     */
    recordMatch(roundIndex, homeScore, awayScore, decidedByPens = false) {
      const round = rounds[roundIndex];
      const fixture = round.fixtures.find(
        (f) => !f.played && (f.home === playerClubId || f.away === playerClubId),
      );
      if (!fixture) return 'replay';
      fixture.homeScore = homeScore;
      fixture.awayScore = awayScore;
      fixture.penalties = decidedByPens;
      const playerGoals = fixture.home === playerClubId ? homeScore : awayScore;
      const conceded = fixture.home === playerClubId ? awayScore : homeScore;
      cup.records.played += 1;
      cup.records.goals += playerGoals;
      if (homeScore === awayScore) {
        // A drawn tie is replayed, not decided: mark it unplayed again.
        fixture.homeScore = null;
        fixture.awayScore = null;
        fixture.played = false;
        saveRecords(cup.records);
        return 'replay';
      }
      fixture.played = true;
      if (playerGoals < conceded) {
        cup.records.best = bestRoundName(roundIndex, cup.records.best);
        saveRecords(cup.records);
        cup.over = true;
        return 'eliminated';
      }
      // Simulate the rest of this round, then seed the winners into the next round.
      const winners = round.fixtures.map((f) => (f === fixture ? this.winnerOf(f) : f.played ? this.winnerOf(f) : simulateTie(random, f)));
      if (roundIndex === rounds.length - 1) {
        cup.champion = playerClubId;
        cup.records.titles += 1;
        cup.records.best = 'Champions';
        saveRecords(cup.records);
        cup.over = true;
        return 'champion';
      }
      const next = rounds[roundIndex + 1];
      for (let i = 0; i < winners.length / 2; i += 1) {
        next.fixtures.push({ home: winners[i * 2], away: winners[i * 2 + 1], homeScore: null, awayScore: null, played: false });
      }
      cup.records.best = bestRoundName(roundIndex, cup.records.best);
      saveRecords(cup.records);
      return 'advanced';
    },

    /** One line for the title screen: titles and the best run so far. */
    recordLine() {
      const { titles, best, played, goals } = cup.records;
      if (played === 0) return 'No Monsoon Cup run yet — lift the cup under floodlights.';
      const bestText = best ? ` · Best run: ${best}` : '';
      return `${titles === 1 ? '1 Monsoon Cup title' : `${titles} Monsoon Cup titles`} · ${played} ties · ${goals} goals${bestText}`;
    },
  };
  return cup;
}

function bestRoundName(roundIndex, currentBest) {
  const reached = roundIndex === 0 ? 'Quarter-finals' : roundIndex === 1 ? 'Semi-finals' : 'The Final';
  const order = ['', 'Quarter-finals', 'Semi-finals', 'The Final', 'Champions'];
  return order.indexOf(reached) > order.indexOf(currentBest ?? '') ? reached : currentBest;
}
