(function (root) {
  'use strict';

  var MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var GOAL_YEAR = 2027;

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function toStr(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function todayStr() {
    return toStr(new Date());
  }

  function parseDate(str) {
    if (typeof str !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str.trim());
    if (!m) return null;
    var y = Number(m[1]);
    var mo = Number(m[2]);
    var d = Number(m[3]);
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  function addDays(str, delta) {
    var dt = parseDate(str);
    if (!dt) return str;
    dt.setDate(dt.getDate() + delta);
    return toStr(dt);
  }

  function diffDays(fromStr, toStrArg) {
    var a = parseDate(fromStr);
    var b = parseDate(toStrArg);
    if (!a || !b) return 0;
    var utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    var utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  function weekStart(str) {
    var dt = parseDate(str);
    if (!dt) return str;
    var day = dt.getDay(); // 0=Sun, 1=Mon...
    var offset = day === 0 ? -6 : 1 - day;
    dt.setDate(dt.getDate() + offset);
    return toStr(dt);
  }

  function daysInMonth(year, monthIdx) {
    return new Date(year, monthIdx + 1, 0).getDate();
  }

  function monthStart(year, monthIdx) {
    return year + '-' + pad2(monthIdx + 1) + '-01';
  }

  function monthEnd(year, monthIdx) {
    return year + '-' + pad2(monthIdx + 1) + '-' + pad2(daysInMonth(year, monthIdx));
  }

  function fmtShortDate(str) {
    var dt = parseDate(str);
    if (!dt) return str;
    return DAY_NAMES[dt.getDay()] + ' ' + dt.getDate() + ' ' + MONTH_NAMES[dt.getMonth()];
  }

  function fmtMonthYear(year, monthIdx) {
    return MONTH_NAMES[monthIdx] + ' ' + year;
  }

  function parseDuration(raw) {
    if (typeof raw === 'number') {
      return isFinite(raw) && raw > 0 ? Math.round(raw) : null;
    }
    if (typeof raw !== 'string') return null;
    var s = raw.trim();
    if (!s) return null;
    var parts = s.split(':');
    if (parts.length === 1) {
      if (!/^\d+(\.\d+)?$/.test(parts[0])) return null;
      var mins = Number(parts[0]);
      if (!isFinite(mins) || mins <= 0) return null;
      return Math.round(mins * 60);
    }
    if (parts.length === 2) {
      if (!/^\d+$/.test(parts[0]) || !/^\d{1,2}$/.test(parts[1])) return null;
      var m = Number(parts[0]);
      var sec = Number(parts[1]);
      if (sec >= 60) return null;
      var total = m * 60 + sec;
      return total > 0 ? total : null;
    }
    if (parts.length === 3) {
      if (!/^\d+$/.test(parts[0]) || !/^\d{1,2}$/.test(parts[1]) || !/^\d{1,2}$/.test(parts[2])) return null;
      var h = Number(parts[0]);
      var m3 = Number(parts[1]);
      var s3 = Number(parts[2]);
      if (m3 >= 60 || s3 >= 60) return null;
      var total3 = h * 3600 + m3 * 60 + s3;
      return total3 > 0 ? total3 : null;
    }
    return null;
  }

  function fmtDuration(sec) {
    if (!isFinite(sec) || sec < 0) return '--';
    var total = Math.round(sec);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0) return h + ':' + pad2(m) + ':' + pad2(s);
    return m + ':' + pad2(s);
  }

  function fmtPace(sec, km) {
    if (!isFinite(sec) || !isFinite(km) || km <= 0 || sec <= 0) return '--';
    var perKm = Math.round(sec / km);
    var m = Math.floor(perKm / 60);
    var s = perKm % 60;
    return m + ':' + pad2(s) + ' /km';
  }

  function monthTarget(goals, year, monthIdx) {
    if (year !== GOAL_YEAR) return 0;
    if (!goals || !Array.isArray(goals.monthlyKm)) return 0;
    var val = Number(goals.monthlyKm[monthIdx]);
    return isFinite(val) && val > 0 ? val : 0;
  }

  function yearTarget(goals) {
    if (!goals || !Array.isArray(goals.monthlyKm)) return 0;
    var sum = 0;
    for (var i = 0; i < 12; i++) {
      var val = Number(goals.monthlyKm[i]);
      if (isFinite(val) && val > 0) sum += val;
    }
    return sum;
  }

  function weekTarget(goals, weekStartStr) {
    var sum = 0;
    for (var i = 0; i < 7; i++) {
      var dStr = addDays(weekStartStr, i);
      var dt = parseDate(dStr);
      if (!dt) continue;
      if (dt.getFullYear() === GOAL_YEAR) {
        var m = dt.getMonth();
        sum += monthTarget(goals, GOAL_YEAR, m) / daysInMonth(GOAL_YEAR, m);
      }
    }
    return sum;
  }

  function expectedToDate(goals, dateStr) {
    var dt = parseDate(dateStr);
    if (!dt) return 0;
    var y = dt.getFullYear();
    if (y < GOAL_YEAR) return 0;
    if (y > GOAL_YEAR) return yearTarget(goals);
    var mIdx = dt.getMonth();
    var day = dt.getDate();
    var sum = 0;
    for (var m = 0; m < mIdx; m++) {
      sum += monthTarget(goals, GOAL_YEAR, m);
    }
    sum += monthTarget(goals, GOAL_YEAR, mIdx) * (day / daysInMonth(GOAL_YEAR, mIdx));
    return sum;
  }

  function kmBetween(runs, fromStr, toStrArg) {
    if (!Array.isArray(runs)) return 0;
    var sum = 0;
    for (var i = 0; i < runs.length; i++) {
      var r = runs[i];
      if (r.date >= fromStr && r.date <= toStrArg) {
        var km = Number(r.distanceKm);
        if (isFinite(km) && km > 0) sum += km;
      }
    }
    return sum;
  }

  function countBetween(items, fromStr, toStrArg) {
    if (!Array.isArray(items)) return 0;
    var count = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var d = typeof it === 'string' ? it : (it && it.date);
      if (d && d >= fromStr && d <= toStrArg) count++;
    }
    return count;
  }

  function isHabitDone(habitId, habitLog, dateStr) {
    var list = habitLog && habitLog[dateStr];
    return Array.isArray(list) && list.indexOf(habitId) !== -1;
  }

  function streak(habitId, habitLog, today) {
    var cursor = isHabitDone(habitId, habitLog, today) ? today : addDays(today, -1);
    var count = 0;
    while (isHabitDone(habitId, habitLog, cursor)) {
      count++;
      cursor = addDays(cursor, -1);
      if (count > 2000) break;
    }
    return count;
  }

  function bestStreak(habitId, habitLog) {
    if (!habitLog) return 0;
    var dates = Object.keys(habitLog).filter(function (d) {
      return parseDate(d) && isHabitDone(habitId, habitLog, d);
    }).sort();
    var best = 0;
    var cur = 0;
    var prev = null;
    for (var i = 0; i < dates.length; i++) {
      if (prev && addDays(prev, 1) === dates[i]) {
        cur++;
      } else {
        cur = 1;
      }
      if (cur > best) best = cur;
      prev = dates[i];
    }
    return best;
  }

  function habitCompletionPct(activeHabits, habitLog, fromStr, toStrArg, todayLimit) {
    if (!Array.isArray(activeHabits) || activeHabits.length === 0) return 0;
    var end = todayLimit && toStrArg > todayLimit ? todayLimit : toStrArg;
    if (end < fromStr) return 0;
    var days = diffDays(fromStr, end) + 1;
    var possible = days * activeHabits.length;
    var done = 0;
    for (var i = 0; i < days; i++) {
      var d = addDays(fromStr, i);
      var log = habitLog && habitLog[d];
      if (!Array.isArray(log)) continue;
      for (var j = 0; j < activeHabits.length; j++) {
        if (log.indexOf(activeHabits[j].id) !== -1) done++;
      }
    }
    return possible > 0 ? Math.round((done / possible) * 100) : 0;
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function countOverlapDays(startStr, endStr, winStart, winEnd) {
    if (!winStart || !winEnd || winEnd < winStart || endStr <= startStr) return 0;
    // Count days d where startStr < d <= endStr and winStart <= d <= winEnd
    var effStart = addDays(startStr, 1);
    var lo = effStart > winStart ? effStart : winStart;
    var hi = endStr < winEnd ? endStr : winEnd;
    if (hi < lo) return 0;
    return diffDays(lo, hi) + 1;
  }

  function weightTargetAt(dateStr, startDate, startKg, targetKg, ratePerWeek, holdFrom, holdTo) {
    if (!isFinite(startKg) || !isFinite(targetKg) || !startDate) return null;
    var rate = clamp(isFinite(ratePerWeek) ? ratePerWeek : 0.25, 0.1, 0.5);
    if (dateStr <= startDate) return startKg;
    var totalDays = diffDays(startDate, dateStr);
    var holdDays = countOverlapDays(startDate, dateStr, holdFrom, holdTo);
    var effectiveWeeks = Math.max(0, totalDays - holdDays) / 7;
    if (targetKg <= startKg) {
      return Math.max(targetKg, startKg - rate * effectiveWeeks);
    }
    return Math.min(targetKg, startKg + rate * effectiveWeeks);
  }

  function rollingAvg(weights, dateStr, windowDays) {
    var win = windowDays || 7;
    if (!Array.isArray(weights) || weights.length === 0) return null;
    var fromStr = addDays(dateStr, -(win - 1));
    var sum = 0;
    var count = 0;
    for (var i = 0; i < weights.length; i++) {
      var w = weights[i];
      if (w.date >= fromStr && w.date <= dateStr && isFinite(Number(w.kg))) {
        sum += Number(w.kg);
        count++;
      }
    }
    return count > 0 ? sum / count : null;
  }

  function sortedWeights(weights) {
    if (!Array.isArray(weights)) return [];
    return weights.slice().sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    });
  }

  function lossRateLast14(weights, refDate) {
    var list = sortedWeights(weights);
    if (list.length < 2) return null;
    var latestDate = refDate || list[list.length - 1].date;
    // Compare 7-day avg ending at latestDate vs 7-day avg ending 14 days earlier
    var currentAvg = rollingAvg(list, latestDate, 7);
    var prevDate = addDays(latestDate, -14);
    var prevAvg = rollingAvg(list, prevDate, 7);
    if (currentAvg === null || prevAvg === null) return null;
    // Ensure we actually have entries spanning at least 7 days back
    var earliest = list[0].date;
    if (diffDays(earliest, latestDate) < 7) return null;
    // Positive value means weight lost per week (kg/week)
    return (prevAvg - currentAvg) / 2;
  }

  function bmi(kg, cm) {
    if (!isFinite(kg) || !isFinite(cm) || kg <= 0 || cm <= 0) return null;
    var m = cm / 100;
    return kg / (m * m);
  }

  function hrZones(maxHr) {
    if (!isFinite(maxHr) || maxHr <= 0) return [];
    var bands = [
      { zone: 'Z1', name: 'Recovery', lo: 0.50, hi: 0.60 },
      { zone: 'Z2', name: 'Easy / Aerobic', lo: 0.60, hi: 0.70 },
      { zone: 'Z3', name: 'Steady', lo: 0.70, hi: 0.80 },
      { zone: 'Z4', name: 'Threshold', lo: 0.80, hi: 0.90 },
      { zone: 'Z5', name: 'VO2 Max', lo: 0.90, hi: 1.00 }
    ];
    return bands.map(function (b) {
      return {
        zone: b.zone,
        name: b.name,
        min: Math.round(maxHr * b.lo),
        max: Math.round(maxHr * b.hi)
      };
    });
  }

  function bestLogged(runs, distanceKm) {
    if (!Array.isArray(runs) || !isFinite(distanceKm) || distanceKm <= 0) return null;
    var upper = distanceKm * 1.03;
    var best = null;
    for (var i = 0; i < runs.length; i++) {
      var r = runs[i];
      var d = Number(r.distanceKm);
      var sec = Number(r.durationSec);
      if (isFinite(d) && isFinite(sec) && sec > 0 && d >= distanceKm && d <= upper) {
        if (!best || sec < best.durationSec) {
          best = r;
        }
      }
    }
    return best;
  }

  function fasterPb(manualPbStr, loggedRun) {
    var manualSec = parseDuration(manualPbStr);
    var loggedSec = loggedRun ? Number(loggedRun.durationSec) : null;
    if (manualSec && loggedSec) {
      return manualSec <= loggedSec
        ? { durationSec: manualSec, source: 'manual' }
        : { durationSec: loggedSec, source: 'logged', date: loggedRun.date };
    }
    if (manualSec) return { durationSec: manualSec, source: 'manual' };
    if (loggedSec) return { durationSec: loggedSec, source: 'logged', date: loggedRun.date };
    return null;
  }

  function validateBackup(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.version !== 1) return false;
    if (!obj.goals || typeof obj.goals !== 'object') return false;
    if (!Array.isArray(obj.goals.monthlyKm) || obj.goals.monthlyKm.length !== 12) return false;
    if (!Array.isArray(obj.runs) || !Array.isArray(obj.weights) || !Array.isArray(obj.habits)) return false;
    if (!obj.habitLog || typeof obj.habitLog !== 'object') return false;
    if (!Array.isArray(obj.gymLog)) return false;
    return true;
  }

  var Logic = {
    GOAL_YEAR: GOAL_YEAR,
    MONTH_NAMES: MONTH_NAMES,
    todayStr: todayStr,
    toStr: toStr,
    parseDate: parseDate,
    addDays: addDays,
    diffDays: diffDays,
    weekStart: weekStart,
    daysInMonth: daysInMonth,
    monthStart: monthStart,
    monthEnd: monthEnd,
    fmtShortDate: fmtShortDate,
    fmtMonthYear: fmtMonthYear,
    parseDuration: parseDuration,
    fmtDuration: fmtDuration,
    fmtPace: fmtPace,
    monthTarget: monthTarget,
    yearTarget: yearTarget,
    weekTarget: weekTarget,
    expectedToDate: expectedToDate,
    kmBetween: kmBetween,
    countBetween: countBetween,
    isHabitDone: isHabitDone,
    streak: streak,
    bestStreak: bestStreak,
    habitCompletionPct: habitCompletionPct,
    weightTargetAt: weightTargetAt,
    rollingAvg: rollingAvg,
    sortedWeights: sortedWeights,
    lossRateLast14: lossRateLast14,
    bmi: bmi,
    hrZones: hrZones,
    bestLogged: bestLogged,
    fasterPb: fasterPb,
    validateBackup: validateBackup
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Logic;
  } else {
    root.Logic = Logic;
  }
})(typeof window !== 'undefined' ? window : globalThis);
