(function () {
  'use strict';

  var L = window.Logic;
  var STORAGE_KEY = 'goals2027.v1';

  var state = null;
  var ui = {
    tab: 'home',
    habitDate: L.todayStr(),
    habitEditMode: false,
    editingRunId: null,
    showAddRace: false,
    toastTimer: null
  };

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtNum(val, decimals) {
    if (!isFinite(val)) return '--';
    return Number(val).toFixed(decimals == null ? 1 : decimals);
  }

  function defaultState() {
    return {
      version: 1,
      setupDone: false,
      lastBackup: null,
      profile: { heightCm: null, age: null, maxHr: null, restHr: null },
      goals: {
        monthlyKm: [100, 130, 150, 120, 90, 140, 160, 170, 180, 190, 170, 100],
        runsPerWeek: 4,
        gymPerWeek: 3,
        races: [
          {
            id: 'race_byu',
            name: 'Backyard Ultra (24 h limit)',
            date: '2027-04-10',
            distanceKm: null,
            target: '12 yards (80 km)',
            stretch: '16 yards (107 km)',
            pb: '',
            result: ''
          },
          {
            id: 'race_5k',
            name: '5K',
            date: '',
            distanceKm: 5,
            target: '21:00',
            stretch: '19:59',
            pb: '',
            result: ''
          },
          {
            id: 'race_10k',
            name: '10K',
            date: '',
            distanceKm: 10,
            target: '44:00',
            stretch: '42:00',
            pb: '',
            result: ''
          },
          {
            id: 'race_hm',
            name: 'Half Marathon',
            date: '',
            distanceKm: 21.0975,
            target: '1:40:00',
            stretch: '1:35:00',
            pb: '',
            result: ''
          },
          {
            id: 'race_fm',
            name: 'Marathon',
            date: '',
            distanceKm: 42.195,
            target: '3:30:00',
            stretch: '3:20:00',
            pb: '',
            result: ''
          }
        ],
        weight: {
          targetKg: null,
          ratePerWeek: 0.25,
          holdFrom: '2027-03-27',
          holdTo: '2027-04-17'
        }
      },
      runs: [],
      weights: [],
      habits: [
        { id: 'hab_water', name: 'Drink 3 L water', archived: false },
        { id: 'hab_food', name: 'Eat well (protein + veg each meal)', archived: false },
        { id: 'hab_weigh', name: 'Morning weigh-in', archived: false },
        { id: 'hab_sleep', name: 'Sleep 7.5 h+', archived: false },
        { id: 'hab_mob', name: '10 min mobility', archived: false }
      ],
      habitLog: {},
      gymLog: []
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      if (!L.validateBackup(parsed)) return defaultState();
      // Merge profile/weight defaults defensively
      var def = defaultState();
      parsed.profile = Object.assign({}, def.profile, parsed.profile || {});
      parsed.goals.weight = Object.assign({}, def.goals.weight, parsed.goals.weight || {});
      if (!Array.isArray(parsed.goals.races)) parsed.goals.races = def.goals.races;
      return parsed;
    } catch (e) {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      toast('Could not save data (storage full or blocked)');
    }
  }

  function toast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(function () {
      el.hidden = true;
    }, 2600);
  }

  function activeHabits() {
    return state.habits.filter(function (h) { return !h.archived; });
  }

  function parseDecimal(val) {
    if (typeof val !== 'string') val = String(val == null ? '' : val);
    var cleaned = val.trim().replace(',', '.');
    if (!cleaned) return null;
    var n = Number(cleaned);
    return isFinite(n) ? n : null;
  }

  function progressBar(labelLeft, labelRight, value, target, colorClass) {
    var pct = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
    return (
      '<div class="progress-wrap">' +
        '<div class="progress-labels">' +
          '<span>' + labelLeft + '</span>' +
          '<span>' + labelRight + '</span>' +
        '</div>' +
        '<div class="progress-track">' +
          '<div class="progress-fill ' + (colorClass || '') + '" style="width:' + pct + '%"></div>' +
        '</div>' +
      '</div>'
    );
  }

  function render() {
    var shell = document.getElementById('app');
    var nav = document.getElementById('bottom-nav');
    var topbar = document.getElementById('topbar');
    var view = document.getElementById('view');

    if (!state.setupDone) {
      shell.classList.add('setup-mode');
      nav.hidden = true;
      topbar.innerHTML = '<div><h1>2027 Goals</h1><div class="subtitle">Private device-only setup</div></div>';
      view.innerHTML = renderSetup();
      bindSetup();
      return;
    }

    shell.classList.remove('setup-mode');
    nav.hidden = false;

    var buttons = nav.querySelectorAll('.nav-btn');
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      b.classList.toggle('active', b.getAttribute('data-tab') === ui.tab);
    }

    if (ui.tab === 'home') {
      topbar.innerHTML = '<div><h1>2027 Goals</h1><div class="subtitle">' + esc(L.fmtShortDate(L.todayStr())) + '</div></div>';
      view.innerHTML = renderHome();
      bindHome();
    } else if (ui.tab === 'habits') {
      topbar.innerHTML =
        '<div><h1>Habits</h1><div class="subtitle">Daily checklist & streaks</div></div>' +
        '<button type="button" class="btn btn-sm ' + (ui.habitEditMode ? 'btn-primary' : 'btn-outline') + '" id="toggle-habit-edit">' +
          (ui.habitEditMode ? 'Done' : 'Edit habits') +
        '</button>';
      view.innerHTML = renderHabits();
      bindHabits();
    } else if (ui.tab === 'runs') {
      topbar.innerHTML = '<div><h1>Runs</h1><div class="subtitle">Log & distance progress</div></div>';
      view.innerHTML = renderRuns();
      bindRuns();
    } else if (ui.tab === 'weight') {
      topbar.innerHTML = '<div><h1>Weight</h1><div class="subtitle">7-day average & plan</div></div>';
      view.innerHTML = renderWeight();
      bindWeight();
    } else if (ui.tab === 'goals') {
      topbar.innerHTML = '<div><h1>Goals</h1><div class="subtitle">Targets, profile & backup</div></div>';
      view.innerHTML = renderGoals();
      bindGoals();
    }
  }

  /* ---------------- SETUP ---------------- */

  function renderSetup() {
    var today = L.todayStr();
    return (
      '<div class="banner banner-blue">' +
        '<div><strong>Private by design:</strong> everything you enter stays only on this device. Nothing is sent anywhere.</div>' +
      '</div>' +
      '<div class="card">' +
        '<h2 class="card-title">Set up your profile</h2>' +
        '<p class="muted small mt-8 mb-0">Enter your baseline numbers to unlock weight targets, BMI, and heart rate zones. You can change any of these later in Goals.</p>' +
        '<form id="setup-form" class="mt-16">' +
          '<div class="form-grid">' +
            '<div class="field">' +
              '<label for="s-height">Height (cm)</label>' +
              '<input id="s-height" type="text" inputmode="decimal" placeholder="e.g. 175" required>' +
            '</div>' +
            '<div class="field">' +
              '<label for="s-age">Age (years)</label>' +
              '<input id="s-age" type="number" inputmode="numeric" min="12" max="110" placeholder="e.g. 25" required>' +
            '</div>' +
            '<div class="field">' +
              '<label for="s-maxhr">Max HR (bpm)</label>' +
              '<input id="s-maxhr" type="number" inputmode="numeric" min="100" max="240" placeholder="e.g. 190" required>' +
            '</div>' +
            '<div class="field">' +
              '<label for="s-resthr">Resting HR (bpm)</label>' +
              '<input id="s-resthr" type="number" inputmode="numeric" min="30" max="120" placeholder="e.g. 55">' +
            '</div>' +
            '<div class="field">' +
              '<label for="s-weight">Current weight (kg)</label>' +
              '<input id="s-weight" type="text" inputmode="decimal" placeholder="e.g. 75.0" required>' +
            '</div>' +
            '<div class="field">' +
              '<label for="s-targetw">Target weight (kg)</label>' +
              '<input id="s-targetw" type="text" inputmode="decimal" placeholder="e.g. 70.0" required>' +
            '</div>' +
            '<div class="field full">' +
              '<label for="s-wdate">Weigh-in date</label>' +
              '<input id="s-wdate" type="date" value="' + esc(today) + '" max="' + esc(today) + '" required>' +
            '</div>' +
          '</div>' +
          '<div id="setup-err" class="error-text"></div>' +
          '<button type="submit" class="btn btn-primary btn-block mt-16">Start tracking 2027</button>' +
        '</form>' +
      '</div>'
    );
  }

  function bindSetup() {
    var form = document.getElementById('setup-form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = document.getElementById('setup-err');
      var height = parseDecimal(document.getElementById('s-height').value);
      var age = Number(document.getElementById('s-age').value);
      var maxHr = Number(document.getElementById('s-maxhr').value);
      var restRaw = document.getElementById('s-resthr').value.trim();
      var restHr = restRaw ? Number(restRaw) : null;
      var curW = parseDecimal(document.getElementById('s-weight').value);
      var targetW = parseDecimal(document.getElementById('s-targetw').value);
      var wDate = document.getElementById('s-wdate').value || L.todayStr();

      if (!height || height < 100 || height > 250) { err.textContent = 'Enter a valid height in cm.'; return; }
      if (!isFinite(age) || age < 12 || age > 110) { err.textContent = 'Enter a valid age.'; return; }
      if (!isFinite(maxHr) || maxHr < 100 || maxHr > 240) { err.textContent = 'Enter a valid max HR.'; return; }
      if (restHr !== null && (!isFinite(restHr) || restHr < 30 || restHr > 120)) { err.textContent = 'Enter a valid resting HR or leave blank.'; return; }
      if (!curW || curW < 30 || curW > 300) { err.textContent = 'Enter a valid current weight in kg.'; return; }
      if (!targetW || targetW < 30 || targetW > 300) { err.textContent = 'Enter a valid target weight in kg.'; return; }

      state.profile = { heightCm: height, age: age, maxHr: maxHr, restHr: restHr };
      state.goals.weight.targetKg = targetW;
      state.weights = [{ id: uid('w'), date: wDate, kg: curW }];
      state.setupDone = true;
      saveState();
      ui.tab = 'home';
      render();
      toast('Profile saved locally');
    });
  }

  /* ---------------- HOME ---------------- */

  function renderHome() {
    var today = L.todayStr();
    var todayDt = L.parseDate(today);
    var html = '';

    // Pre-2027 banner
    if (today < '2027-01-01') {
      var daysTo2027 = L.diffDays(today, '2027-01-01');
      html +=
        '<div class="banner banner-accent">' +
          '<div><strong>2027 starts in ' + daysTo2027 + ' day' + (daysTo2027 === 1 ? '' : 's') + '.</strong> You can already log runs, weight, and habits.</div>' +
        '</div>';
    }

    // Backup reminder banner
    var needsBackup = !state.lastBackup || L.diffDays(state.lastBackup.slice(0, 10), today) > 14;
    if (needsBackup) {
      var backupMsg = state.lastBackup
        ? 'Last backup was ' + L.diffDays(state.lastBackup.slice(0, 10), today) + ' days ago.'
        : 'No backup yet — save a copy to Files/iCloud.';
      html +=
        '<div class="banner banner-amber">' +
          '<div>' + esc(backupMsg) + '</div>' +
          '<button type="button" class="btn btn-sm" id="home-backup-btn">Backup</button>' +
        '</div>';
    }

    var wStart = L.weekStart(today);
    var wEnd = L.addDays(wStart, 6);
    var wTarget = L.weekTarget(state.goals, wStart);
    var wKm = L.kmBetween(state.runs, wStart, wEnd);
    var wRuns = L.countBetween(state.runs, wStart, wEnd);
    var wGym = L.countBetween(state.gymLog, wStart, wEnd);
    var habs = activeHabits();
    var wHabPct = L.habitCompletionPct(habs, state.habitLog, wStart, wEnd, today);

    html +=
      '<div class="card">' +
        '<div class="card-header">' +
          '<h2 class="card-title">This week</h2>' +
          '<span class="card-meta">' + esc(L.fmtShortDate(wStart)) + ' – ' + esc(L.fmtShortDate(wEnd)) + '</span>' +
        '</div>' +
        '<div class="big-num">' + fmtNum(wKm, 1) + ' <small>/ ' + fmtNum(wTarget, 1) + ' km</small></div>' +
        progressBar(
          '<strong>' + (wTarget > 0 ? Math.round((wKm / wTarget) * 100) : 0) + '%</strong> of weekly target',
          wTarget > 0 ? (wKm >= wTarget ? 'Target hit!' : fmtNum(wTarget - wKm, 1) + ' km left') : 'Pre-2027 week',
          wKm,
          wTarget || 1,
          wKm >= wTarget && wTarget > 0 ? 'green' : ''
        ) +
        '<div class="stat-grid">' +
          '<div class="stat"><div class="stat-label">Runs</div><div class="stat-value">' + wRuns + ' / ' + state.goals.runsPerWeek + '</div></div>' +
          '<div class="stat"><div class="stat-label">Gym</div><div class="stat-value">' + wGym + ' / ' + state.goals.gymPerWeek + '</div></div>' +
          '<div class="stat"><div class="stat-label">Habits</div><div class="stat-value">' + wHabPct + '%</div></div>' +
        '</div>' +
      '</div>';

    // This month
    var curYear = todayDt.getFullYear();
    var curMonthIdx = todayDt.getMonth();
    var mStart = L.monthStart(curYear, curMonthIdx);
    var mEnd = L.monthEnd(curYear, curMonthIdx);
    var mTarget = L.monthTarget(state.goals, curYear, curMonthIdx);
    var mKm = L.kmBetween(state.runs, mStart, mEnd);
    var mHabPct = L.habitCompletionPct(habs, state.habitLog, mStart, mEnd, today);

    var sortedW = L.sortedWeights(state.weights);
    var mWeights = sortedW.filter(function (w) { return w.date >= mStart && w.date <= mEnd; });
    var mWeightChange = mWeights.length >= 2
      ? (mWeights[mWeights.length - 1].kg - mWeights[0].kg)
      : null;

    html +=
      '<div class="card">' +
        '<div class="card-header">' +
          '<h2 class="card-title">This month</h2>' +
          '<span class="card-meta">' + esc(L.fmtMonthYear(curYear, curMonthIdx)) + '</span>' +
        '</div>' +
        '<div class="big-num">' + fmtNum(mKm, 1) + ' <small>/ ' + fmtNum(mTarget, 0) + ' km</small></div>' +
        progressBar(
          '<strong>' + (mTarget > 0 ? Math.round((mKm / mTarget) * 100) : 0) + '%</strong> of monthly target',
          mTarget > 0 ? (mKm >= mTarget ? 'Target hit!' : fmtNum(mTarget - mKm, 1) + ' km left') : 'Starts Jan 2027',
          mKm,
          mTarget || 1,
          mKm >= mTarget && mTarget > 0 ? 'green' : 'blue'
        ) +
        '<div class="stat-grid two">' +
          '<div class="stat"><div class="stat-label">Habits</div><div class="stat-value">' + mHabPct + '%</div></div>' +
          '<div class="stat"><div class="stat-label">Weight change</div><div class="stat-value">' +
            (mWeightChange !== null ? (mWeightChange > 0 ? '+' : '') + fmtNum(mWeightChange, 1) + ' kg' : '--') +
          '</div></div>' +
        '</div>' +
      '</div>';

    // Year 2027
    var yTarget = L.yearTarget(state.goals);
    var yKm = L.kmBetween(state.runs, '2027-01-01', '2027-12-31');
    var expected = L.expectedToDate(state.goals, today);
    var paceDiff = yKm - expected;
    var pacePill = today < '2027-01-01'
      ? '<span class="pill">Starts Jan 1</span>'
      : paceDiff >= -1
        ? '<span class="pill green">On pace (+' + fmtNum(Math.max(0, paceDiff), 1) + ' km)</span>'
        : '<span class="pill amber">Behind ' + fmtNum(Math.abs(paceDiff), 1) + ' km</span>';

    var weightProgressHtml = '';
    if (sortedW.length > 0 && state.goals.weight.targetKg) {
      var startKg = sortedW[0].kg;
      var latestW = sortedW[sortedW.length - 1];
      var avg7 = L.rollingAvg(sortedW, latestW.date, 7) || latestW.kg;
      var targetKg = state.goals.weight.targetKg;
      var totalDelta = Math.abs(startKg - targetKg);
      var doneDelta = startKg >= targetKg ? (startKg - avg7) : (avg7 - startKg);
      var wDone = Math.max(0, doneDelta);
      weightProgressHtml = progressBar(
        'Weight: <strong>' + fmtNum(startKg, 1) + '</strong> → <strong>' + fmtNum(avg7, 1) + ' kg</strong> (7d avg)',
        'Goal ' + fmtNum(targetKg, 1) + ' kg',
        wDone,
        totalDelta || 1,
        'green'
      );
    }

    html +=
      '<div class="card">' +
        '<div class="card-header">' +
          '<h2 class="card-title">Year 2027</h2>' +
          pacePill +
        '</div>' +
        '<div class="big-num">' + fmtNum(yKm, 1) + ' <small>/ ' + fmtNum(yTarget, 0) + ' km</small></div>' +
        progressBar(
          '<strong>' + (yTarget > 0 ? Math.round((yKm / yTarget) * 100) : 0) + '%</strong> of yearly goal',
          'Expected to date: ' + fmtNum(expected, 1) + ' km',
          yKm,
          yTarget || 1,
          ''
        ) +
        weightProgressHtml +
      '</div>';

    // Race countdowns
    var datedRaces = state.goals.races.filter(function (r) { return !!r.date; }).sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    });
    if (datedRaces.length > 0) {
      var rows = datedRaces.map(function (r) {
        var d = L.diffDays(today, r.date);
        var badge = d > 0
          ? '<span class="pill accent">' + d + 'd left</span>'
          : d === 0
            ? '<span class="pill green">Race day!</span>'
            : '<span class="pill">' + (r.result ? esc(r.result) : 'Done') + '</span>';
        return (
          '<div class="race-countdown">' +
            '<div>' +
              '<strong>' + esc(r.name) + '</strong>' +
              '<div class="tiny muted">' + esc(r.date) + (r.target ? ' · Target: ' + esc(r.target) : '') + '</div>' +
            '</div>' +
            badge +
          '</div>'
        );
      }).join('');
      html +=
        '<div class="card">' +
          '<div class="card-header"><h2 class="card-title">Race countdowns</h2></div>' +
          rows +
        '</div>';
    }

    return html;
  }

  function bindHome() {
    var b = document.getElementById('home-backup-btn');
    if (b) b.addEventListener('click', doBackup);
  }

  /* ---------------- HABITS ---------------- */

  function renderHabits() {
    var today = L.todayStr();
    var date = ui.habitDate;
    var isToday = date === today;
    var habs = activeHabits();

    var html =
      '<div class="card">' +
        '<div class="day-nav">' +
          '<button type="button" class="icon-btn" id="hab-prev" aria-label="Previous day">‹</button>' +
          '<div class="day-label">' +
            '<strong>' + (isToday ? 'Today' : esc(L.fmtShortDate(date))) + '</strong>' +
            '<span>' + esc(date) + '</span>' +
          '</div>' +
          '<button type="button" class="icon-btn" id="hab-next" aria-label="Next day"' + (date >= today ? ' disabled' : '') + '>›</button>' +
        '</div>' +
      '</div>';

    if (ui.habitEditMode) {
      html += '<div class="card"><h2 class="card-title">Add habit</h2>' +
        '<form id="add-habit-form" class="row mt-12">' +
          '<input id="new-habit-name" type="text" placeholder="e.g. Read 15 min" class="grow" required>' +
          '<button type="submit" class="btn btn-primary">Add</button>' +
        '</form></div>';

      html += '<div class="card"><h2 class="card-title">Manage habits</h2><div class="habit-list mt-12">';
      if (state.habits.length === 0) {
        html += '<p class="muted small">No habits yet.</p>';
      }
      state.habits.forEach(function (h, idx) {
        html +=
          '<div class="habit-edit-row" data-hid="' + esc(h.id) + '">' +
            '<input type="text" class="habit-rename-input" value="' + esc(h.name) + '" data-hid="' + esc(h.id) + '">' +
            '<div class="row between wrap">' +
              '<div class="row">' +
                '<button type="button" class="btn btn-sm btn-outline hab-move-up" data-idx="' + idx + '"' + (idx === 0 ? ' disabled' : '') + '>↑</button>' +
                '<button type="button" class="btn btn-sm btn-outline hab-move-dn" data-idx="' + idx + '"' + (idx === state.habits.length - 1 ? ' disabled' : '') + '>↓</button>' +
                '<button type="button" class="btn btn-sm btn-outline hab-archive" data-hid="' + esc(h.id) + '">' + (h.archived ? 'Restore' : 'Archive') + '</button>' +
              '</div>' +
              '<button type="button" class="btn btn-sm btn-danger hab-delete" data-hid="' + esc(h.id) + '">Delete</button>' +
            '</div>' +
          '</div>';
      });
      html += '</div></div>';
      return html;
    }

    var gymDone = state.gymLog.indexOf(date) !== -1;
    var wStart = L.weekStart(date);
    var wEnd = L.addDays(wStart, 6);
    var wGymCount = L.countBetween(state.gymLog, wStart, wEnd);

    html +=
      '<div class="card">' +
        '<div class="habit-list">' +
          '<button type="button" class="habit-item gym' + (gymDone ? ' checked' : '') + '" id="gym-toggle">' +
            '<span class="check-circle">' + (gymDone ? '✓' : '') + '</span>' +
            '<div class="habit-info">' +
              '<div class="habit-name">Gym session</div>' +
              '<div class="habit-meta"><span>This week: ' + wGymCount + ' / ' + state.goals.gymPerWeek + '</span></div>' +
            '</div>' +
          '</button>';

    if (habs.length === 0) {
      html += '<p class="muted small mt-8">No active habits. Tap "Edit habits" to add one.</p>';
    }

    habs.forEach(function (h) {
      var done = L.isHabitDone(h.id, state.habitLog, date);
      var cur = L.streak(h.id, state.habitLog, today);
      var best = L.bestStreak(h.id, state.habitLog);
      var dots = '';
      for (var d = 6; d >= 0; d--) {
        var ds = L.addDays(today, -d);
        dots += '<span class="dot' + (L.isHabitDone(h.id, state.habitLog, ds) ? ' on' : '') + '"></span>';
      }
      html +=
        '<button type="button" class="habit-item' + (done ? ' checked' : '') + '" data-toggle-hab="' + esc(h.id) + '">' +
          '<span class="check-circle">' + (done ? '✓' : '') + '</span>' +
          '<div class="habit-info">' +
            '<div class="habit-name">' + esc(h.name) + '</div>' +
            '<div class="habit-meta">' +
              '<span>🔥 ' + cur + 'd</span>' +
              '<span>Best ' + best + 'd</span>' +
              '<span class="dots-7" title="Last 7 days">' + dots + '</span>' +
            '</div>' +
          '</div>' +
        '</button>';
    });

    html += '</div></div>';
    return html;
  }

  function bindHabits() {
    var editBtn = document.getElementById('toggle-habit-edit');
    if (editBtn) editBtn.addEventListener('click', function () {
      ui.habitEditMode = !ui.habitEditMode;
      render();
    });

    var prev = document.getElementById('hab-prev');
    if (prev) prev.addEventListener('click', function () {
      ui.habitDate = L.addDays(ui.habitDate, -1);
      render();
    });

    var next = document.getElementById('hab-next');
    if (next) next.addEventListener('click', function () {
      var cand = L.addDays(ui.habitDate, 1);
      if (cand <= L.todayStr()) {
        ui.habitDate = cand;
        render();
      }
    });

    if (ui.habitEditMode) {
      var addForm = document.getElementById('add-habit-form');
      addForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var input = document.getElementById('new-habit-name');
        var name = input.value.trim();
        if (!name) return;
        state.habits.push({ id: uid('hab'), name: name, archived: false });
        saveState();
        render();
        toast('Habit added');
      });

      document.querySelectorAll('.habit-rename-input').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var hid = inp.getAttribute('data-hid');
          var h = state.habits.find(function (x) { return x.id === hid; });
          if (h && inp.value.trim()) {
            h.name = inp.value.trim();
            saveState();
            toast('Habit updated');
          }
        });
      });

      document.querySelectorAll('.hab-move-up').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var i = Number(btn.getAttribute('data-idx'));
          if (i > 0) {
            var tmp = state.habits[i - 1];
            state.habits[i - 1] = state.habits[i];
            state.habits[i] = tmp;
            saveState();
            render();
          }
        });
      });

      document.querySelectorAll('.hab-move-dn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var i = Number(btn.getAttribute('data-idx'));
          if (i < state.habits.length - 1) {
            var tmp = state.habits[i + 1];
            state.habits[i + 1] = state.habits[i];
            state.habits[i] = tmp;
            saveState();
            render();
          }
        });
      });

      document.querySelectorAll('.hab-archive').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var hid = btn.getAttribute('data-hid');
          var h = state.habits.find(function (x) { return x.id === hid; });
          if (h) {
            h.archived = !h.archived;
            saveState();
            render();
          }
        });
      });

      document.querySelectorAll('.hab-delete').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var hid = btn.getAttribute('data-hid');
          var h = state.habits.find(function (x) { return x.id === hid; });
          if (!h) return;
          if (!confirm('Delete "' + h.name + '" and its history?')) return;
          state.habits = state.habits.filter(function (x) { return x.id !== hid; });
          Object.keys(state.habitLog).forEach(function (d) {
            state.habitLog[d] = state.habitLog[d].filter(function (id) { return id !== hid; });
          });
          saveState();
          render();
          toast('Habit deleted');
        });
      });
      return;
    }

    var gymBtn = document.getElementById('gym-toggle');
    if (gymBtn) gymBtn.addEventListener('click', function () {
      var date = ui.habitDate;
      var idx = state.gymLog.indexOf(date);
      if (idx === -1) state.gymLog.push(date);
      else state.gymLog.splice(idx, 1);
      saveState();
      render();
    });

    document.querySelectorAll('[data-toggle-hab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var hid = btn.getAttribute('data-toggle-hab');
        var date = ui.habitDate;
        if (!Array.isArray(state.habitLog[date])) state.habitLog[date] = [];
        var list = state.habitLog[date];
        var idx = list.indexOf(hid);
        if (idx === -1) list.push(hid);
        else list.splice(idx, 1);
        saveState();
        render();
      });
    });
  }

  /* ---------------- RUNS ---------------- */

  function renderRunsChart() {
    var today = L.todayStr();
    var thisWs = L.weekStart(today);
    var weeks = [];
    var maxVal = 10;
    for (var i = 11; i >= 0; i--) {
      var ws = L.addDays(thisWs, -i * 7);
      var we = L.addDays(ws, 6);
      var km = L.kmBetween(state.runs, ws, we);
      var tgt = L.weekTarget(state.goals, ws);
      if (km > maxVal) maxVal = km;
      if (tgt > maxVal) maxVal = tgt;
      weeks.push({ ws: ws, km: km, tgt: tgt, label: ws.slice(5) });
    }
    maxVal = maxVal * 1.15;

    var W = 360, H = 170;
    var padL = 32, padR = 8, padT = 14, padB = 28;
    var plotW = W - padL - padR;
    var plotH = H - padT - padB;
    var slot = plotW / weeks.length;
    var barW = slot * 0.62;

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Last 12 weeks running distance chart">';
    // Grid lines
    [0, 0.5, 1].forEach(function (frac) {
      var y = padT + plotH - frac * plotH;
      var val = Math.round(maxVal * frac);
      svg += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="#334155" stroke-width="1"/>';
      svg += '<text x="' + (padL - 4) + '" y="' + (y + 4) + '" font-size="9" fill="#94a3b8" text-anchor="end">' + val + '</text>';
    });

    // Bars & target ticks
    weeks.forEach(function (wk, idx) {
      var x = padL + idx * slot + (slot - barW) / 2;
      var h = (wk.km / maxVal) * plotH;
      var y = padT + plotH - h;
      var color = wk.tgt > 0 && wk.km >= wk.tgt ? '#22c55e' : '#f97316';
      svg += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(0, h).toFixed(1) + '" rx="3" fill="' + color + '"/>';
      if (wk.tgt > 0) {
        var ty = padT + plotH - (wk.tgt / maxVal) * plotH;
        svg += '<line x1="' + (x - 2).toFixed(1) + '" y1="' + ty.toFixed(1) + '" x2="' + (x + barW + 2).toFixed(1) + '" y2="' + ty.toFixed(1) + '" stroke="#f8fafc" stroke-width="2"/>';
      }
      if (idx % 2 === 0 || idx === weeks.length - 1) {
        svg += '<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (H - 8) + '" font-size="8.5" fill="#94a3b8" text-anchor="middle">' + esc(wk.label) + '</text>';
      }
    });
    svg += '</svg>';

    return (
      '<div class="chart-box">' + svg + '</div>' +
      '<div class="legend">' +
        '<span class="legend-item"><span class="swatch" style="background:#f97316"></span>km logged</span>' +
        '<span class="legend-item"><span class="swatch" style="background:#22c55e"></span>target met</span>' +
        '<span class="legend-item"><span class="swatch" style="background:#f8fafc"></span>weekly target</span>' +
      '</div>'
    );
  }

  function renderRuns() {
    var today = L.todayStr();
    var editing = ui.editingRunId ? state.runs.find(function (r) { return r.id === ui.editingRunId; }) : null;

    var wStart = L.weekStart(today);
    var wEnd = L.addDays(wStart, 6);
    var wTgt = L.weekTarget(state.goals, wStart);
    var wKm = L.kmBetween(state.runs, wStart, wEnd);

    var dt = L.parseDate(today);
    var mStart = L.monthStart(dt.getFullYear(), dt.getMonth());
    var mEnd = L.monthEnd(dt.getFullYear(), dt.getMonth());
    var mTgt = L.monthTarget(state.goals, dt.getFullYear(), dt.getMonth());
    var mKm = L.kmBetween(state.runs, mStart, mEnd);

    var yTgt = L.yearTarget(state.goals);
    var yKm = L.kmBetween(state.runs, '2027-01-01', '2027-12-31');

    var html =
      '<div class="card">' +
        '<h2 class="card-title">' + (editing ? 'Edit run' : 'Log a run') + '</h2>' +
        '<form id="run-form" class="mt-12">' +
          '<div class="form-grid">' +
            '<div class="field">' +
              '<label for="r-date">Date</label>' +
              '<input id="r-date" type="date" value="' + esc(editing ? editing.date : today) + '" required>' +
            '</div>' +
            '<div class="field">' +
              '<label for="r-dist">Distance (km)</label>' +
              '<input id="r-dist" type="text" inputmode="decimal" placeholder="e.g. 10.0" value="' + esc(editing ? editing.distanceKm : '') + '" required>' +
            '</div>' +
            '<div class="field">' +
              '<label for="r-time">Time (mm:ss or h:mm:ss)</label>' +
              '<input id="r-time" type="text" placeholder="e.g. 48:30" value="' + esc(editing ? L.fmtDuration(editing.durationSec) : '') + '" required>' +
            '</div>' +
            '<div class="field">' +
              '<label for="r-note">Note (optional)</label>' +
              '<input id="r-note" type="text" placeholder="Easy, tempo, race…" value="' + esc(editing ? (editing.note || '') : '') + '">' +
            '</div>' +
          '</div>' +
          '<div id="run-err" class="error-text"></div>' +
          '<div class="row mt-12">' +
            '<button type="submit" class="btn btn-primary grow">' + (editing ? 'Save changes' : 'Add run') + '</button>' +
            (editing ? '<button type="button" class="btn btn-outline" id="run-cancel">Cancel</button>' : '') +
            (editing ? '<button type="button" class="btn btn-danger" id="run-delete">Delete</button>' : '') +
          '</div>' +
        '</form>' +
      '</div>';

    html +=
      '<div class="card">' +
        '<h2 class="card-title">Progress</h2>' +
        progressBar('Week', fmtNum(wKm, 1) + ' / ' + fmtNum(wTgt, 1) + ' km', wKm, wTgt || 1, wKm >= wTgt && wTgt > 0 ? 'green' : '') +
        progressBar('Month', fmtNum(mKm, 1) + ' / ' + fmtNum(mTgt, 0) + ' km', mKm, mTgt || 1, 'blue') +
        progressBar('2027', fmtNum(yKm, 1) + ' / ' + fmtNum(yTgt, 0) + ' km', yKm, yTgt || 1, '') +
      '</div>';

    html +=
      '<div class="card">' +
        '<div class="card-header"><h2 class="card-title">Last 12 weeks</h2></div>' +
        renderRunsChart() +
      '</div>';

    // Grouped run list
    var sorted = state.runs.slice().sort(function (a, b) {
      return a.date > b.date ? -1 : a.date < b.date ? 1 : 0;
    });
    html += '<div class="card"><h2 class="card-title">Run history</h2><div class="mt-8">';
    if (sorted.length === 0) {
      html += '<p class="muted small mb-0">No runs logged yet.</p>';
    } else {
      var lastGroup = '';
      sorted.forEach(function (r) {
        var rdt = L.parseDate(r.date);
        var group = rdt ? L.fmtMonthYear(rdt.getFullYear(), rdt.getMonth()) : r.date.slice(0, 7);
        if (group !== lastGroup) {
          html += '<div class="list-group-title">' + esc(group) + '</div>';
          lastGroup = group;
        }
        html +=
          '<button type="button" class="row-item" data-edit-run="' + esc(r.id) + '">' +
            '<div>' +
              '<strong>' + fmtNum(r.distanceKm, 2) + ' km</strong>' +
              '<div class="tiny muted">' + esc(r.date) + (r.note ? ' · ' + esc(r.note) : '') + '</div>' +
            '</div>' +
            '<div style="text-align:right">' +
              '<div><strong>' + esc(L.fmtDuration(r.durationSec)) + '</strong></div>' +
              '<div class="tiny muted">' + esc(L.fmtPace(r.durationSec, r.distanceKm)) + '</div>' +
            '</div>' +
          '</button>';
      });
    }
    html += '</div></div>';
    return html;
  }

  function bindRuns() {
    var form = document.getElementById('run-form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = document.getElementById('run-err');
      var date = document.getElementById('r-date').value;
      var dist = parseDecimal(document.getElementById('r-dist').value);
      var dur = L.parseDuration(document.getElementById('r-time').value);
      var note = document.getElementById('r-note').value.trim();

      if (!L.parseDate(date)) { err.textContent = 'Enter a valid date.'; return; }
      if (!dist || dist <= 0 || dist > 500) { err.textContent = 'Enter a valid distance in km.'; return; }
      if (!dur) { err.textContent = 'Enter a valid time (mm:ss or h:mm:ss).'; return; }

      if (ui.editingRunId) {
        var r = state.runs.find(function (x) { return x.id === ui.editingRunId; });
        if (r) {
          r.date = date;
          r.distanceKm = dist;
          r.durationSec = dur;
          r.note = note;
        }
        ui.editingRunId = null;
        toast('Run updated');
      } else {
        state.runs.push({ id: uid('run'), date: date, distanceKm: dist, durationSec: dur, note: note });
        toast('Run logged');
      }
      saveState();
      render();
    });

    var cancel = document.getElementById('run-cancel');
    if (cancel) cancel.addEventListener('click', function () {
      ui.editingRunId = null;
      render();
    });

    var del = document.getElementById('run-delete');
    if (del) del.addEventListener('click', function () {
      if (!confirm('Delete this run?')) return;
      state.runs = state.runs.filter(function (x) { return x.id !== ui.editingRunId; });
      ui.editingRunId = null;
      saveState();
      render();
      toast('Run deleted');
    });

    document.querySelectorAll('[data-edit-run]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.editingRunId = btn.getAttribute('data-edit-run');
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  /* ---------------- WEIGHT ---------------- */

  function renderWeightChart(sorted) {
    if (sorted.length === 0) {
      return '<p class="muted small mb-0">Add your first weigh-in to see the chart.</p>';
    }
    var today = L.todayStr();
    var start = sorted[0];
    var latest = sorted[sorted.length - 1];
    var wg = state.goals.weight;
    var endDate = latest.date > today ? latest.date : today;
    var totalSpan = Math.max(1, L.diffDays(start.date, endDate));

    var avgPoints = [];
    var planPoints = [];
    var vals = [];

    sorted.forEach(function (w) {
      vals.push(w.kg);
      var a = L.rollingAvg(sorted, w.date, 7);
      if (a !== null) {
        avgPoints.push({ date: w.date, val: a });
        vals.push(a);
      }
    });

    if (wg.targetKg) {
      var steps = Math.min(totalSpan, 60);
      for (var i = 0; i <= steps; i++) {
        var offset = Math.round((totalSpan * i) / Math.max(1, steps));
        var d = L.addDays(start.date, offset);
        var p = L.weightTargetAt(d, start.date, start.kg, wg.targetKg, wg.ratePerWeek, wg.holdFrom, wg.holdTo);
        if (p !== null) {
          planPoints.push({ date: d, val: p });
          vals.push(p);
        }
      }
    }

    var minV = Math.min.apply(null, vals) - 0.5;
    var maxV = Math.max.apply(null, vals) + 0.5;
    if (maxV - minV < 2) {
      var mid = (maxV + minV) / 2;
      minV = mid - 1;
      maxV = mid + 1;
    }

    var W = 360, H = 190;
    var padL = 36, padR = 12, padT = 14, padB = 26;
    var plotW = W - padL - padR;
    var plotH = H - padT - padB;

    function xFor(dateStr) {
      if (totalSpan === 0) return padL + plotW / 2;
      return padL + (L.diffDays(start.date, dateStr) / totalSpan) * plotW;
    }
    function yFor(v) {
      return padT + plotH - ((v - minV) / (maxV - minV)) * plotH;
    }

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Weight progress chart">';
    [0, 0.5, 1].forEach(function (frac) {
      var v = minV + frac * (maxV - minV);
      var y = yFor(v);
      svg += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="#334155" stroke-width="1"/>';
      svg += '<text x="' + (padL - 5) + '" y="' + (y + 3.5).toFixed(1) + '" font-size="9" fill="#94a3b8" text-anchor="end">' + fmtNum(v, 1) + '</text>';
    });

    if (planPoints.length >= 2) {
      var pPath = planPoints.map(function (pt, idx) {
        return (idx === 0 ? 'M' : 'L') + xFor(pt.date).toFixed(1) + ',' + yFor(pt.val).toFixed(1);
      }).join(' ');
      svg += '<path d="' + pPath + '" fill="none" stroke="#f97316" stroke-width="2" stroke-dasharray="5,4"/>';
    }

    if (avgPoints.length >= 2) {
      var aPath = avgPoints.map(function (pt, idx) {
        return (idx === 0 ? 'M' : 'L') + xFor(pt.date).toFixed(1) + ',' + yFor(pt.val).toFixed(1);
      }).join(' ');
      svg += '<path d="' + aPath + '" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linecap="round"/>';
    }

    sorted.forEach(function (w) {
      svg += '<circle cx="' + xFor(w.date).toFixed(1) + '" cy="' + yFor(w.kg).toFixed(1) + '" r="3.2" fill="#f8fafc" opacity="0.85"/>';
    });

    svg += '<text x="' + padL + '" y="' + (H - 6) + '" font-size="9" fill="#94a3b8">' + esc(start.date.slice(5)) + '</text>';
    if (endDate !== start.date) {
      svg += '<text x="' + (W - padR) + '" y="' + (H - 6) + '" font-size="9" fill="#94a3b8" text-anchor="end">' + esc(endDate.slice(5)) + '</text>';
    }
    svg += '</svg>';

    return (
      '<div class="chart-box">' + svg + '</div>' +
      '<div class="legend">' +
        '<span class="legend-item"><span class="swatch dot" style="background:#f8fafc"></span>Daily</span>' +
        '<span class="legend-item"><span class="swatch" style="background:#38bdf8"></span>7-day avg</span>' +
        '<span class="legend-item"><span class="swatch dashed"></span>Target plan</span>' +
      '</div>'
    );
  }

  function renderWeight() {
    var today = L.todayStr();
    var sorted = L.sortedWeights(state.weights);
    var start = sorted[0] || null;
    var latest = sorted[sorted.length - 1] || null;
    var wg = state.goals.weight;

    var avg7 = latest ? L.rollingAvg(sorted, latest.date, 7) : null;
    var targetToday = (start && wg.targetKg)
      ? L.weightTargetAt(today, start.date, start.kg, wg.targetKg, wg.ratePerWeek, wg.holdFrom, wg.holdTo)
      : null;
    var diff = (avg7 !== null && targetToday !== null) ? (avg7 - targetToday) : null;
    var curBmi = (latest && state.profile.heightCm) ? L.bmi(latest.kg, state.profile.heightCm) : null;
    var lossRate = L.lossRateLast14(sorted);

    var html =
      '<div class="card">' +
        '<h2 class="card-title">Log weight</h2>' +
        '<form id="weight-form" class="mt-12">' +
          '<div class="form-grid">' +
            '<div class="field">' +
              '<label for="w-date">Date</label>' +
              '<input id="w-date" type="date" value="' + esc(today) + '" required>' +
            '</div>' +
            '<div class="field">' +
              '<label for="w-kg">Weight (kg)</label>' +
              '<input id="w-kg" type="text" inputmode="decimal" placeholder="e.g. 75.0" required>' +
            '</div>' +
          '</div>' +
          '<div class="tiny muted mt-8">One entry per date — logging the same date replaces the existing entry.</div>' +
          '<div id="weight-err" class="error-text"></div>' +
          '<button type="submit" class="btn btn-primary btn-block mt-12">Save weigh-in</button>' +
        '</form>' +
      '</div>';

    if (lossRate !== null && lossRate > 0.75) {
      html +=
        '<div class="banner banner-red">' +
          '<div><strong>Losing too fast</strong> (' + fmtNum(lossRate, 2) + ' kg/wk) — eat more, especially during heavy training.</div>' +
        '</div>';
    }

    html +=
      '<div class="card">' +
        '<div class="card-header"><h2 class="card-title">Overview</h2>' +
          (wg.holdFrom && wg.holdTo && today >= wg.holdFrom && today <= wg.holdTo
            ? '<span class="pill blue">Hold window</span>' : '') +
        '</div>' +
        '<div class="stat-grid">' +
          '<div class="stat"><div class="stat-label">Latest</div><div class="stat-value">' + (latest ? fmtNum(latest.kg, 1) + ' kg' : '--') + '</div></div>' +
          '<div class="stat"><div class="stat-label">7-day avg</div><div class="stat-value">' + (avg7 !== null ? fmtNum(avg7, 1) + ' kg' : '--') + '</div></div>' +
          '<div class="stat"><div class="stat-label">Plan today</div><div class="stat-value">' + (targetToday !== null ? fmtNum(targetToday, 1) + ' kg' : '--') + '</div></div>' +
          '<div class="stat"><div class="stat-label">vs plan</div><div class="stat-value">' + (diff !== null ? (diff > 0 ? '+' : '') + fmtNum(diff, 1) + ' kg' : '--') + '</div></div>' +
          '<div class="stat"><div class="stat-label">BMI</div><div class="stat-value">' + (curBmi !== null ? fmtNum(curBmi, 1) : '--') + '</div></div>' +
          '<div class="stat"><div class="stat-label">Goal</div><div class="stat-value">' + (wg.targetKg ? fmtNum(wg.targetKg, 1) + ' kg' : '--') + '</div></div>' +
        '</div>' +
      '</div>';

    html +=
      '<div class="card">' +
        '<h2 class="card-title">Trend chart</h2>' +
        '<div class="mt-8">' + renderWeightChart(sorted) + '</div>' +
      '</div>';

    var desc = sorted.slice().reverse();
    html += '<div class="card"><h2 class="card-title">Entries</h2><div class="mt-8">';
    if (desc.length === 0) {
      html += '<p class="muted small mb-0">No weigh-ins yet.</p>';
    } else {
      desc.forEach(function (w) {
        html +=
          '<div class="row-item">' +
            '<div><strong>' + fmtNum(w.kg, 1) + ' kg</strong><div class="tiny muted">' + esc(w.date) + '</div></div>' +
            '<button type="button" class="btn btn-sm btn-danger" data-del-weight="' + esc(w.id) + '">Delete</button>' +
          '</div>';
      });
    }
    html += '</div></div>';
    return html;
  }

  function bindWeight() {
    var form = document.getElementById('weight-form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = document.getElementById('weight-err');
      var date = document.getElementById('w-date').value;
      var kg = parseDecimal(document.getElementById('w-kg').value);
      if (!L.parseDate(date)) { err.textContent = 'Enter a valid date.'; return; }
      if (!kg || kg < 30 || kg > 300) { err.textContent = 'Enter a valid weight in kg.'; return; }

      var existing = state.weights.find(function (w) { return w.date === date; });
      if (existing) {
        existing.kg = kg;
        toast('Weigh-in replaced');
      } else {
        state.weights.push({ id: uid('w'), date: date, kg: kg });
        toast('Weigh-in saved');
      }
      saveState();
      render();
    });

    document.querySelectorAll('[data-del-weight]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-weight');
        if (!confirm('Delete this weigh-in?')) return;
        state.weights = state.weights.filter(function (w) { return w.id !== id; });
        saveState();
        render();
        toast('Entry deleted');
      });
    });
  }

  /* ---------------- GOALS & SETTINGS ---------------- */

  function renderGoals() {
    var g = state.goals;
    var yTotal = L.yearTarget(g);

    var monthInputs = L.MONTH_NAMES.map(function (name, idx) {
      return (
        '<div class="field">' +
          '<label for="mk-' + idx + '">' + name + '</label>' +
          '<input id="mk-' + idx + '" data-month-km="' + idx + '" type="number" inputmode="decimal" min="0" value="' + esc(g.monthlyKm[idx]) + '">' +
        '</div>'
      );
    }).join('');

    var html =
      '<div class="card">' +
        '<div class="card-header">' +
          '<h2 class="card-title">2027 running targets</h2>' +
          '<span class="pill accent" id="year-sum-pill">Year: ' + fmtNum(yTotal, 0) + ' km</span>' +
        '</div>' +
        '<div class="months-grid">' + monthInputs + '</div>' +
        '<div class="form-grid mt-12">' +
          '<div class="field">' +
            '<label for="g-runs-wk">Runs per week</label>' +
            '<input id="g-runs-wk" type="number" inputmode="numeric" min="1" max="14" value="' + esc(g.runsPerWeek) + '">' +
          '</div>' +
          '<div class="field">' +
            '<label for="g-gym-wk">Gym per week</label>' +
            '<input id="g-gym-wk" type="number" inputmode="numeric" min="0" max="14" value="' + esc(g.gymPerWeek) + '">' +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block mt-12" id="save-run-goals">Save running targets</button>' +
      '</div>';

    // Races
    var raceCards = g.races.map(function (r) {
      var loggedBest = r.distanceKm ? L.bestLogged(state.runs, r.distanceKm) : null;
      var best = L.fasterPb(r.pb, loggedBest);
      var pbNote = best
        ? 'Best: ' + L.fmtDuration(best.durationSec) + (best.source === 'logged' ? ' (logged ' + best.date + ')' : ' (manual PB)')
        : 'No PB set';

      return (
        '<div class="race-editor" data-race-id="' + esc(r.id) + '">' +
          '<div class="row between mb-0">' +
            '<strong class="small">' + esc(r.name) + '</strong>' +
            '<button type="button" class="btn btn-sm btn-danger race-del" data-race-id="' + esc(r.id) + '">Delete</button>' +
          '</div>' +
          '<div class="tiny muted mt-8">' + esc(pbNote) + '</div>' +
          '<div class="form-grid mt-8">' +
            '<div class="field full">' +
              '<label>Name</label>' +
              '<input type="text" data-rf="name" value="' + esc(r.name) + '">' +
            '</div>' +
            '<div class="field">' +
              '<label>Date</label>' +
              '<input type="date" data-rf="date" value="' + esc(r.date || '') + '">' +
            '</div>' +
            '<div class="field">' +
              '<label>Manual PB</label>' +
              '<input type="text" data-rf="pb" placeholder="mm:ss" value="' + esc(r.pb || '') + '">' +
            '</div>' +
            '<div class="field">' +
              '<label>Target</label>' +
              '<input type="text" data-rf="target" value="' + esc(r.target || '') + '">' +
            '</div>' +
            '<div class="field">' +
              '<label>Stretch</label>' +
              '<input type="text" data-rf="stretch" value="' + esc(r.stretch || '') + '">' +
            '</div>' +
            '<div class="field full">' +
              '<label>Result</label>' +
              '<input type="text" data-rf="result" placeholder="Fill in after race" value="' + esc(r.result || '') + '">' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    html +=
      '<div class="card">' +
        '<div class="card-header">' +
          '<h2 class="card-title">Races & time goals</h2>' +
          '<button type="button" class="btn btn-sm btn-outline" id="add-race-btn">+ Add race</button>' +
        '</div>' +
        raceCards +
        '<button type="button" class="btn btn-primary btn-block" id="save-races">Save races</button>' +
      '</div>';

    // Weight goal
    var wg = g.weight;
    html +=
      '<div class="card">' +
        '<h2 class="card-title">Weight plan</h2>' +
        '<div class="form-grid mt-12">' +
          '<div class="field">' +
            '<label for="wg-target">Target weight (kg)</label>' +
            '<input id="wg-target" type="text" inputmode="decimal" value="' + esc(wg.targetKg != null ? wg.targetKg : '') + '">' +
          '</div>' +
          '<div class="field">' +
            '<label for="wg-rate">Rate (kg/week, 0.1–0.5)</label>' +
            '<input id="wg-rate" type="text" inputmode="decimal" value="' + esc(wg.ratePerWeek) + '">' +
          '</div>' +
          '<div class="field">' +
            '<label for="wg-hold-from">Hold from</label>' +
            '<input id="wg-hold-from" type="date" value="' + esc(wg.holdFrom || '') + '">' +
          '</div>' +
          '<div class="field">' +
            '<label for="wg-hold-to">Hold until</label>' +
            '<input id="wg-hold-to" type="date" value="' + esc(wg.holdTo || '') + '">' +
          '</div>' +
        '</div>' +
        '<div class="tiny muted mt-8">0.25 kg/week recommended while training hard. Target pauses during the hold window.</div>' +
        '<button type="button" class="btn btn-primary btn-block mt-12" id="save-weight-goal">Save weight plan</button>' +
      '</div>';

    // Profile & HR zones
    var p = state.profile;
    var zones = L.hrZones(p.maxHr);
    var zonesHtml = zones.map(function (z) {
      return (
        '<div class="zone-row">' +
          '<span><strong>' + z.zone + '</strong> · ' + z.name + '</span>' +
          '<span>' + z.min + '–' + z.max + ' bpm</span>' +
        '</div>'
      );
    }).join('');
    var z2 = zones[1];

    html +=
      '<div class="card">' +
        '<h2 class="card-title">Profile</h2>' +
        '<div class="form-grid mt-12">' +
          '<div class="field"><label for="p-height">Height (cm)</label><input id="p-height" type="text" inputmode="decimal" value="' + esc(p.heightCm != null ? p.heightCm : '') + '"></div>' +
          '<div class="field"><label for="p-age">Age</label><input id="p-age" type="number" inputmode="numeric" value="' + esc(p.age != null ? p.age : '') + '"></div>' +
          '<div class="field"><label for="p-maxhr">Max HR (bpm)</label><input id="p-maxhr" type="number" inputmode="numeric" value="' + esc(p.maxHr != null ? p.maxHr : '') + '"></div>' +
          '<div class="field"><label for="p-resthr">Resting HR (bpm)</label><input id="p-resthr" type="number" inputmode="numeric" value="' + esc(p.restHr != null ? p.restHr : '') + '"></div>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block mt-12" id="save-profile">Save profile</button>' +
      '</div>' +
      (zones.length > 0
        ? '<div class="card">' +
            '<h2 class="card-title">Heart rate zones</h2>' +
            '<div class="tiny muted mt-8">Keep easy runs ≤ ' + z2.max + ' bpm (top of Z2).</div>' +
            '<div class="mt-8">' + zonesHtml + '</div>' +
          '</div>'
        : '');

    // Data & Privacy
    html +=
      '<div class="card">' +
        '<h2 class="card-title">Data & backup</h2>' +
        '<p class="tiny muted mt-8 mb-0">Data is stored only on this device. Nothing is sent anywhere.</p>' +
        '<div class="tiny muted mt-8">Last backup: ' + (state.lastBackup ? esc(state.lastBackup) : 'Never') + '</div>' +
        '<div class="row mt-12 wrap">' +
          '<button type="button" class="btn btn-primary grow" id="btn-backup">Backup JSON</button>' +
          '<button type="button" class="btn btn-outline grow" id="btn-restore">Restore JSON</button>' +
          '<input id="restore-file" type="file" accept=".json,application/json" hidden>' +
        '</div>' +
        '<button type="button" class="btn btn-danger btn-block mt-12" id="btn-reset">Reset all data</button>' +
      '</div>';

    return html;
  }

  function bindGoals() {
    var sumPill = document.getElementById('year-sum-pill');
    document.querySelectorAll('[data-month-km]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var total = 0;
        document.querySelectorAll('[data-month-km]').forEach(function (el) {
          var v = parseDecimal(el.value);
          if (v && v > 0) total += v;
        });
        sumPill.textContent = 'Year: ' + fmtNum(total, 0) + ' km';
      });
    });

    document.getElementById('save-run-goals').addEventListener('click', function () {
      var arr = [];
      for (var i = 0; i < 12; i++) {
        var v = parseDecimal(document.getElementById('mk-' + i).value);
        arr.push(v && v >= 0 ? v : 0);
      }
      var rpw = Number(document.getElementById('g-runs-wk').value);
      var gpw = Number(document.getElementById('g-gym-wk').value);
      state.goals.monthlyKm = arr;
      state.goals.runsPerWeek = isFinite(rpw) && rpw >= 0 ? rpw : 4;
      state.goals.gymPerWeek = isFinite(gpw) && gpw >= 0 ? gpw : 3;
      saveState();
      render();
      toast('Running targets saved');
    });

    document.getElementById('add-race-btn').addEventListener('click', function () {
      state.goals.races.push({
        id: uid('race'),
        name: 'New Race',
        date: '',
        distanceKm: null,
        target: '',
        stretch: '',
        pb: '',
        result: ''
      });
      saveState();
      render();
    });

    document.querySelectorAll('.race-del').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-race-id');
        if (!confirm('Delete this race?')) return;
        state.goals.races = state.goals.races.filter(function (r) { return r.id !== id; });
        saveState();
        render();
      });
    });

    document.getElementById('save-races').addEventListener('click', function () {
      document.querySelectorAll('.race-editor').forEach(function (card) {
        var id = card.getAttribute('data-race-id');
        var r = state.goals.races.find(function (x) { return x.id === id; });
        if (!r) return;
        card.querySelectorAll('[data-rf]').forEach(function (inp) {
          var field = inp.getAttribute('data-rf');
          r[field] = inp.value.trim();
        });
      });
      saveState();
      render();
      toast('Races saved');
    });

    document.getElementById('save-weight-goal').addEventListener('click', function () {
      var target = parseDecimal(document.getElementById('wg-target').value);
      var rate = parseDecimal(document.getElementById('wg-rate').value);
      var holdFrom = document.getElementById('wg-hold-from').value;
      var holdTo = document.getElementById('wg-hold-to').value;
      if (!target || target < 30 || target > 300) { toast('Enter a valid target weight'); return; }
      var clampedRate = Math.max(0.1, Math.min(0.5, isFinite(rate) ? rate : 0.25));
      state.goals.weight = {
        targetKg: target,
        ratePerWeek: clampedRate,
        holdFrom: holdFrom,
        holdTo: holdTo
      };
      saveState();
      render();
      toast('Weight plan saved');
    });

    document.getElementById('save-profile').addEventListener('click', function () {
      var h = parseDecimal(document.getElementById('p-height').value);
      var age = Number(document.getElementById('p-age').value);
      var maxHr = Number(document.getElementById('p-maxhr').value);
      var restRaw = document.getElementById('p-resthr').value.trim();
      var restHr = restRaw ? Number(restRaw) : null;
      if (!h || h < 100 || h > 250) { toast('Enter a valid height'); return; }
      if (!isFinite(age) || age < 12 || age > 110) { toast('Enter a valid age'); return; }
      if (!isFinite(maxHr) || maxHr < 100 || maxHr > 240) { toast('Enter a valid max HR'); return; }
      state.profile = { heightCm: h, age: age, maxHr: maxHr, restHr: restHr };
      saveState();
      render();
      toast('Profile saved');
    });

    document.getElementById('btn-backup').addEventListener('click', doBackup);

    var restoreInput = document.getElementById('restore-file');
    document.getElementById('btn-restore').addEventListener('click', function () {
      restoreInput.value = '';
      restoreInput.click();
    });
    restoreInput.addEventListener('change', function () {
      var file = restoreInput.files && restoreInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          if (!L.validateBackup(parsed)) {
            toast('Invalid backup file format');
            return;
          }
          if (!confirm('Overwrite all current data with this backup?')) return;
          state = parsed;
          saveState();
          render();
          toast('Backup restored');
        } catch (err) {
          toast('Could not read backup file');
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('btn-reset').addEventListener('click', function () {
      if (!confirm('Reset ALL data on this device? This cannot be undone.')) return;
      if (!confirm('Are you sure? Make sure you have a backup first.')) return;
      localStorage.removeItem(STORAGE_KEY);
      state = defaultState();
      render();
      toast('All data cleared');
    });
  }

  /* ---------------- BACKUP ---------------- */

  function doBackup() {
    var today = L.todayStr();
    var filename = 'goals-2027-backup-' + today + '.json';
    var copy = Object.assign({}, state, { lastBackup: today });
    var json = JSON.stringify(copy, null, 2);
    var blob = new Blob([json], { type: 'application/json' });

    function markDone() {
      state.lastBackup = today;
      saveState();
      render();
      toast('Backup ready');
    }

    try {
      if (typeof File === 'function' && navigator.canShare && navigator.share) {
        var file = new File([blob], filename, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: '2027 Goals Backup' })
            .then(markDone)
            .catch(function (err) {
              if (err && err.name === 'AbortError') return;
              downloadBlob(blob, filename);
              markDone();
            });
          return;
        }
      }
    } catch (e) {
      // Fallback to download below
    }

    downloadBlob(blob, filename);
    markDone();
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ---------------- INIT ---------------- */

  function bindNav() {
    document.querySelectorAll('.nav-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tab = btn.getAttribute('data-tab');
        if (!tab) return;
        ui.tab = tab;
        ui.editingRunId = null;
        if (tab !== 'habits') ui.habitEditMode = false;
        window.location.hash = tab;
        render();
        window.scrollTo(0, 0);
      });
    });

    window.addEventListener('hashchange', function () {
      var h = window.location.hash.replace('#', '');
      if (['home', 'habits', 'runs', 'weight', 'goals'].indexOf(h) !== -1 && h !== ui.tab) {
        ui.tab = h;
        render();
      }
    });
  }

  function init() {
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(function () {});
    }
    state = loadState();
    var initialHash = window.location.hash.replace('#', '');
    if (['home', 'habits', 'runs', 'weight', 'goals'].indexOf(initialHash) !== -1) {
      ui.tab = initialHash;
    }
    bindNav();
    render();

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  }

  init();
})();
