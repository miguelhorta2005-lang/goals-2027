'use strict';

const assert = require('assert');
const L = require('../logic.js');

const goals = {
  monthlyKm: [100, 130, 150, 120, 90, 140, 160, 170, 180, 190, 170, 100],
  runsPerWeek: 4,
  gymPerWeek: 3
};

// Local date formatting / parsing (no UTC shift)
assert.strictEqual(L.toStr(new Date(2027, 0, 1)), '2027-01-01');
assert.strictEqual(L.addDays('2026-12-31', 1), '2027-01-01');
assert.strictEqual(L.addDays('2027-03-01', -1), '2027-02-28');
assert.strictEqual(L.weekStart('2026-12-31'), '2026-12-28'); // Thu -> Mon
assert.strictEqual(L.weekStart('2027-01-03'), '2026-12-28'); // Sun -> Mon
assert.strictEqual(L.weekStart('2027-01-04'), '2027-01-04'); // Mon -> Mon
assert.strictEqual(L.parseDate('2027-02-29'), null); // not a leap year

// parseDuration / fmtDuration / fmtPace
assert.strictEqual(L.parseDuration('45:00'), 2700);
assert.strictEqual(L.parseDuration('1:02:03'), 3723);
assert.strictEqual(L.parseDuration('45'), 2700);
assert.strictEqual(L.parseDuration('12:60'), null);
assert.strictEqual(L.parseDuration(''), null);
assert.strictEqual(L.parseDuration('abc'), null);
assert.strictEqual(L.fmtDuration(2700), '45:00');
assert.strictEqual(L.fmtDuration(3723), '1:02:03');
assert.strictEqual(L.fmtPace(2700, 10), '4:30 /km');

// Targets
assert.strictEqual(L.yearTarget(goals), 1700);
assert.ok(Math.abs(L.weekTarget(goals, '2026-12-28') - (100 * 3 / 31)) < 0.001, 'week of 2026-12-28');
assert.ok(Math.abs(L.weekTarget(goals, '2027-01-04') - (700 / 31)) < 0.001, 'week of 2027-01-04');
assert.strictEqual(L.expectedToDate(goals, '2026-12-25'), 0);
assert.strictEqual(L.expectedToDate(goals, '2027-01-31'), 100);
assert.strictEqual(L.expectedToDate(goals, '2027-12-31'), 1700);

// Streaks (incl. today unchecked still alive)
const habLog = {
  '2027-01-01': ['h1'],
  '2027-01-02': ['h1'],
  '2027-01-03': ['h1'],
  '2027-01-05': ['h1'],
  '2027-01-06': ['h1']
};
assert.strictEqual(L.streak('h1', habLog, '2027-01-06'), 2);
assert.strictEqual(L.streak('h1', habLog, '2027-01-07'), 2); // today unchecked, ends yesterday
assert.strictEqual(L.streak('h1', habLog, '2027-01-08'), 0); // missed yesterday too
assert.strictEqual(L.bestStreak('h1', habLog), 3);

// weightTargetAt (normal, hold window, floor at target, rate clamp)
const wStart = '2027-01-01';
assert.strictEqual(L.weightTargetAt('2027-01-01', wStart, 80, 70, 0.25, '2027-03-27', '2027-04-17'), 80);
assert.ok(Math.abs(L.weightTargetAt('2027-01-15', wStart, 80, 70, 0.25, '2027-03-27', '2027-04-17') - 79.5) < 0.001);
// During hold window (Mar 27 -> Apr 17), target should stay flat
const atHoldStart = L.weightTargetAt('2027-03-27', wStart, 80, 70, 0.25, '2027-03-27', '2027-04-17');
const midHold = L.weightTargetAt('2027-04-07', wStart, 80, 70, 0.25, '2027-03-27', '2027-04-17');
const atHoldEnd = L.weightTargetAt('2027-04-17', wStart, 80, 70, 0.25, '2027-03-27', '2027-04-17');
assert.ok(Math.abs(midHold - atHoldStart) < 0.05, 'hold window stays flat (within 1 day boundary)');
assert.ok(Math.abs(atHoldEnd - atHoldStart) < 0.05, 'end of hold window stays flat');
// Floor at target
assert.strictEqual(L.weightTargetAt('2029-01-01', wStart, 80, 70, 0.5, null, null), 70);
// Rate clamp > 0.5
assert.ok(Math.abs(L.weightTargetAt('2027-01-08', wStart, 80, 70, 2.0, null, null) - 79.5) < 0.001);

// bestLogged (distance in [d, d*1.03])
const runs = [
  { id: '1', date: '2027-01-10', distanceKm: 10.0, durationSec: 2800 },
  { id: '2', date: '2027-02-10', distanceKm: 10.2, durationSec: 2700 }, // fastest valid 10K
  { id: '3', date: '2027-03-10', distanceKm: 10.5, durationSec: 2600 }, // > 10.3, ignored
  { id: '4', date: '2027-03-15', distanceKm: 9.9, durationSec: 2500 }   // < 10.0, ignored
];
const best10k = L.bestLogged(runs, 10);
assert.strictEqual(best10k.id, '2');
assert.strictEqual(L.fasterPb('44:00', best10k).source, 'manual');
assert.strictEqual(L.fasterPb('46:00', best10k).source, 'logged');

// HR zones & BMI
const z = L.hrZones(200);
assert.strictEqual(z.length, 5);
assert.strictEqual(z[1].min, 120);
assert.strictEqual(z[1].max, 140);
assert.ok(Math.abs(L.bmi(80, 200) - 20) < 0.001);

console.log('All logic tests passed.');
