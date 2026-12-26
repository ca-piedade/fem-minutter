(function () {
  "use strict";

  const DATA = window.FEM_MINUTTER_DATA || {
    meta: { appName: "Fem minutter", version: "1.0.0", builtAt: "", hasUnits: false, hasPlacement: false },
    units: [],
    placement: [],
    decks: {}
  };

  const STORAGE_KEY = "fem_minutter_v1";
  const SCORES_API_URL = "https://kfspvkpfispmlylemxpp.supabase.co";
  const SCORES_API_KEY = "sb_publishable_R0OuZqXIIsHbVvWrOGG25w_MRkPjdmo";
  const XP_PER_CORRECT = 10;
  const XP_CHECK_PASS_BONUS = 20;
  const MAX_DAILY_XP = 5000;
  const SESSION_SECONDS = 300; // 5 minutes
  const MAX_EVENTS = 5000;

  // ---------- Utilities ----------
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function todayKey(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function lisbonTodayKey(dateObj) {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(dateObj || new Date());
    } catch (e) {
      return todayKey(dateObj);
    }
  }

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function shuffleNotSame(arr) {
    if (arr.length <= 1) return arr.slice();
    let out = shuffle(arr);
    for (let tries = 0; tries < 6; tries++) {
      if (out.some((v, idx) => v !== arr[idx])) return out;
      out = shuffle(arr);
    }
    return out;
  }

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[.,!?;:"'()“”‘’]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  // ---------- Persistence ----------
  // The one-time "save a copy" notice: keep the stored flag; for older data without the flag,
  // treat anyone who already has progress as having seen it.
  function noticeFlag(parsed) {
    if (typeof parsed.seenSaveNotice === "boolean") return parsed.seenSaveNotice;
    return !!parsed.srs && typeof parsed.srs === "object" && Object.keys(parsed.srs).length > 0;
  }

  function isDateKey(v) {
    return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  }

  function defaultState() {
    return {
      version: 1,
      userId: "local",
      settings: {
        speechRate: 1.0,
        autoPlay: true,
        voiceBannerDismissed: false,
        direction: "en-no"
      },
      unlockedUnits: [1],
      bestChecks: {},
      placementResult: null,
      lastExport: null,
      seenSaveNotice: false,
      srs: {},
      reviewDays: [],
      events: [],
      dailyXp: {},
      group: null,
      pendingSyncDays: []
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        ...base,
        ...parsed,
        settings: { ...base.settings, ...(parsed.settings || {}) },
        unlockedUnits: Array.isArray(parsed.unlockedUnits) && parsed.unlockedUnits.length ? parsed.unlockedUnits : [1],
        bestChecks: parsed.bestChecks || {},
        lastExport: isDateKey(parsed.lastExport) ? parsed.lastExport : null,
        seenSaveNotice: noticeFlag(parsed),
        srs: parsed.srs || {},
        reviewDays: Array.isArray(parsed.reviewDays) ? parsed.reviewDays : [],
        events: Array.isArray(parsed.events) ? parsed.events : [],
        dailyXp: parsed.dailyXp && typeof parsed.dailyXp === "object" ? parsed.dailyXp : {},
        group: parsed.group && typeof parsed.group === "object" && parsed.group.playerId && parsed.group.secret && parsed.group.inviteCode ? parsed.group : null,
        pendingSyncDays: Array.isArray(parsed.pendingSyncDays) ? parsed.pendingSyncDays.filter(isDateKey) : []
      };
    } catch (e) {
      return defaultState();
    }
  }

  let state = loadState();
  if (unlockUnitsAfterPassedChecks()) saveState();
  if (["en-no", "no-en", "mixed"].indexOf(state.settings.direction) === -1) {
    state.settings.direction = "en-no";
  }

  function saveState() {
    try {
      if (state.events.length > MAX_EVENTS) {
        state.events = state.events.slice(state.events.length - MAX_EVENTS);
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore storage quota / privacy mode errors gracefully
    }
  }

  function markReviewDay() {
    const key = todayKey();
    if (!state.reviewDays.includes(key)) {
      state.reviewDays.push(key);
      state.reviewDays.sort();
    }
  }

  function computeStreak() {
    if (!state.reviewDays.length) return 0;
    const daySet = new Set(state.reviewDays);
    const now = new Date();
    let cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!daySet.has(todayKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
      if (!daySet.has(todayKey(cursor))) return 0;
    }
    let streak = 0;
    while (daySet.has(todayKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  // ---------- Spaced Repetition (SM-2-lite) ----------
  function updateSrs(itemId, grade, source, ms) {
    const now = Date.now();
    const prev = state.srs[itemId] || {
      reps: 0,
      intervalDays: 0,
      ease: 2.3,
      dueTs: 0,
      lapses: 0,
      lastTs: 0,
      lastCorrect: false
    };

    let reps = prev.reps;
    let intervalDays = prev.intervalDays;
    let ease = prev.ease;
    let lapses = prev.lapses;
    const correct = grade !== "again";

    if (grade === "again") {
      reps = 0;
      intervalDays = 0.007;
      ease = Math.max(1.3, ease - 0.2);
      lapses += 1;
    } else if (grade === "good") {
      reps += 1;
      if (reps === 1) intervalDays = 1;
      else if (reps === 2) intervalDays = 4;
      else intervalDays = Math.max(1, Math.round(intervalDays * ease));
    } else if (grade === "easy") {
      reps += 1;
      ease = Math.min(2.8, ease + 0.15);
      if (reps === 1) intervalDays = 3;
      else intervalDays = Math.max(2, Math.round(intervalDays * ease * 1.3));
    }

    state.srs[itemId] = {
      reps: reps,
      intervalDays: intervalDays,
      ease: Number(ease.toFixed(2)),
      dueTs: now + Math.round(intervalDays * 86400000),
      lapses: lapses,
      lastTs: now,
      lastCorrect: correct
    };

    markReviewDay();
    state.events.push({
      userId: state.userId || "local",
      itemId: itemId,
      source: source || "unknown",
      ts: now,
      correct: correct,
      ms: Math.max(0, Math.round(ms || 0))
    });
    saveState();
  }

  function selectSessionQueue(items, maxCount) {
    const now = Date.now();
    const due = [];
    const unseen = [];
    const upcoming = [];

    for (const item of items) {
      const rec = state.srs[item.id];
      if (!rec) {
        unseen.push(item);
      } else if (rec.dueTs <= now) {
        due.push({ item: item, dueTs: rec.dueTs });
      } else {
        upcoming.push({ item: item, dueTs: rec.dueTs });
      }
    }

    due.sort((a, b) => a.dueTs - b.dueTs);
    upcoming.sort((a, b) => a.dueTs - b.dueTs);

    const combined = [
      ...due.map((x) => x.item),
      ...unseen,
      ...upcoming.map((x) => x.item)
    ];
    return combined.slice(0, maxCount || 15);
  }

  function unlockUnit(unitNum) {
    if (!state.unlockedUnits.includes(unitNum)) {
      state.unlockedUnits.push(unitNum);
      state.unlockedUnits.sort((a, b) => a - b);
    }
  }

  // A unit whose check was passed unlocks the next unit. Doing this on load (and
  // after loading a copy) also opens a unit that was added to the app after the
  // learner had already passed the check before it.
  function unlockUnitsAfterPassedChecks() {
    const units = DATA.units || [];
    let changed = false;
    for (const u of units) {
      const best = state.bestChecks ? state.bestChecks[u.unit] : null;
      if (best && best.passed) {
        const next = units.find((x) => x.unit === u.unit + 1);
        if (next && !state.unlockedUnits.includes(next.unit)) {
          unlockUnit(next.unit);
          changed = true;
        }
      }
    }
    return changed;
  }

  function isUnitUnlocked(unitNum) {
    return unitNum === 1 || state.unlockedUnits.includes(unitNum);
  }

  // ---------- Audio (Web Speech API) ----------
  let norwegianVoice = null;

  function findNorwegianVoice() {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const lower = (s) => String(s || "").toLowerCase();

    return (
      voices.find((v) => lower(v.lang).startsWith("nb")) ||
      voices.find((v) => lower(v.lang).startsWith("no")) ||
      voices.find((v) => lower(v.lang).startsWith("nn")) ||
      voices.find((v) => /norwegian|norsk|bokm/i.test(v.name || "")) ||
      null
    );
  }

  function checkVoices() {
    norwegianVoice = findNorwegianVoice();
    const banner = document.getElementById("voice-banner");
    if (!banner) return;
    if (!norwegianVoice && !state.settings.voiceBannerDismissed) {
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }
  }

  if ("speechSynthesis" in window) {
    window.speechSynthesis.onvoiceschanged = checkVoices;
    setTimeout(checkVoices, 350);
  } else {
    setTimeout(checkVoices, 100);
  }

  function speak(text, rateOverride) {
    if (!text) return;
    if (!("speechSynthesis" in window)) {
      showToast("Speech synthesis is not supported in this browser.");
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = norwegianVoice ? norwegianVoice.lang : "nb-NO";
      if (norwegianVoice) utter.voice = norwegianVoice;
      utter.rate = rateOverride || state.settings.speechRate || 1.0;
      window.speechSynthesis.speak(utter);
    } catch (e) {
      showToast("Could not play audio on this browser.");
    }
  }

  // ---------- Stats Helpers ----------
  function getItemStats(items) {
    let learned = 0;
    let reviewed = 0;
    for (const it of items) {
      const rec = state.srs[it.id];
      if (rec) {
        reviewed++;
        if (rec.reps >= 1) learned++;
      }
    }
    return { total: items.length, learned: learned, reviewed: reviewed };
  }

  function getSourceAccuracy(sourceKey) {
    const evs = state.events.filter((e) => e.source === sourceKey);
    if (!evs.length) return null;
    const ok = evs.filter((e) => e.correct).length;
    return { correct: ok, total: evs.length, pct: Math.round((ok / evs.length) * 100) };
  }

  function getOverallStats() {
    const learnedCount = Object.values(state.srs).filter((r) => r.reps >= 1).length;
    const totalReviews = state.events.length;
    const correctReviews = state.events.filter((e) => e.correct).length;
    const accuracy = totalReviews ? Math.round((correctReviews / totalReviews) * 100) : null;
    return {
      streak: computeStreak(),
      learnedCount: learnedCount,
      totalReviews: totalReviews,
      accuracy: accuracy
    };
  }

  function getDeckList() {
    const order = ["false_friends", "pitch_accent", "v2_word_order", "numbers", "directions", "calendar"];
    const out = [];
    for (const key of order) {
      if (DATA.decks && DATA.decks[key]) out.push(DATA.decks[key]);
    }
    for (const key of Object.keys(DATA.decks || {})) {
      if (!order.includes(key)) out.push(DATA.decks[key]);
    }
    return out;
  }

  // ---------- App Navigation & Session State ----------
  let currentView = "home";
  let session = null;
  let timerInterval = null;

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function setView(view) {
    closeVocabModal();
    stopTimer();
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    currentView = view;
    session = null;
    updateNavHighlight();
    render();
    window.scrollTo(0, 0);
    updateUpdateBanner();
  }

  function updateNavHighlight() {
    const pathBtn = document.getElementById("nav-path-btn");
    if (pathBtn) {
      pathBtn.classList.toggle("hidden", !DATA.units || DATA.units.length === 0);
    }
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      const v = btn.getAttribute("data-view");
      btn.classList.toggle("active", v === currentView);
    });
  }

  // ---------- View Renderers ----------
  function render() {
    const main = document.getElementById("main-content");
    if (!main) return;
    if (currentView === "home") renderHome(main);
    else if (currentView === "path") renderPath(main);
    else if (currentView === "side") renderSidePractice(main);
    else if (currentView === "stats") renderStats(main);
    else if (currentView === "about") renderAbout(main);
    else if (currentView === "session") renderSession(main);
    else if (currentView === "placement") renderPlacement(main);
  }


  // ---------- Private Groups & Weekly Scores (optional, Supabase RPC) ----------
  let leaderboardState = { loading: false, data: null, error: null };
  let friendsNotice = null; // { kind: "ok"|"err"|"info", text: string, code?: string }
  let syncInFlight = false;

  function getUnitsCompletedCount() {
    let n = 0;
    for (const k of Object.keys(state.bestChecks || {})) {
      if (state.bestChecks[k] && state.bestChecks[k].passed) n++;
    }
    return n;
  }

  async function supabaseRpc(fnName, payload) {
    if (typeof fetch !== "function") {
      throw new Error("Network requests are not available in this browser.");
    }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;
    try {
      const res = await fetch(SCORES_API_URL + "/rest/v1/rpc/" + fnName, {
        method: "POST",
        headers: {
          "apikey": SCORES_API_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload || {}),
        signal: ctrl ? ctrl.signal : undefined
      });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
      if (!res.ok) {
        const msg = (data && (data.message || data.hint || data.error)) || ("Server error (" + res.status + ")");
        throw new Error(msg);
      }
      return data;
    } catch (err) {
      if (err && err.name === "AbortError") {
        throw new Error("Request timed out — you may be offline.");
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function queueDaySync(dayKey) {
    if (!state.group || !isDateKey(dayKey)) return;
    if (!Array.isArray(state.pendingSyncDays)) state.pendingSyncDays = [];
    if (state.pendingSyncDays.indexOf(dayKey) === -1) {
      state.pendingSyncDays.push(dayKey);
      saveState();
    }
  }

  async function flushScoreQueue() {
    if (syncInFlight || !state.group || !Array.isArray(state.pendingSyncDays) || !state.pendingSyncDays.length) {
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    syncInFlight = true;
    try {
      const pending = state.pendingSyncDays.slice();
      const remaining = [];
      const unitsCompleted = getUnitsCompletedCount();
      const streak = computeStreak();
      for (const day of pending) {
        const rec = (state.dailyXp && state.dailyXp[day]) || { xp: 0, sessions: 0 };
        try {
          await supabaseRpc("submit_score", {
            p_player_id: state.group.playerId,
            p_secret: state.group.secret,
            p_day: day,
            p_xp: Math.min(MAX_DAILY_XP, Math.max(0, Number(rec.xp) || 0)),
            p_sessions: Math.max(0, Number(rec.sessions) || 0),
            p_units_completed: unitsCompleted,
            p_streak: streak
          });
        } catch (e) {
          remaining.push(day);
        }
      }
      state.pendingSyncDays = remaining;
      saveState();
    } finally {
      syncInFlight = false;
    }
  }

  async function refreshLeaderboard() {
    if (!state.group) return;
    leaderboardState.loading = true;
    leaderboardState.error = null;
    updateFriendsDom();
    try {
      await flushScoreQueue();
      const data = await supabaseRpc("get_leaderboard", {
        p_invite_code: state.group.inviteCode,
        p_player_id: state.group.playerId,
        p_secret: state.group.secret
      });
      leaderboardState.loading = false;
      leaderboardState.data = data;
      leaderboardState.error = null;
    } catch (err) {
      leaderboardState.loading = false;
      leaderboardState.error = (err && err.message) ? err.message : "Could not load leaderboard (you may be offline).";
    }
    updateFriendsDom();
  }

  function friendsHomeCardHtml() {
    if (state.group) {
      return (
        '<div class="card friends-home" id="home-friends-card">' +
          '<div>' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<h3 style="margin:0;">Group: ' + escapeHtml(state.group.groupName) + '</h3>' +
              '<span class="code-pill">' + escapeHtml(state.group.inviteCode) + '</span>' +
            '</div>' +
            '<p>Playing as <strong>' + escapeHtml(state.group.displayName) + '</strong> · Weekly points sync automatically when online.</p>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btn-home-friends">View leaderboard</button>' +
        '</div>'
      );
    }
    return (
      '<div class="card friends-home" id="home-friends-card">' +
        '<div>' +
          '<h3 style="margin:0;">Play with friends</h3>' +
          '<p>Join or create a private group to compare weekly scores with friends. This is optional: the app works fine without a group, even offline.</p>' +
        '</div>' +
        '<button type="button" class="btn btn-secondary btn-sm" id="btn-home-friends">Join or create group</button>' +
      '</div>'
    );
  }

  function buildFriendsSectionInnerHtml() {
    const privacyLine = '<p class="friends-privacy">Only your display name and weekly points are shared with your group.</p>';
    const noticeHtml = friendsNotice
      ? '<div class="friends-msg ' + escapeHtml(friendsNotice.kind) + '" id="friends-msg">' +
          escapeHtml(friendsNotice.text) +
          (friendsNotice.code
            ? ' <span class="code-pill">' + escapeHtml(friendsNotice.code) + '</span> ' +
              '<button type="button" class="btn btn-secondary btn-sm" id="btn-copy-created-code" style="margin-left:6px;">Copy code</button>'
            : '') +
        '</div>'
      : '';

    if (!state.group) {
      return (
        '<h2>Play with friends</h2>' +
        privacyLine +
        '<div class="friends-grid">' +
          '<form class="friends-panel" id="form-join-group" autocomplete="off">' +
            '<h3>Join a group</h3>' +
            '<label class="field-label" for="input-join-code">Invite code</label>' +
            '<input type="text" class="text-input" id="input-join-code" placeholder="e.g. AB3K9M" maxlength="12" required>' +
            '<label class="field-label" for="input-join-name">Your display name</label>' +
            '<input type="text" class="text-input" id="input-join-name" placeholder="e.g. Xana" maxlength="30" required>' +
            '<div class="btn-row" style="margin-top:12px;">' +
              '<button type="submit" class="btn btn-primary btn-sm" id="btn-join-group">Join group</button>' +
            '</div>' +
          '</form>' +
          '<form class="friends-panel" id="form-create-group" autocomplete="off">' +
            '<h3>Create a group</h3>' +
            '<label class="field-label" for="input-create-group-name">Group name</label>' +
            '<input type="text" class="text-input" id="input-create-group-name" placeholder="e.g. Norwegian study group" maxlength="40" required>' +
            '<label class="field-label" for="input-create-display-name">Your display name (optional — joins right away)</label>' +
            '<input type="text" class="text-input" id="input-create-display-name" placeholder="e.g. Xana" maxlength="30">' +
            '<div class="btn-row" style="margin-top:12px;">' +
              '<button type="submit" class="btn btn-secondary btn-sm" id="btn-create-group">Create group</button>' +
            '</div>' +
          '</form>' +
        '</div>' +
        noticeHtml
      );
    }

    const lb = leaderboardState.data;
    const players = (lb && Array.isArray(lb.players)) ? lb.players : [];
    const weekLabel = lb && lb.week_start && lb.week_end
      ? 'This week (' + escapeHtml(lb.week_start) + ' to ' + escapeHtml(lb.week_end) + ', Lisbon time)'
      : 'This week (Lisbon time)';

    let tableHtml = '';
    if (leaderboardState.loading && !players.length) {
      tableHtml = '<p style="color:var(--ink-muted);margin:10px 0;">Loading weekly leaderboard…</p>';
    } else if (leaderboardState.error && !players.length) {
      tableHtml = '<div class="friends-msg err">' + escapeHtml(leaderboardState.error) + '</div>';
    } else if (!players.length) {
      tableHtml = '<p style="color:var(--ink-muted);margin:10px 0;">No scores yet this week. Finish a session to put points on the board!</p>';
    } else {
      tableHtml =
        '<div style="overflow-x:auto;">' +
          '<table class="data-table" id="leaderboard-table">' +
            '<thead><tr><th>#</th><th>Player</th><th>Weekly XP</th><th>Streak</th><th>Units</th></tr></thead>' +
            '<tbody>' +
              players.map((p, idx) =>
                '<tr class="' + (p.is_me ? 'is-me' : '') + '">' +
                  '<td>' + (idx + 1) + '</td>' +
                  '<td>' + escapeHtml(p.display_name) + (p.is_me ? ' (you)' : '') + '</td>' +
                  '<td>' + Number(p.weekly_xp || 0) + ' XP</td>' +
                  '<td>' + Number(p.streak || 0) + 'd</td>' +
                  '<td>' + Number(p.units_completed || 0) + '/' + ((DATA.units && DATA.units.length) || 0) + '</td>' +
                '</tr>'
              ).join('') +
            '</tbody>' +
          '</table>' +
        '</div>';
    }

    const pendingNote = (state.pendingSyncDays && state.pendingSyncDays.length)
      ? '<div class="friends-msg info">Offline scores queued (' + state.pendingSyncDays.length + ' day' + (state.pendingSyncDays.length === 1 ? '' : 's') + ') — will sync automatically when online.</div>'
      : '';

    return (
      '<div class="friends-header">' +
        '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
          '<h2 style="margin:0;">' + escapeHtml(state.group.groupName) + '</h2>' +
          '<span class="code-pill" id="group-invite-code">' + escapeHtml(state.group.inviteCode) + '</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btn-copy-code">Copy code</button>' +
        '</div>' +
        '<button type="button" class="btn btn-secondary btn-sm" id="btn-refresh-lb"' + (leaderboardState.loading ? ' disabled' : '') + '>' +
          (leaderboardState.loading ? 'Refreshing…' : 'Refresh') +
        '</button>' +
      '</div>' +
      privacyLine +
      '<p style="font-size:0.86rem;margin:0 0 10px;"><strong>' + weekLabel + '</strong> · ' + XP_PER_CORRECT + ' XP per correct answer, +' + XP_CHECK_PASS_BONUS + ' XP per unit check passed.</p>' +
      tableHtml +
      pendingNote +
      (leaderboardState.error && players.length ? '<div class="friends-msg err">' + escapeHtml(leaderboardState.error) + '</div>' : '') +
      noticeHtml +
      '<div class="friends-meta">' +
        '<span>Playing as <strong>' + escapeHtml(state.group.displayName) + '</strong> · Included in Save copy / Load copy.</span>' +
        '<button type="button" class="btn btn-danger btn-sm" id="btn-leave-group">Leave group</button>' +
      '</div>'
    );
  }

  function updateFriendsDom() {
    const sec = document.getElementById("friends-section");
    if (!sec) return;
    sec.innerHTML = buildFriendsSectionInnerHtml();
    bindFriendsEvents(sec);
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast("Invite code copied!")).catch(() => showToast("Code: " + text));
    } else {
      showToast("Code: " + text);
    }
  }

  function bindFriendsEvents(sec) {
    const btnCopyCreated = sec.querySelector("#btn-copy-created-code");
    if (btnCopyCreated && friendsNotice && friendsNotice.code) {
      btnCopyCreated.addEventListener("click", () => copyTextToClipboard(friendsNotice.code));
    }
    const btnCopy = sec.querySelector("#btn-copy-code");
    if (btnCopy && state.group) {
      btnCopy.addEventListener("click", () => copyTextToClipboard(state.group.inviteCode));
    }
    const btnRefresh = sec.querySelector("#btn-refresh-lb");
    if (btnRefresh) {
      btnRefresh.addEventListener("click", () => {
        friendsNotice = null;
        refreshLeaderboard();
      });
    }
    const btnLeave = sec.querySelector("#btn-leave-group");
    if (btnLeave && state.group) {
      btnLeave.addEventListener("click", async () => {
        if (!confirm("Leave this group? Your local progress stays in this browser, and you will be removed from the group leaderboard.")) {
          return;
        }
        const prevGroup = state.group;
        state.group = null;
        state.pendingSyncDays = [];
        leaderboardState = { loading: false, data: null, error: null };
        friendsNotice = { kind: "info", text: "You left " + prevGroup.groupName + "." };
        saveState();
        updateFriendsDom();
        try {
          await supabaseRpc("leave_group", {
            p_player_id: prevGroup.playerId,
            p_secret: prevGroup.secret
          });
        } catch (e) {
          // Best-effort server cleanup; local state is already cleared.
        }
      });
    }

    const formJoin = sec.querySelector("#form-join-group");
    if (formJoin) {
      formJoin.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const codeEl = sec.querySelector("#input-join-code");
        const nameEl = sec.querySelector("#input-join-name");
        const btn = sec.querySelector("#btn-join-group");
        const code = (codeEl.value || "").trim().toUpperCase();
        const name = (nameEl.value || "").trim();
        if (!code || !name) return;
        btn.disabled = true;
        btn.textContent = "Joining…";
        friendsNotice = null;
        try {
          const rows = await supabaseRpc("join_group", {
            p_invite_code: code,
            p_display_name: name
          });
          const row = Array.isArray(rows) ? rows[0] : rows;
          if (!row || !row.player_id || !row.player_secret) {
            throw new Error("Unexpected response from server.");
          }
          state.group = {
            groupId: row.group_id,
            groupName: row.group_name,
            inviteCode: row.invite_code,
            playerId: row.player_id,
            displayName: row.display_name,
            secret: row.player_secret
          };
          const today = lisbonTodayKey();
          if (state.dailyXp && state.dailyXp[today]) {
            queueDaySync(today);
          }
          saveState();
          friendsNotice = { kind: "ok", text: "Joined " + row.group_name + "!" };
          showToast("Joined group!");
          refreshLeaderboard();
        } catch (err) {
          friendsNotice = { kind: "err", text: (err && err.message) ? err.message : "Could not join group." };
          updateFriendsDom();
          const newCodeEl = sec.querySelector("#input-join-code");
          const newNameEl = sec.querySelector("#input-join-name");
          if (newCodeEl) newCodeEl.value = code;
          if (newNameEl) newNameEl.value = name;
        }
      });
    }

    const formCreate = sec.querySelector("#form-create-group");
    if (formCreate) {
      formCreate.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const gNameEl = sec.querySelector("#input-create-group-name");
        const dNameEl = sec.querySelector("#input-create-display-name");
        const btn = sec.querySelector("#btn-create-group");
        const gName = (gNameEl.value || "").trim();
        const dName = (dNameEl.value || "").trim();
        if (!gName) return;
        btn.disabled = true;
        btn.textContent = "Creating…";
        friendsNotice = null;
        try {
          const rows = await supabaseRpc("create_group", { p_name: gName });
          const grp = Array.isArray(rows) ? rows[0] : rows;
          if (!grp || !grp.invite_code) {
            throw new Error("Unexpected response from server.");
          }
          if (dName) {
            const jRows = await supabaseRpc("join_group", {
              p_invite_code: grp.invite_code,
              p_display_name: dName
            });
            const row = Array.isArray(jRows) ? jRows[0] : jRows;
            state.group = {
              groupId: row.group_id,
              groupName: row.group_name,
              inviteCode: row.invite_code,
              playerId: row.player_id,
              displayName: row.display_name,
              secret: row.player_secret
            };
            const today = lisbonTodayKey();
            if (state.dailyXp && state.dailyXp[today]) {
              queueDaySync(today);
            }
            saveState();
            friendsNotice = { kind: "ok", text: "Group created! Share this invite code with friends:", code: grp.invite_code };
            showToast("Group created!");
            refreshLeaderboard();
          } else {
            friendsNotice = { kind: "ok", text: "Group \"" + grp.name + "\" created! Share this invite code:", code: grp.invite_code };
            updateFriendsDom();
            const joinCodeEl = sec.querySelector("#input-join-code");
            if (joinCodeEl) joinCodeEl.value = grp.invite_code;
          }
        } catch (err) {
          friendsNotice = { kind: "err", text: (err && err.message) ? err.message : "Could not create group." };
          updateFriendsDom();
        }
      });
    }
  }

  window.addEventListener("online", () => {
    flushScoreQueue();
  });

  function renderHome(root) {
    const stats = getOverallStats();
    const hasUnits = DATA.units && DATA.units.length > 0;
    const hasPlacement = DATA.placement && DATA.placement.length > 0;
    const decks = getDeckList();

    const validUnlocked = state.unlockedUnits.filter((n) => (DATA.units || []).some((u) => u.unit === n));
    const highestUnitNum = hasUnits ? Math.max(1, ...validUnlocked) : 1;
    const continueUnit = hasUnits ? DATA.units.find((u) => u.unit === highestUnitNum) || DATA.units[0] : null;

    let html =
      '<section class="card hero-card">' +
        '<h1>Hei! Ready for five minutes of Norwegian?</h1>' +
        '<p>Short, audio-first Bokmål sessions built around the things English speakers actually trip over: pitch accent, æ/ø/å, noun gender, V2 word order, and false friends.</p>' +
        '<div class="hero-stats">' +
          '<div class="hero-stat"><strong>' + stats.streak + ' ' + (stats.streak === 1 ? 'day' : 'days') + '</strong>Streak</div>' +
          '<div class="hero-stat"><strong>' + stats.learnedCount + '</strong>Cards learned</div>' +
          '<div class="hero-stat"><strong>' + (stats.accuracy === null ? '—' : stats.accuracy + '%') + '</strong>Accuracy</div>' +
        '</div>' +
      '</section>';

    if (hasUnits) {
      html +=
        '<div class="section-header">' +
          '<h2>Choose how to start</h2>' +
          (continueUnit && stats.totalReviews > 0
            ? '<button type="button" class="btn btn-accent btn-sm" id="btn-continue-unit">Continue Unit ' + continueUnit.unit + ': ' + escapeHtml(continueUnit.title_en) + ' →</button>'
            : '') +
        '</div>' +
        '<div class="grid-2">' +
          '<div class="card card-interactive">' +
            '<span class="badge badge-navy">Guided path · A1–A2</span>' +
            '<h3 style="margin-top:10px;">I\'m a complete beginner</h3>' +
            '<p>Start from zero with Unit 1 (' + escapeHtml(DATA.units[0].title_en) + ') and unlock each unit with a quick 8-question check.</p>' +
            '<div class="btn-row">' +
              '<button type="button" class="btn btn-primary" id="btn-start-beginner">Start Unit 1</button>' +
              '<button type="button" class="btn btn-secondary" id="btn-open-path">View all ' + DATA.units.length + ' units</button>' +
            '</div>' +
          '</div>' +
          '<div class="card card-interactive">' +
            '<span class="badge badge-amber">10–15 questions · Offline</span>' +
            '<h3 style="margin-top:10px;">Placement test</h3>' +
            '<p>Already know a little Norwegian? Take a quick check on sounds, basic words, gender and word order to jump to the right unit.</p>' +
            '<div class="btn-row">' +
              '<button type="button" class="btn btn-accent" id="btn-start-placement" ' + (hasPlacement ? '' : 'disabled') + '>' +
                (hasPlacement ? 'Take placement test (' + DATA.placement.length + ' Qs)' : 'Placement test coming soon') +
              '</button>' +
            '</div>' +
            (state.placementResult
              ? '<p style="margin-top:10px;margin-bottom:0;font-size:0.85rem;">Last result: suggested <strong>Unit ' + state.placementResult.suggestedUnit + '</strong> (' + state.placementResult.score + '/' + state.placementResult.total + ').</p>'
              : '') +
          '</div>' +
        '</div>' +
        (!hasAnyProgress()
          ? '<p class="load-hint">Already started on another computer or browser? <button type="button" class="link-btn" id="btn-load-home">Load your saved copy</button>.' +
            '<input type="file" id="input-import-home" accept=".json,application/json" style="display:none;"></p>'
          : '');
    } else {
      html +=
        '<div class="card" style="margin-bottom:16px;">' +
          '<span class="badge badge-amber">Starter decks ready</span>' +
          '<h3 style="margin-top:8px;">Guided units not bundled yet</h3>' +
          '<p style="margin-bottom:0;">This build includes the three starter side-practice decks below. Once the A1–A2 unit CSVs are added to <code>content/units/</code> and <code>tools/build_app.py</code> is re-run, the guided path and placement test will appear here automatically.</p>' +
        '</div>';
    }

    html +=
      '<div class="section-header">' +
        '<h2>Side practice (always unlocked)</h2>' +
        '<span style="font-size:0.88rem;color:var(--ink-muted);">5-minute spaced-repetition sessions</span>' +
      '</div>' +
      '<div class="grid-3">';

    for (const deck of decks) {
      const ds = getItemStats(deck.items);
      const acc = getSourceAccuracy("deck:" + deck.id);
      const pct = ds.total ? Math.round((ds.learned / ds.total) * 100) : 0;
      html +=
        '<div class="card card-interactive">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
            '<span class="badge badge-navy">' + ds.total + ' cards</span>' +
            (acc ? '<span class="badge badge-green">' + acc.pct + '% acc</span>' : '') +
          '</div>' +
          '<h3 style="margin-top:10px;">' + escapeHtml(deck.title_en) + '</h3>' +
          '<p style="font-size:0.85rem;margin-bottom:8px;"><em>' + escapeHtml(deck.title_nb) + '</em> — ' + escapeHtml(deck.description_en) + '</p>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">' +
            '<span style="font-size:0.82rem;color:var(--ink-muted);">' + ds.learned + '/' + ds.total + ' learned</span>' +
            '<button type="button" class="btn btn-primary btn-sm" data-start-deck="' + escapeHtml(deck.id) + '">Practice</button>' +
          '</div>' +
        '</div>';
    }
    html += '</div>';
    html += friendsHomeCardHtml();
    html += saveReminderHtml();

    root.innerHTML = html;

    const btnSave = document.getElementById("btn-go-save");
    if (btnSave) btnSave.addEventListener("click", () => {
      setView("stats");
      const sec = document.getElementById("save-section");
      if (sec) sec.scrollIntoView({ block: "start" });
    });

    const btnHomeFriends = document.getElementById("btn-home-friends");
    if (btnHomeFriends) btnHomeFriends.addEventListener("click", () => {
      setView("stats");
      const sec = document.getElementById("friends-section");
      if (sec) sec.scrollIntoView({ block: "start" });
    });

    const btnLoadHome = document.getElementById("btn-load-home");
    const inLoadHome = document.getElementById("input-import-home");
    if (btnLoadHome && inLoadHome) {
      btnLoadHome.addEventListener("click", () => inLoadHome.click());
      inLoadHome.addEventListener("change", importProgress);
    }

    const btnBeg = document.getElementById("btn-start-beginner");
    if (btnBeg && hasUnits) btnBeg.addEventListener("click", () => startUnitSession(DATA.units[0].unit, "unit"));
    const btnCont = document.getElementById("btn-continue-unit");
    if (btnCont && continueUnit) btnCont.addEventListener("click", () => startUnitSession(continueUnit.unit, "unit"));
    const btnPath = document.getElementById("btn-open-path");
    if (btnPath) btnPath.addEventListener("click", () => setView("path"));
    const btnPlace = document.getElementById("btn-start-placement");
    if (btnPlace && hasPlacement) btnPlace.addEventListener("click", startPlacement);
    root.querySelectorAll("[data-start-deck]").forEach((btn) => {
      btn.addEventListener("click", () => startDeckSession(btn.getAttribute("data-start-deck")));
    });
  }

  function renderPath(root) {
    if (!DATA.units || !DATA.units.length) {
      root.innerHTML = '<div class="card"><h2>Unit Path</h2><p>No units are loaded in this build yet. Try the Side Practice decks!</p></div>';
      return;
    }

    const hasPlacement = DATA.placement && DATA.placement.length > 0;
    let html =
      '<div class="section-header" style="margin-top:0;">' +
        '<div>' +
          '<h1>Your Norwegian Path</h1>' +
          '<p style="margin-bottom:0;">Practice a unit, then pass its Quick Check (≥ 6/8) to unlock the next unit.</p>' +
        '</div>' +
        (hasPlacement ? '<button type="button" class="btn btn-secondary btn-sm" id="btn-path-placement">Take placement test</button>' : '') +
      '</div>' +
      '<div class="unit-list">';

    for (const u of DATA.units) {
      const unlocked = isUnitUnlocked(u.unit);
      const practiceItems = u.items.filter((i) => !i.is_check);
      const checkItems = getUnitCheckItems(u);
      const st = getItemStats(practiceItems.length ? practiceItems : u.items);
      const pct = st.total ? Math.round((st.learned / st.total) * 100) : 0;
      const best = state.bestChecks[u.unit];
      const passed = best && best.passed;

      html +=
        '<div class="card unit-card ' + (unlocked ? '' : 'locked') + ' ' + (passed ? 'passed' : '') + '">' +
          '<div class="unit-top">' +
            '<div class="unit-title-group">' +
              '<div class="unit-num">' + (passed ? '✓' : u.unit) + '</div>' +
              '<div>' +
                '<h3 style="margin-bottom:2px;">Unit ' + u.unit + ': ' + escapeHtml(u.title_en) +
                  (u.title_nb ? ' <span class="unit-nb">· ' + escapeHtml(u.title_nb) + '</span>' : '') +
                '</h3>' +
                '<p style="margin:0;font-size:0.9rem;">' + escapeHtml(u.goal_en || '') + '</p>' +
              '</div>' +
            '</div>' +
            '<div class="btn-row">' +
              (!unlocked
                ? '<span class="badge">Locked</span>'
                : passed
                  ? '<span class="badge badge-green">Passed (' + best.score + '/' + best.total + ')</span>'
                  : '<span class="badge badge-navy">Unlocked</span>') +
              (best && !passed ? '<span class="badge badge-amber">Best check: ' + best.score + '/' + best.total + '</span>' : '') +
            '</div>' +
          '</div>' +
          '<div class="progress-track" style="margin:4px 0;"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">' +
            '<span style="font-size:0.84rem;color:var(--ink-muted);">' + st.learned + '/' + st.total + ' items learned (' + pct + '%) · ' + checkItems.length + ' check Qs</span>' +
            '<div class="btn-row">' +
              (unlocked
                ? '<button type="button" class="btn btn-primary btn-sm" data-practice-unit="' + u.unit + '">Practice (5 min)</button>' +
                  '<button type="button" class="btn btn-secondary btn-sm" data-vocab-unit="' + u.unit + '">Vocabulary</button>' +
                  (checkItems.length ? '<button type="button" class="btn btn-secondary btn-sm" data-check-unit="' + u.unit + '">Quick check</button>' : '')
                : '<button type="button" class="btn btn-secondary btn-sm" disabled>Pass Unit ' + (u.unit - 1) + ' check to unlock</button>') +
            '</div>' +
          '</div>' +
        '</div>';
    }
    html += '</div>';
    root.innerHTML = html;

    const btnPl = document.getElementById("btn-path-placement");
    if (btnPl) btnPl.addEventListener("click", startPlacement);

    root.querySelectorAll("[data-practice-unit]").forEach((btn) => {
      btn.addEventListener("click", () => startUnitSession(Number(btn.getAttribute("data-practice-unit")), "unit"));
    });
    root.querySelectorAll("[data-check-unit]").forEach((btn) => {
      btn.addEventListener("click", () => startUnitSession(Number(btn.getAttribute("data-check-unit")), "check"));
    });
    root.querySelectorAll("[data-vocab-unit]").forEach((btn) => {
      btn.addEventListener("click", () => openVocabModal(Number(btn.getAttribute("data-vocab-unit")), btn));
    });
  }

  function renderSidePractice(root) {
    const decks = getDeckList();
    let html =
      '<h1>Side Practice</h1>' +
      '<p>Always unlocked. Target your specific Norwegian pain points in 5-minute sessions.</p>' +
      '<div class="grid-3">';
    for (const deck of decks) {
      const ds = getItemStats(deck.items);
      const acc = getSourceAccuracy("deck:" + deck.id);
      const pct = ds.total ? Math.round((ds.learned / ds.total) * 100) : 0;
      html +=
        '<div class="card card-interactive">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
            '<span class="badge badge-navy">' + ds.total + ' cards</span>' +
            (acc ? '<span class="badge badge-green">' + acc.pct + '% accuracy</span>' : '<span class="badge">New</span>') +
          '</div>' +
          '<h3 style="margin-top:10px;">' + escapeHtml(deck.title_en) + '</h3>' +
          '<p style="font-size:0.88rem;"><em>' + escapeHtml(deck.title_nb) + '</em> — ' + escapeHtml(deck.description_en) + '</p>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">' +
            '<span style="font-size:0.84rem;color:var(--ink-muted);">' + ds.learned + '/' + ds.total + ' learned</span>' +
            '<button type="button" class="btn btn-primary btn-sm" data-start-deck="' + escapeHtml(deck.id) + '">Start 5 min</button>' +
          '</div>' +
        '</div>';
    }
    html += '</div>';
    root.innerHTML = html;

    root.querySelectorAll("[data-start-deck]").forEach((btn) => {
      btn.addEventListener("click", () => startDeckSession(btn.getAttribute("data-start-deck")));
    });
  }

  function renderStats(root) {
    const stats = getOverallStats();
    const decks = getDeckList();
    let rowsHtml = "";

    for (const u of DATA.units || []) {
      const st = getItemStats(u.items);
      const acc = getSourceAccuracy("unit:" + u.unit);
      const best = state.bestChecks[u.unit];
      rowsHtml +=
        '<tr>' +
          '<td><strong>Unit ' + u.unit + ':</strong> ' + escapeHtml(u.title_en) + '</td>' +
          '<td>' + st.learned + ' / ' + st.total + '</td>' +
          '<td>' + (acc ? acc.pct + '% (' + acc.total + ')' : '—') + '</td>' +
          '<td>' + (best ? best.score + '/' + best.total + (best.passed ? ' ✓' : '') : '—') + '</td>' +
        '</tr>';
    }

    for (const d of decks) {
      const st = getItemStats(d.items);
      const acc = getSourceAccuracy("deck:" + d.id);
      rowsHtml +=
        '<tr>' +
          '<td><strong>Deck:</strong> ' + escapeHtml(d.title_en) + '</td>' +
          '<td>' + st.learned + ' / ' + st.total + '</td>' +
          '<td>' + (acc ? acc.pct + '% (' + acc.total + ')' : '—') + '</td>' +
          '<td>Side practice</td>' +
        '</tr>';
    }

    root.innerHTML =
      '<h1>Your Progress</h1>' +
      '<div class="grid-3" style="margin-bottom:20px;">' +
        '<div class="card">' +
          '<div style="font-size:0.85rem;color:var(--ink-muted);">Current streak</div>' +
          '<div style="font-size:2rem;font-weight:800;color:var(--navy);">' + stats.streak + ' ' + (stats.streak === 1 ? 'day' : 'days') + '</div>' +
        '</div>' +
        '<div class="card">' +
          '<div style="font-size:0.85rem;color:var(--ink-muted);">Cards learned</div>' +
          '<div style="font-size:2rem;font-weight:800;color:var(--green);">' + stats.learnedCount + '</div>' +
        '</div>' +
        '<div class="card">' +
          '<div style="font-size:0.85rem;color:var(--ink-muted);">Overall accuracy</div>' +
          '<div style="font-size:2rem;font-weight:800;color:var(--accent);">' + (stats.accuracy === null ? '—' : stats.accuracy + '%') + '</div>' +
          '<div style="font-size:0.8rem;color:var(--ink-muted);">' + stats.totalReviews + ' total reviews</div>' +
        '</div>' +
      '</div>' +
      '<div class="card" style="margin-bottom:20px;overflow-x:auto;">' +
        '<h2 style="margin-bottom:12px;">Breakdown by unit &amp; deck</h2>' +
        '<table class="data-table">' +
          '<thead><tr><th>Topic</th><th>Learned</th><th>Accuracy (reviews)</th><th>Best check</th></tr></thead>' +
          '<tbody>' + (rowsHtml || '<tr><td colspan="4">No activity yet.</td></tr>') + '</tbody>' +
        '</table>' +
      '</div>' +
      '<div class="card" id="friends-section" style="margin-bottom:20px;">' +
        buildFriendsSectionInnerHtml() +
      '</div>' +
      '<div class="card" id="save-section">' +
        '<h2>Save your progress</h2>' +
        '<p>Your progress stays only in this browser. Save a copy so you don\'t lose it or can continue on another computer.</p>' +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-primary" id="btn-export">Save copy</button>' +
          '<label class="btn btn-secondary" style="cursor:pointer;">Load copy' +
            '<input type="file" id="input-import" accept=".json,application/json" style="display:none;">' +
          '</label>' +
          '<button type="button" class="btn btn-danger btn-sm" id="btn-reset" style="margin-left:auto;">Reset all progress</button>' +
        '</div>' +
      '</div>';

    const friendsSec = document.getElementById("friends-section");
    if (friendsSec) {
      bindFriendsEvents(friendsSec);
      if (state.group) refreshLeaderboard();
    }

    document.getElementById("btn-export").addEventListener("click", exportProgress);
    document.getElementById("input-import").addEventListener("change", importProgress);
    document.getElementById("btn-reset").addEventListener("click", () => {
      if (confirm("Reset all your Fem minutter progress, streak, and unlocked units? Consider saving a copy first.")) {
        state = defaultState();
        saveState();
        showToast("Progress reset.");
        render();
      }
    });
  }

  function exportProgress() {
    state.lastExport = todayKey();
    saveState();
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fem-minutter-progress-" + todayKey() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Copy saved.");
  }

  function importProgress(ev) {
    const input = ev.target;
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        if (!parsed || typeof parsed !== "object" || typeof parsed.srs !== "object") {
          throw new Error("Invalid backup format");
        }
        if (!confirm("This replaces your current progress. Continue?")) {
          input.value = "";
          return;
        }
        const base = defaultState();
        state = {
          ...base,
          ...parsed,
          settings: { ...base.settings, ...(parsed.settings || {}) },
          lastExport: isDateKey(parsed.lastExport) ? parsed.lastExport : null,
          seenSaveNotice: noticeFlag(parsed),
          dailyXp: parsed.dailyXp && typeof parsed.dailyXp === "object" ? parsed.dailyXp : {},
          group: parsed.group && typeof parsed.group === "object" && parsed.group.playerId && parsed.group.secret && parsed.group.inviteCode ? parsed.group : null,
          pendingSyncDays: Array.isArray(parsed.pendingSyncDays) ? parsed.pendingSyncDays.filter(isDateKey) : []
        };
        unlockUnitsAfterPassedChecks();
        saveState();
        input.value = "";
        showToast("Copy loaded!");
        render();
      } catch (e) {
        input.value = "";
        alert("Could not load that file. Make sure it is a Fem minutter copy (.json) you saved earlier.");
      }
    };
    reader.onerror = () => { input.value = ""; };
    reader.readAsText(file);
  }

  function daysSince(dateKey) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey || "");
    if (!m) return null;
    const then = new Date(+m[1], +m[2] - 1, +m[3]);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.max(0, Math.round((today - then) / 86400000));
  }

  function hasAnyProgress() {
    return Object.keys(state.srs || {}).length > 0 ||
      (state.reviewDays || []).length > 0 ||
      Object.keys(state.bestChecks || {}).length > 0 ||
      !!state.placementResult ||
      (state.unlockedUnits || [1]).some((n) => n > 1);
  }

  function saveReminderHtml() {
    if (!hasAnyProgress()) return "";
    const d = daysSince(state.lastExport);
    const txt = d === null ? "No saved copy yet"
      : d === 0 ? "Last saved copy: today"
      : d === 1 ? "Last saved copy: 1 day ago"
      : "Last saved copy: " + d + " days ago";
    return '<p class="save-reminder" id="save-reminder">' + txt + ' · <button type="button" class="link-btn" id="btn-go-save">Save a copy</button></p>';
  }

  function renderAbout(root) {
    const m = DATA.meta || {};
    const voiceLabel = norwegianVoice
      ? escapeHtml(norwegianVoice.name + " (" + norwegianVoice.lang + ")")
      : "None detected (using browser fallback)";

    root.innerHTML =
      '<h1>About Fem minutter</h1>' +
      '<div class="card" style="margin-bottom:16px;">' +
        '<h2>Built for busy learners</h2>' +
        '<p><strong>Fem minutter</strong> is a free, offline English → Norwegian (Bokmål) trainer by <strong>Xana</strong>. It runs entirely in your browser as a single HTML file — no server, no accounts, no tracking, and no paid APIs.</p>' +
        '<p style="margin-bottom:0;font-size:0.88rem;">Build: ' + escapeHtml(m.builtAt || "local") +
          ' · Units: ' + (m.unitCount || 0) + ' (' + (m.unitItemCount || 0) + ' items)' +
          ' · Placement: ' + (m.placementCount || 0) + ' Qs' +
          ' · Side decks: ' + (m.deckCount || 0) + ' (' + (m.deckItemCount || 0) + ' cards)</p>' +
      '</div>' +
      '<div class="card" style="margin-bottom:16px;">' +
        '<h2>Norwegian Audio Setup</h2>' +
        '<p>Detected Norwegian voice: <strong>' + voiceLabel + '</strong></p>' +
        '<p><strong>On Windows (Chrome / Edge):</strong> Open <em>Settings &gt; Time &amp; language &gt; Speech &gt; Manage voices &gt; Add voices</em>, search for <strong>Norwegian (Bokmål)</strong>, install it, then restart Chrome or Edge and reopen this file.</p>' +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btn-test-voice">▶ Test Norwegian voice ("Hei! Hvordan har du det?")</button>' +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<h2>Credits &amp; Licences</h2>' +
        '<ul style="margin:0 0 12px;padding-left:20px;color:var(--ink-muted);">' +
          '<li><strong>App &amp; original decks:</strong> by Xana — <strong>MIT Licence</strong>.</li>' +
          '<li><strong>Tatoeba</strong> (<code>tatoeba.org</code>): English–Norwegian Bokmål sentence pairs, used under <strong>CC BY 2.0 FR</strong> (some CC0).</li>' +
          '<li><strong>Norsk ordbank, bokmål</strong> (Språkbanken, Nasjonalbiblioteket): noun genders and inflection forms, used under <strong>CC BY 4.0</strong>.</li>' +
        '</ul>' +
        '<p style="margin-bottom:0;font-size:0.88rem;">All learning progress is stored locally in your browser via <code>localStorage</code> under key <code>' + STORAGE_KEY + '</code>. Use <em>Save copy</em> and <em>Load copy</em> on the Stats page to back it up or move it to another computer. Optional private groups share only your display name and weekly points (' + XP_PER_CORRECT + ' XP per correct answer, +' + XP_CHECK_PASS_BONUS + ' XP per unit check passed).</p>' +
      '</div>';

    document.getElementById("btn-test-voice").addEventListener("click", () => {
      speak("Hei! Hvordan har du det?");
    });
  }

  // ---------- Session Logic ----------
  function getUnitCheckItems(unitObj) {
    const tagged = unitObj.items.filter((i) => i.is_check);
    if (tagged.length) return tagged;
    return unitObj.items.slice(-8);
  }

  function startUnitSession(unitNum, mode) {
    const unitObj = (DATA.units || []).find((u) => u.unit === unitNum);
    if (!unitObj) return;

    let queue = [];
    let title = "";
    if (mode === "check") {
      queue = getUnitCheckItems(unitObj).slice();
      title = "Unit " + unitObj.unit + " Quick Check";
    } else {
      const practiceItems = unitObj.items.filter((i) => !i.is_check);
      const pool = practiceItems.length ? practiceItems : unitObj.items;
      queue = selectSessionQueue(pool, 15);
      title = "Unit " + unitObj.unit + ": " + unitObj.title_en;
    }

    if (!queue.length) {
      showToast("This unit has no items yet.");
      return;
    }

    launchSession({
      mode: mode,
      unitNum: unitObj.unit,
      sourceKey: "unit:" + unitObj.unit,
      title: title,
      queue: queue,
      useCountdown: mode !== "check"
    });
  }

  function startDeckSession(deckId) {
    const deck = DATA.decks && DATA.decks[deckId];
    if (!deck || !deck.items || !deck.items.length) return;
    const queue = selectSessionQueue(deck.items, 15);
    launchSession({
      mode: "deck",
      deckId: deckId,
      sourceKey: "deck:" + deckId,
      title: deck.title_en,
      queue: queue,
      useCountdown: true
    });
  }

  function launchSession(opts) {
    stopTimer();
    currentView = "session";
    session = {
      mode: opts.mode,
      unitNum: opts.unitNum || null,
      deckId: opts.deckId || null,
      sourceKey: opts.sourceKey,
      title: opts.title,
      queue: opts.queue.slice(),
      index: 0,
      results: [],
      useCountdown: opts.useCountdown,
      remainingSec: SESSION_SECONDS,
      elapsedSec: 0,
      paused: false,
      timeUpDismissed: false,
      finished: false,
      itemStartTs: Date.now(),
      revealed: false,
      answered: false,
      wasCorrect: null,
      selectedOption: null,
      shuffledOptions: [],
      orderBank: [],
      orderTray: []
    };

    prepareCurrentItem();
    updateNavHighlight();
    updateUpdateBanner();

    timerInterval = setInterval(() => {
      if (!session || session.paused || session.finished) return;
      session.elapsedSec += 1;
      if (session.useCountdown && session.remainingSec > 0) {
        session.remainingSec -= 1;
      }
      updateTimerDom();
    }, 1000);

    render();
    window.scrollTo(0, 0);
  }

  function updateTimerDom() {
    const pill = document.getElementById("session-timer-text");
    if (pill && session) {
      pill.textContent = session.useCountdown
        ? formatTime(session.remainingSec)
        : formatTime(session.elapsedSec);
    }
    const wrap = document.getElementById("session-timer-pill");
    if (wrap && session && session.useCountdown && session.remainingSec === 0) {
      wrap.classList.add("done");
      const banner = document.getElementById("time-up-banner");
      if (banner && !session.timeUpDismissed) banner.classList.remove("hidden");
    }
  }

  function currentItem() {
    if (!session || session.index >= session.queue.length) return null;
    return session.queue[session.index];
  }

  function prepareCurrentItem() {
    const item = currentItem();
    if (!item) return;
    session.itemStartTs = Date.now();
    session.revealed = false;
    session.answered = false;
    session.wasCorrect = null;
    session.selectedOption = null;
    session.shuffledOptions = [];
    session.orderBank = [];
    session.orderTray = [];
    session.dir = isDirectionItem(item) ? pickDirection() : "en-no";

    if (item.type === "choice" || item.type === "listen") {
      if (item.options && item.options.length > 0) {
        session.shuffledOptions = shuffle(item.options);
      }
    } else if (item.type === "pitch") {
      session.shuffledOptions = [
        { value: "1", label: "Tone 1 (Accent 1 — single-syllable melody)" },
        { value: "2", label: "Tone 2 (Accent 2 — two-syllable melody)" }
      ];
    } else if (item.type === "order") {
      const baseChunks = (item.chunks && item.chunks.length)
        ? item.chunks
        : (item.answer_nb || "").split(/\s+/).filter(Boolean);
      const indexed = baseChunks.map((text, idx) => ({ id: idx, text: text }));
      session.orderBank = shuffleNotSame(indexed);
      session.orderTray = [];
    }

    if (state.settings.autoPlay && (item.type === "listen" || item.type === "pitch" || (isDirectionItem(item) && session.dir === "no-en")) && item.audio_nb) {
      setTimeout(() => {
        if (currentView === "session" && currentItem() && currentItem().id === item.id) {
          speak(item.audio_nb);
        }
      }, 160);
    }
  }

  // ---------- Card direction (EN -> NO, NO -> EN, Mixed) ----------
  function isVocabDeckItem(item) {
    return !!item && (item.deck === "numbers" || item.deck === "directions" || item.deck === "calendar");
  }

  function isDirectionItem(item) {
    return !!item && item.type === "card" && (item.deck === "false_friends" || isVocabDeckItem(item) || !item.deck);
  }

  function pickDirection() {
    const d = state.settings.direction;
    if (d === "mixed") return Math.random() < 0.5 ? "en-no" : "no-en";
    return d === "no-en" ? "no-en" : "en-no";
  }

  function renderDirectionToggle() {
    const cur = state.settings.direction;
    const opts = [
      { v: "en-no", label: "EN → NO" },
      { v: "no-en", label: "NO → EN" },
      { v: "mixed", label: "Mixed" }
    ];
    return (
      '<div class="dir-toggle" role="group" aria-label="Card direction">' +
        '<span class="dir-label">Card direction</span>' +
        '<div class="speed-group">' +
          opts.map((o) =>
            '<button type="button" class="speed-btn ' + (cur === o.v ? 'active' : '') + '" data-dir="' + o.v + '" aria-pressed="' + (cur === o.v ? 'true' : 'false') + '">' + o.label + '</button>'
          ).join("") +
        '</div>' +
        (session && session.revealed ? '<span class="dir-hint">applies from the next card</span>' : '') +
      '</div>'
    );
  }

  function renderDeckExample(item) {
    if (!isVocabDeckItem(item) || !item.example_nb) return "";
    return (
      '<div class="example-box"><div><strong>' + escapeHtml(item.example_nb) + '</strong>' +
      ' <button type="button" class="btn btn-secondary btn-sm" style="margin-left:8px;padding:3px 8px;" data-speak-inline="' + escapeHtml(item.example_nb) + '">▶</button></div>' +
      '<div style="color:var(--ink-muted);">' + escapeHtml(item.example_en || "") + '</div></div>'
    );
  }

  function renderTranslation(item) {
    const t = (item.translation_en || "").trim();
    if (!t) return "";
    const isReply = t.indexOf("→") >= 0;
    return '<div class="feedback-translation">' + escapeHtml(isReply ? t : "= " + t) + '</div>';
  }

  function renderAudioBar(audioText, label) {
    if (!audioText) return "";
    const rate = state.settings.speechRate || 1.0;
    return (
      '<div class="audio-bar">' +
        '<button type="button" class="btn btn-primary btn-sm" id="btn-play-audio" data-audio="' + escapeHtml(audioText) + '">▶ ' + escapeHtml(label || "Listen") + '</button>' +
        '<div class="speed-group" role="group" aria-label="Playback speed">' +
          '<button type="button" class="speed-btn ' + (rate === 0.7 ? 'active' : '') + '" data-rate="0.7">Slow 0.7×</button>' +
          '<button type="button" class="speed-btn ' + (rate === 1.0 ? 'active' : '') + '" data-rate="1">Normal 1×</button>' +
          '<button type="button" class="speed-btn ' + (rate === 1.2 ? 'active' : '') + '" data-rate="1.2">Fast 1.2×</button>' +
        '</div>' +
      '</div>'
    );
  }

  function renderKbdHint(item) {
    let numbers = '';
    if (item.type === "card" || item.type === "listen") {
      numbers = ' · <strong>1–3</strong> grade (Again / Good / Easy)';
    }
    if (item.type === "choice" || item.type === "listen" || item.type === "pitch") {
      const opts = (session && session.shuffledOptions && session.shuffledOptions.length) ? session.shuffledOptions : item.options;
      const nOpts = (opts && opts.length) ? Math.min(opts.length, 4) : 4;
      numbers = ' · <strong>1–' + nOpts + '</strong> pick an answer';
      if (item.type === "listen") numbers += ' or grade';
    }
    return '<div class="kbd-hint">Keyboard shortcuts: <strong>R</strong> replay audio' + numbers + ' · <strong>Enter</strong> ' + ((item.type === "card" || item.type === "listen") ? 'reveal, then Good' : 'reveal or next') + '</div>';
  }

  function renderSelfGradeRow() {
    return (
      '<div class="grade-row">' +
        '<button type="button" class="grade-btn grade-again" data-grade="again">Again <small>1 · see soon</small></button>' +
        '<button type="button" class="grade-btn grade-good" data-grade="good">Good <small>2 · normal</small></button>' +
        '<button type="button" class="grade-btn grade-easy" data-grade="easy">Easy <small>3 · longer</small></button>' +
      '</div>'
    );
  }

  function renderSession(root) {
    if (!session) {
      setView("home");
      return;
    }

    if (session.finished) {
      renderSessionSummary(root);
      return;
    }

    const item = currentItem();
    if (!item) {
      finishSession();
      return;
    }

    const progressPct = Math.round((session.index / session.queue.length) * 100);
    const timerDisplay = session.useCountdown
      ? formatTime(session.remainingSec)
      : formatTime(session.elapsedSec);

    let bodyHtml = "";

    if (item.deck === "false_friends") {
      const toEn = session.dir === "no-en";
      bodyHtml =
        '<div class="item-meta">' +
          '<span class="badge badge-navy">False friend</span>' +
          '<span class="badge badge-amber">' + (toEn ? 'NO → EN' : 'EN → NO') + '</span>' +
          '<span style="font-size:0.84rem;color:var(--ink-muted);">' + escapeHtml((item.tags || []).join(" · ")) + '</span>' +
        '</div>';
      if (toEn) {
        bodyHtml +=
          '<div class="prompt-main">' + escapeHtml(item.norwegian) + '</div>' +
          (item.looks_like ? '<div class="prompt-sub">Looks like: <strong>' + escapeHtml(item.looks_like) + '</strong></div>' : '') +
          renderAudioBar(item.norwegian, "Listen to word");
        if (!session.revealed) {
          bodyHtml += '<button type="button" class="btn btn-primary btn-lg" id="btn-reveal">Show meaning</button>';
        }
      } else {
        bodyHtml +=
          '<div class="prompt-main">' + escapeHtml(item.english_meaning) + '</div>' +
          '<div class="prompt-sub">Which Norwegian word is this? Watch out for false friends.</div>';
        if (!session.revealed) {
          bodyHtml += '<button type="button" class="btn btn-primary btn-lg" id="btn-reveal">Show Norwegian</button>';
        } else {
          bodyHtml += renderAudioBar(item.norwegian, "Listen to word");
        }
      }
      if (session.revealed) {
        bodyHtml +=
          '<div class="feedback-box">' +
            '<div class="feedback-title">' + (toEn ? escapeHtml(item.english_meaning) : escapeHtml(item.norwegian) + ' <span class="feedback-translation" style="display:inline;margin:0 0 0 6px;">= ' + escapeHtml(item.english_meaning) + '</span>') + '</div>' +
            (!toEn && item.looks_like ? '<div class="feedback-note">Looks like: <strong>' + escapeHtml(item.looks_like) + '</strong></div>' : '') +
            (item.trap_note ? '<div class="feedback-note">' + escapeHtml(item.trap_note) + '</div>' : '') +
            (item.example_nb
              ? '<div class="example-box"><div><strong>' + escapeHtml(item.example_nb) + '</strong>' +
                ' <button type="button" class="btn btn-secondary btn-sm" style="margin-left:8px;padding:3px 8px;" data-speak-inline="' + escapeHtml(item.example_nb) + '">▶</button></div>' +
                '<div style="color:var(--ink-muted);">' + escapeHtml(item.example_en || '') + '</div></div>'
              : '') +
          '</div>' +
          renderSelfGradeRow();
      }
    } else if (item.type === "pitch") {
      const hasVerify = (item.tags || []).some((t) => t.toLowerCase() === "verify");
      bodyHtml =
        '<div class="item-meta">' +
          '<span class="badge badge-navy">Pitch accent</span>' +
          (hasVerify ? '<span class="badge badge-amber">Verify by ear</span>' : '') +
        '</div>' +
        '<div class="prompt-main">' + escapeHtml(item.word) + ' <span style="font-weight:500;color:var(--ink-muted);font-size:1.05rem;">— "' + escapeHtml(item.meaning_en) + '"</span></div>' +
        '<div class="prompt-sub">Which pitch accent does this word have?</div>' +
        renderAudioBar(item.word, "Listen to word") +
        '<div class="options-list">' +
          session.shuffledOptions.map((opt, idx) => {
            let cls = "option-btn";
            if (session.answered) {
              if (opt.value === item.accent) cls += " correct";
              else if (session.selectedOption === opt.value) cls += " wrong";
            }
            return '<button type="button" class="' + cls + '" data-choose-pitch="' + escapeHtml(opt.value) + '" ' + (session.answered ? 'disabled' : '') + '>' +
              '<span class="option-key">' + (idx + 1) + '</span><span>' + escapeHtml(opt.label) + '</span></button>';
          }).join("") +
        '</div>';
      if (session.answered) {
        bodyHtml +=
          '<div class="feedback-box ' + (session.wasCorrect ? 'ok' : 'bad') + '">' +
            '<div class="feedback-title">' + (session.wasCorrect ? 'Correct!' : 'Not quite — Tone ' + escapeHtml(item.accent)) + '</div>' +
            (item.pair_word
              ? '<div class="feedback-note"><strong>Pair contrast:</strong> <em>' + escapeHtml(item.word) + '</em> (' + escapeHtml(item.meaning_en) + ', Tone ' + escapeHtml(item.accent) + ') vs <em>' + escapeHtml(item.pair_word) + '</em> (' + escapeHtml(item.pair_meaning_en) + ')</div>'
              : '') +
            (item.note ? '<div class="feedback-note">' + escapeHtml(item.note) + '</div>' : '') +
            (item.example_nb
              ? '<div class="example-box"><strong>' + escapeHtml(item.example_nb) + '</strong>' +
                ' <button type="button" class="btn btn-secondary btn-sm" style="margin-left:8px;padding:3px 8px;" data-speak-inline="' + escapeHtml(item.example_nb) + '">▶</button></div>'
              : '') +
          '</div>' +
          '<div style="margin-top:16px;"><button type="button" class="btn btn-primary btn-lg" id="btn-next-item">Next →</button></div>';
      }
    } else if (item.type === "order") {
      bodyHtml =
        '<div class="item-meta">' +
          '<span class="badge badge-navy">Word order</span>' +
          '<span style="font-size:0.84rem;color:var(--ink-muted);">Tap chunks to build the Norwegian sentence</span>' +
        '</div>' +
        '<div class="prompt-main">' + escapeHtml(item.prompt_en) + '</div>' +
        '<div class="order-tray ' + (session.orderTray.length ? 'has-items' : '') + '" id="order-tray">' +
          (session.orderTray.length
            ? session.orderTray.map((c, idx) => '<button type="button" class="chunk-btn in-tray" data-tray-idx="' + idx + '" ' + (session.answered ? 'disabled' : '') + '>' + escapeHtml(c.text) + '</button>').join("")
            : '<span style="color:var(--ink-muted);font-size:0.9rem;">Tap words below in order…</span>') +
        '</div>' +
        '<div class="order-bank" id="order-bank">' +
          session.orderBank.map((c, idx) => '<button type="button" class="chunk-btn" data-bank-idx="' + idx + '" ' + (session.answered ? 'disabled' : '') + '>' + escapeHtml(c.text) + '</button>').join("") +
        '</div>';
      if (!session.answered) {
        bodyHtml +=
          '<div class="btn-row">' +
            '<button type="button" class="btn btn-primary" id="btn-check-order" ' + (session.orderTray.length === 0 ? 'disabled' : '') + '>Check answer</button>' +
            '<button type="button" class="btn btn-secondary" id="btn-clear-order" ' + (session.orderTray.length === 0 ? 'disabled' : '') + '>Clear</button>' +
          '</div>';
      } else {
        bodyHtml +=
          renderAudioBar(item.audio_nb || item.answer_nb, "Listen to sentence") +
          '<div class="feedback-box ' + (session.wasCorrect ? 'ok' : 'bad') + '">' +
            '<div class="feedback-title">' + (session.wasCorrect ? 'Correct!' : 'Correct order:') + '</div>' +
            '<div style="font-size:1.1rem;font-weight:700;margin-top:4px;">' + escapeHtml(item.answer_nb) + '</div>' +
            renderTranslation(item) +
            (item.common_wrong ? '<div class="feedback-note"><strong>Common mistake:</strong> <s>' + escapeHtml(item.common_wrong) + '</s></div>' : '') +
            (item.note ? '<div class="feedback-note">' + escapeHtml(item.note) + '</div>' : '') +
          '</div>' +
          '<div style="margin-top:16px;"><button type="button" class="btn btn-primary btn-lg" id="btn-next-item">Next →</button></div>';
      }
    } else if ((item.type === "choice" || item.type === "listen") && session.shuffledOptions.length > 0) {
      const isListen = item.type === "listen";
      bodyHtml =
        '<div class="item-meta">' +
          '<span class="badge badge-navy">' + (isListen ? 'Listening' : 'Multiple choice') + '</span>' +
          (item.is_check ? '<span class="badge badge-amber">Quick check</span>' : '') +
        '</div>' +
        '<div class="prompt-main">' + escapeHtml(item.prompt_en || (isListen ? "Listen and choose the right answer" : "")) + '</div>' +
        (isListen || (item.audio_nb && normalizeText(item.audio_nb) !== normalizeText(item.answer_nb))
          ? renderAudioBar(item.audio_nb, "Listen")
          : '') +
        '<div class="options-list">' +
          session.shuffledOptions.map((opt, idx) => {
            let cls = "option-btn";
            if (session.answered) {
              const isRight = normalizeText(opt) === normalizeText(item.answer_nb);
              if (isRight) cls += " correct";
              else if (session.selectedOption === opt) cls += " wrong";
            }
            return '<button type="button" class="' + cls + '" data-choose-opt="' + idx + '" ' + (session.answered ? 'disabled' : '') + '>' +
              '<span class="option-key">' + (idx + 1) + '</span><span>' + escapeHtml(opt) + '</span></button>';
          }).join("") +
        '</div>';
      if (session.answered) {
        bodyHtml +=
          (!isListen && item.audio_nb ? renderAudioBar(item.audio_nb, "Listen") : '') +
          '<div class="feedback-box ' + (session.wasCorrect ? 'ok' : 'bad') + '">' +
            '<div class="feedback-title">' + (session.wasCorrect ? 'Correct!' : 'Answer: ' + escapeHtml(item.answer_nb)) + '</div>' +
            (session.wasCorrect && (item.translation_en || "").trim() && (item.translation_en || "").indexOf("→") < 0
              ? '<div style="font-size:1.05rem;font-weight:700;">' + escapeHtml(item.answer_nb) + '</div>' : '') +
            renderTranslation(item) +
            (isListen && item.audio_nb && normalizeText(item.audio_nb) !== normalizeText(item.answer_nb)
              ? '<div class="feedback-note"><strong>You heard:</strong> ' + escapeHtml(item.audio_nb) + '</div>' : '') +
            (item.note ? '<div class="feedback-note">' + escapeHtml(item.note) + '</div>' : '') +
          '</div>' +
          '<div style="margin-top:16px;"><button type="button" class="btn btn-primary btn-lg" id="btn-next-item">Next →</button></div>';
      }
    } else {
      const toEn = isDirectionItem(item) && session.dir === "no-en";
      bodyHtml =
        '<div class="item-meta">' +
          '<span class="badge badge-navy">' + (item.type === "listen" ? 'Listen &amp; recall' : 'Flashcard') + '</span>' +
          (isDirectionItem(item) ? '<span class="badge badge-amber">' + (toEn ? 'NO → EN' : 'EN → NO') + '</span>' : '') +
          (item.is_check ? '<span class="badge badge-amber">Quick check</span>' : '') +
        '</div>';
      if (toEn) {
        bodyHtml +=
          '<div class="prompt-main">' + escapeHtml(item.answer_nb) + '</div>' +
          renderAudioBar(item.audio_nb || item.answer_nb, "Listen");
        if (!session.revealed) {
          bodyHtml += '<button type="button" class="btn btn-primary btn-lg" id="btn-reveal">Show English</button>';
        } else {
          bodyHtml +=
            '<div class="feedback-box">' +
              '<div class="feedback-title" style="font-size:1.2rem;">' + escapeHtml(item.prompt_en) + '</div>' +
              (item.note ? '<div class="feedback-note">' + escapeHtml(item.note) + '</div>' : '') +
              renderDeckExample(item) +
            '</div>' +
            renderSelfGradeRow();
        }
      } else {
        bodyHtml +=
          '<div class="prompt-main">' + escapeHtml(item.prompt_en || item.audio_nb || "") + '</div>' +
          (item.type === "listen" && item.audio_nb ? renderAudioBar(item.audio_nb, "Listen") : '');
        if (!session.revealed) {
          bodyHtml += '<button type="button" class="btn btn-primary btn-lg" id="btn-reveal">Show answer</button>';
        } else {
          bodyHtml +=
            (item.audio_nb ? renderAudioBar(item.audio_nb, "Listen") : '') +
            '<div class="feedback-box">' +
              '<div class="feedback-title" style="font-size:1.2rem;">' + escapeHtml(item.answer_nb) + '</div>' +
              renderTranslation(item) +
              (item.note ? '<div class="feedback-note">' + escapeHtml(item.note) + '</div>' : '') +
              renderDeckExample(item) +
            '</div>' +
            renderSelfGradeRow();
        }
      }
    }

    root.innerHTML =
      '<div class="session-shell">' +
        '<div class="session-topbar">' +
          '<div>' +
            '<strong>' + escapeHtml(session.title) + '</strong>' +
            '<span style="color:var(--ink-muted);font-size:0.88rem;margin-left:8px;">Item ' + (session.index + 1) + ' of ' + session.queue.length + '</span>' +
          '</div>' +
          '<div class="btn-row">' +
            '<span class="timer-pill ' + (session.useCountdown && session.remainingSec === 0 ? 'done' : '') + '" id="session-timer-pill">' +
              '⏱ <span id="session-timer-text">' + timerDisplay + '</span>' +
              '<button type="button" class="btn-icon" id="btn-pause-timer" title="' + (session.paused ? 'Resume timer' : 'Pause timer') + '">' + (session.paused ? '▶' : '⏸') + '</button>' +
            '</span>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="btn-exit-session">Exit</button>' +
          '</div>' +
        '</div>' +
        '<div class="progress-track" style="margin:0 0 14px;"><div class="progress-fill" style="width:' + progressPct + '%"></div></div>' +
        '<div id="time-up-banner" class="time-up-banner ' + (session.useCountdown && session.remainingSec === 0 && !session.timeUpDismissed ? '' : 'hidden') + '">' +
          '<span><strong>5 minutes up!</strong> Great job — wrap up now or finish the remaining cards?</span>' +
          '<div class="btn-row">' +
            '<button type="button" class="btn btn-primary btn-sm" id="btn-wrap-up">Wrap up</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="btn-keep-going">Keep going</button>' +
          '</div>' +
        '</div>' +
        (isDirectionItem(item) ? renderDirectionToggle() : '') +
        '<div class="card session-card">' +
          bodyHtml +
          renderKbdHint(item) +
        '</div>' +
      '</div>';

    bindSessionEvents(root, item);
  }

  function bindSessionEvents(root, item) {
    const exitBtn = document.getElementById("btn-exit-session");
    if (exitBtn) {
      exitBtn.addEventListener("click", () => {
        setView(session.mode === "deck" ? "side" : DATA.units.length ? "path" : "home");
      });
    }

    const pauseBtn = document.getElementById("btn-pause-timer");
    if (pauseBtn) {
      pauseBtn.addEventListener("click", () => {
        session.paused = !session.paused;
        render();
      });
    }

    const wrapBtn = document.getElementById("btn-wrap-up");
    if (wrapBtn) wrapBtn.addEventListener("click", finishSession);

    const keepBtn = document.getElementById("btn-keep-going");
    if (keepBtn) {
      keepBtn.addEventListener("click", () => {
        session.timeUpDismissed = true;
        render();
      });
    }

    const playBtn = document.getElementById("btn-play-audio");
    if (playBtn) {
      playBtn.addEventListener("click", () => speak(playBtn.getAttribute("data-audio")));
    }

    root.querySelectorAll("[data-speak-inline]").forEach((btn) => {
      btn.addEventListener("click", () => speak(btn.getAttribute("data-speak-inline")));
    });

    root.querySelectorAll(".speed-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.settings.speechRate = Number(btn.getAttribute("data-rate")) || 1.0;
        saveState();
        render();
        if (item.audio_nb) speak(item.audio_nb);
      });
    });

    root.querySelectorAll("[data-dir]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.settings.direction = btn.getAttribute("data-dir");
        saveState();
        if (!session.revealed) {
          session.dir = pickDirection();
          if (state.settings.autoPlay && session.dir === "no-en" && item.audio_nb) {
            setTimeout(() => speak(item.audio_nb), 120);
          }
        }
        render();
      });
    });

    const revealBtn = document.getElementById("btn-reveal");
    if (revealBtn) {
      revealBtn.addEventListener("click", () => {
        session.revealed = true;
        render();
        if (state.settings.autoPlay && item.audio_nb && session.dir !== "no-en") {
          speak(item.audio_nb);
        }
      });
    }

    root.querySelectorAll("[data-grade]").forEach((btn) => {
      btn.addEventListener("click", () => handleSelfGrade(btn.getAttribute("data-grade")));
    });

    root.querySelectorAll("[data-choose-pitch]").forEach((btn) => {
      btn.addEventListener("click", () => handlePitchChoice(btn.getAttribute("data-choose-pitch")));
    });

    root.querySelectorAll("[data-choose-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-choose-opt"));
        handleChoice(session.shuffledOptions[idx]);
      });
    });

    root.querySelectorAll("[data-bank-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-bank-idx"));
        const moved = session.orderBank.splice(idx, 1);
        if (moved[0]) session.orderTray.push(moved[0]);
        render();
      });
    });

    root.querySelectorAll("[data-tray-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-tray-idx"));
        const moved = session.orderTray.splice(idx, 1);
        if (moved[0]) session.orderBank.push(moved[0]);
        render();
      });
    });

    const clearOrderBtn = document.getElementById("btn-clear-order");
    if (clearOrderBtn) {
      clearOrderBtn.addEventListener("click", () => {
        session.orderBank = session.orderBank.concat(session.orderTray);
        session.orderTray = [];
        render();
      });
    }

    const checkOrderBtn = document.getElementById("btn-check-order");
    if (checkOrderBtn) {
      checkOrderBtn.addEventListener("click", handleOrderCheck);
    }

    const nextBtn = document.getElementById("btn-next-item");
    if (nextBtn) {
      nextBtn.addEventListener("click", advanceSession);
    }
  }

  function handleSelfGrade(grade) {
    const item = currentItem();
    if (!item) return;
    const ms = Date.now() - session.itemStartTs;
    const correct = grade !== "again";
    updateSrs(item.id, grade, session.sourceKey, ms);
    session.results.push({ item: item, correct: correct });
    if (!correct && session.mode !== "check" && session.queue.length < 25) {
      session.queue.push(item);
    }
    advanceSession();
  }

  function handlePitchChoice(val) {
    const item = currentItem();
    if (!item || session.answered) return;
    const ms = Date.now() - session.itemStartTs;
    const correct = String(val) === String(item.accent);
    session.answered = true;
    session.selectedOption = val;
    session.wasCorrect = correct;
    updateSrs(item.id, correct ? "good" : "again", session.sourceKey, ms);
    session.results.push({ item: item, correct: correct });
    if (!correct && session.queue.length < 25) session.queue.push(item);
    render();
  }

  function handleChoice(optText) {
    const item = currentItem();
    if (!item || session.answered) return;
    const ms = Date.now() - session.itemStartTs;
    const correct = normalizeText(optText) === normalizeText(item.answer_nb);
    session.answered = true;
    session.selectedOption = optText;
    session.wasCorrect = correct;
    updateSrs(item.id, correct ? "good" : "again", session.sourceKey, ms);
    session.results.push({ item: item, correct: correct });
    if (!correct && session.mode !== "check" && session.queue.length < 25) {
      session.queue.push(item);
    }
    render();
    if (state.settings.autoPlay && item.audio_nb) speak(item.audio_nb);
  }

  function handleOrderCheck() {
    const item = currentItem();
    if (!item || session.answered) return;
    const ms = Date.now() - session.itemStartTs;
    const built = session.orderTray.map((c) => c.text).join(" ");
    const targetFromChunks = (item.chunks && item.chunks.length) ? item.chunks.join(" ") : item.answer_nb;
    const correct =
      normalizeText(built) === normalizeText(item.answer_nb) ||
      normalizeText(built) === normalizeText(targetFromChunks);
    session.answered = true;
    session.wasCorrect = correct;
    updateSrs(item.id, correct ? "good" : "again", session.sourceKey, ms);
    session.results.push({ item: item, correct: correct });
    if (!correct && session.mode !== "check" && session.queue.length < 25) {
      session.queue.push(item);
    }
    render();
    if (state.settings.autoPlay && (item.audio_nb || item.answer_nb)) {
      speak(item.audio_nb || item.answer_nb);
    }
  }

  function advanceSession() {
    session.index += 1;
    if (session.index >= session.queue.length) {
      finishSession();
    } else {
      prepareCurrentItem();
      render();
    }
  }

  function finishSession() {
    session.finished = true;
    updateUpdateBanner();
    stopTimer();

    const total = session.results.length;
    const score = session.results.filter((r) => r.correct).length;
    let checkPassed = false;

    if (session.mode === "check" && session.unitNum) {
      const passMark = Math.max(1, Math.ceil(total * 0.75));
      checkPassed = score >= passMark;
      const prev = state.bestChecks[session.unitNum];
      if (!prev || score > prev.score || (checkPassed && !prev.passed)) {
        state.bestChecks[session.unitNum] = { score: score, total: total, passed: checkPassed, ts: Date.now() };
      }
      if (checkPassed) {
        const nextUnit = (DATA.units || []).find((u) => u.unit === session.unitNum + 1);
        if (nextUnit) unlockUnit(nextUnit.unit);
      }
    }

    const earnedXp = score * XP_PER_CORRECT + (checkPassed ? XP_CHECK_PASS_BONUS : 0);
    session.earnedXp = earnedXp;
    const day = lisbonTodayKey();
    if (!state.dailyXp || typeof state.dailyXp !== "object") state.dailyXp = {};
    const prevDay = state.dailyXp[day] || { xp: 0, sessions: 0 };
    state.dailyXp[day] = {
      xp: Math.min(MAX_DAILY_XP, (Number(prevDay.xp) || 0) + earnedXp),
      sessions: (Number(prevDay.sessions) || 0) + 1
    };
    saveState();

    if (state.group) {
      queueDaySync(day);
      flushScoreQueue();
    }

    render();
  }

  function renderSessionSummary(root) {
    const total = session.results.length;
    const correct = session.results.filter((r) => r.correct).length;
    const pct = total ? Math.round((correct / total) * 100) : 0;
    const isCheck = session.mode === "check";
    const passMark = Math.max(1, Math.ceil(total * 0.75));
    const passed = isCheck && correct >= passMark;
    const nextUnit = isCheck ? (DATA.units || []).find((u) => u.unit === session.unitNum + 1) : null;
    const missed = session.results.filter((r) => !r.correct);
    const streak = computeStreak();

    // One-time notice after the very first completed session.
    if (session.showSaveNotice === undefined) {
      session.showSaveNotice = !state.seenSaveNotice;
      if (session.showSaveNotice) {
        state.seenSaveNotice = true;
        saveState();
      }
    }
    const saveNoticeHtml = session.showSaveNotice
      ? '<div class="card save-notice" id="save-notice">' +
          '<p>Your progress is saved in this browser only. Use Save copy to keep a backup or continue on another computer.</p>' +
          '<div class="btn-row">' +
            '<button type="button" class="btn btn-primary btn-sm" id="btn-notice-save">Save copy now</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="btn-notice-ok">Got it</button>' +
          '</div>' +
        '</div>'
      : '';

    root.innerHTML =
      '<div class="session-shell">' +
        '<div class="card" style="text-align:center;padding:28px 24px;">' +
          '<span class="badge ' + (isCheck ? (passed ? 'badge-green' : 'badge-amber') : 'badge-green') + '">' +
            (isCheck ? (passed ? 'Quick check passed!' : 'Keep practicing') : 'Session complete') +
          '</span>' +
          '<h1 style="margin-top:10px;">' + escapeHtml(session.title) + '</h1>' +
          '<p style="font-size:1.05rem;">Score: <strong>' + correct + ' / ' + total + ' (' + pct + '%)</strong> · <strong>+' + (session.earnedXp || 0) + ' XP</strong> · Time: <strong>' + formatTime(session.elapsedSec) + '</strong> · Streak: <strong>' + streak + ' ' + (streak === 1 ? 'day' : 'days') + '</strong></p>' +
          (isCheck
            ? (passed
                ? '<p style="color:var(--green);font-weight:600;">' + (nextUnit ? 'Unit ' + nextUnit.unit + ' (' + escapeHtml(nextUnit.title_en) + ') is now unlocked!' : 'You passed the final unit check!') + '</p>'
                : '<p style="color:var(--amber);font-weight:600;">You need at least ' + passMark + '/' + total + ' to unlock the next unit. Review the notes below and try again.</p>')
            : '') +
          '<div class="btn-row" style="justify-content:center;margin-top:18px;">' +
            (isCheck && passed && nextUnit ? '<button type="button" class="btn btn-success" id="btn-go-next-unit">Start Unit ' + nextUnit.unit + ' →</button>' : '') +
            (isCheck && !passed ? '<button type="button" class="btn btn-primary" id="btn-retry-unit">Practice Unit ' + session.unitNum + ' again</button>' : '') +
            (!isCheck && session.mode === "unit" ? '<button type="button" class="btn btn-accent" id="btn-take-check">Take Unit ' + session.unitNum + ' Quick Check</button>' : '') +
            (!isCheck && session.mode === "deck" ? '<button type="button" class="btn btn-primary" id="btn-another-round">Another 5 min</button>' : '') +
            '<button type="button" class="btn btn-secondary" id="btn-back-done">' + (session.mode === "deck" ? 'Back to Side practice' : 'Back to Path') + '</button>' +
          '</div>' +
        '</div>' +
        saveNoticeHtml +
        (missed.length
          ? '<div class="card" style="margin-top:16px;"><h3>Items to review (' + missed.length + ')</h3><ul style="margin:8px 0 0;padding-left:20px;">' +
              missed.map((m) =>
                '<li style="margin-bottom:8px;"><strong>' + escapeHtml(m.item.norwegian || m.item.word || m.item.prompt_en || "") + '</strong> → ' +
                escapeHtml(m.item.english_meaning || m.item.answer_nb || (m.item.accent ? "Tone " + m.item.accent + " (" + m.item.meaning_en + ")" : "")) +
                (m.item.note || m.item.trap_note ? '<div style="font-size:0.86rem;color:var(--ink-muted);">' + escapeHtml(m.item.note || m.item.trap_note) + '</div>' : '') +
                '</li>'
              ).join("") +
            '</ul></div>'
          : '') +
      '</div>';

    const dismissNotice = () => {
      session.showSaveNotice = false;
      const n = document.getElementById("save-notice");
      if (n) n.remove();
    };
    const noticeSave = document.getElementById("btn-notice-save");
    if (noticeSave) noticeSave.addEventListener("click", () => { exportProgress(); dismissNotice(); });
    const noticeOk = document.getElementById("btn-notice-ok");
    if (noticeOk) noticeOk.addEventListener("click", dismissNotice);

    const nextU = document.getElementById("btn-go-next-unit");
    if (nextU && nextUnit) nextU.addEventListener("click", () => startUnitSession(nextUnit.unit, "unit"));
    const retryU = document.getElementById("btn-retry-unit");
    if (retryU) retryU.addEventListener("click", () => startUnitSession(session.unitNum, "unit"));
    const takeChk = document.getElementById("btn-take-check");
    if (takeChk) takeChk.addEventListener("click", () => startUnitSession(session.unitNum, "check"));
    const another = document.getElementById("btn-another-round");
    if (another) another.addEventListener("click", () => startDeckSession(session.deckId));
    document.getElementById("btn-back-done").addEventListener("click", () => {
      setView(session.mode === "deck" ? "side" : "path");
    });
  }

  // ---------- Placement Test ----------
  function startPlacement() {
    if (!DATA.placement || !DATA.placement.length) {
      showToast("Placement test is not loaded in this build yet.");
      return;
    }
    stopTimer();
    currentView = "placement";
    session = {
      mode: "placement",
      questions: DATA.placement.slice(),
      index: 0,
      answers: [],
      answered: false,
      selectedOption: null,
      unknown: false,
      wasCorrect: null,
      shuffledOptions: shuffle(DATA.placement[0].options || []),
      finished: false
    };
    updateNavHighlight();
    updateUpdateBanner();
    render();
    window.scrollTo(0, 0);
  }

  function renderPlacement(root) {
    if (!session || session.mode !== "placement") {
      setView("home");
      return;
    }

    if (session.finished) {
      renderPlacementSummary(root);
      return;
    }

    const q = session.questions[session.index];
    const pct = Math.round((session.index / session.questions.length) * 100);

    root.innerHTML =
      '<div class="session-shell">' +
        '<div class="session-topbar">' +
          '<div><strong>Placement Test</strong>' +
            '<span style="color:var(--ink-muted);font-size:0.88rem;margin-left:8px;">Question ' + (session.index + 1) + ' of ' + session.questions.length + '</span>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btn-exit-placement">Exit</button>' +
        '</div>' +
        '<div class="progress-track" style="margin:0 0 14px;"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="card session-card">' +
          '<div class="item-meta"><span class="badge badge-amber">Unit ' + q.unit + ' · ' + escapeHtml(q.skill || "check") + '</span></div>' +
          '<div class="prompt-main">' + escapeHtml(q.question_en) + '</div>' +
          (q.audio_nb ? renderAudioBar(q.audio_nb, "Listen") : '') +
          '<div class="options-list">' +
            session.shuffledOptions.map((opt, idx) => {
              let cls = "option-btn";
              if (session.answered) {
                const isRight = normalizeText(opt) === normalizeText(q.answer);
                if (isRight) cls += " correct";
                else if (session.selectedOption === opt) cls += " wrong";
              }
              return '<button type="button" class="' + cls + '" data-pl-opt="' + idx + '" ' + (session.answered ? 'disabled' : '') + '>' +
                '<span class="option-key">' + (idx + 1) + '</span><span>' + escapeHtml(opt) + '</span></button>';
            }).join("") +
            '<button type="button" class="idk-btn' + (session.unknown ? ' chosen' : '') + '" id="btn-pl-idk" ' + (session.answered ? 'disabled' : '') + '>' +
              "I don't know" + '</button>' +
          '</div>' +
          (session.answered
            ? (session.unknown
                ? '<div class="feedback-box neutral">' +
                    '<div class="feedback-title">No problem — we\'ll cover this.</div>' +
                    '<div class="feedback-note">For the record: ' + escapeHtml(q.answer) + '</div>' +
                  '</div>'
                : '<div class="feedback-box ' + (session.wasCorrect ? 'ok' : 'bad') + '">' +
                    '<div class="feedback-title">' + (session.wasCorrect ? 'Correct!' : 'Answer: ' + escapeHtml(q.answer)) + '</div>' +
                  '</div>') +
              '<div style="margin-top:16px;"><button type="button" class="btn btn-primary btn-lg" id="btn-pl-next">' +
                (session.index + 1 < session.questions.length ? 'Next question →' : 'See my level →') +
              '</button></div>'
            : '') +
        '</div>' +
      '</div>';

    document.getElementById("btn-exit-placement").addEventListener("click", () => setView("home"));

    const playBtn = document.getElementById("btn-play-audio");
    if (playBtn) playBtn.addEventListener("click", () => speak(playBtn.getAttribute("data-audio")));

    root.querySelectorAll(".speed-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.settings.speechRate = Number(btn.getAttribute("data-rate")) || 1.0;
        saveState();
        render();
      });
    });

    root.querySelectorAll("[data-pl-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = session.shuffledOptions[Number(btn.getAttribute("data-pl-opt"))];
        const correct = normalizeText(chosen) === normalizeText(q.answer);
        session.answered = true;
        session.selectedOption = chosen;
        session.wasCorrect = correct;
        session.answers.push({ q: q, correct: correct, chosen: chosen });
        render();
      });
    });

    const idkBtn = document.getElementById("btn-pl-idk");
    if (idkBtn) {
      idkBtn.addEventListener("click", () => {
        if (session.answered) return;
        session.answered = true;
        session.unknown = true;
        session.selectedOption = null;
        session.wasCorrect = false;
        session.answers.push({ q: q, correct: false, chosen: null, unknown: true });
        render();
      });
    }

    const nextBtn = document.getElementById("btn-pl-next");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        session.index += 1;
        if (session.index >= session.questions.length) {
          finishPlacement();
        } else {
          session.answered = false;
          session.unknown = false;
          session.selectedOption = null;
          session.wasCorrect = null;
          session.shuffledOptions = shuffle(session.questions[session.index].options || []);
          render();
        }
      });
    }
  }

  function finishPlacement() {
    session.finished = true;
    updateUpdateBanner();
    const byUnit = {};
    for (const a of session.answers) {
      const u = a.q.unit || 1;
      if (!byUnit[u]) byUnit[u] = { correct: 0, total: 0 };
      byUnit[u].total += 1;
      if (a.correct) byUnit[u].correct += 1;
    }

    const unitNums = Object.keys(byUnit).map(Number).sort((a, b) => a - b);
    let suggestedUnit = unitNums.length ? unitNums[unitNums.length - 1] : 1;
    for (const u of unitNums) {
      const ratio = byUnit[u].correct / byUnit[u].total;
      if (ratio < 0.6) {
        suggestedUnit = u;
        break;
      }
    }

    if (DATA.units && DATA.units.length) {
      const maxAvailable = Math.max(...DATA.units.map((u) => u.unit));
      suggestedUnit = Math.min(suggestedUnit, maxAvailable);
      for (const u of DATA.units) {
        if (u.unit <= suggestedUnit) unlockUnit(u.unit);
      }
    }

    const total = session.answers.length;
    const score = session.answers.filter((a) => a.correct).length;
    state.placementResult = {
      suggestedUnit: suggestedUnit,
      score: score,
      total: total,
      ts: Date.now(),
      byUnit: byUnit
    };
    saveState();
    render();
  }

  function renderPlacementSummary(root) {
    const res = state.placementResult;
    const unitObj = (DATA.units || []).find((u) => u.unit === res.suggestedUnit);
    const unitNums = Object.keys(res.byUnit).map(Number).sort((a, b) => a - b);

    root.innerHTML =
      '<div class="session-shell">' +
        '<div class="card" style="text-align:center;padding:28px 24px;">' +
          '<span class="badge badge-green">Placement complete</span>' +
          '<h1 style="margin-top:10px;">Suggested start: Unit ' + res.suggestedUnit + (unitObj ? ' — ' + escapeHtml(unitObj.title_en) : '') + '</h1>' +
          '<p>You scored <strong>' + res.score + ' / ' + res.total + '</strong>. Units 1' + (res.suggestedUnit > 1 ? ' through ' + res.suggestedUnit : '') + ' are now unlocked.</p>' +
          '<div class="btn-row" style="justify-content:center;margin-top:16px;">' +
            (unitObj ? '<button type="button" class="btn btn-primary btn-lg" id="btn-pl-start-unit">Start Unit ' + res.suggestedUnit + ' →</button>' : '') +
            '<button type="button" class="btn btn-secondary" id="btn-pl-path">View full path</button>' +
          '</div>' +
        '</div>' +
        '<div class="card" style="margin-top:16px;">' +
          '<h3>Score by unit</h3>' +
          '<table class="data-table" style="margin-top:8px;">' +
            '<thead><tr><th>Unit</th><th>Score</th></tr></thead>' +
            '<tbody>' + unitNums.map((u) => '<tr><td>Unit ' + u + '</td><td>' + res.byUnit[u].correct + ' / ' + res.byUnit[u].total + '</td></tr>').join("") + '</tbody>' +
          '</table>' +
        '</div>' +
      '</div>';

    const startBtn = document.getElementById("btn-pl-start-unit");
    if (startBtn && unitObj) {
      startBtn.addEventListener("click", () => startUnitSession(res.suggestedUnit, "unit"));
    }
    document.getElementById("btn-pl-path").addEventListener("click", () => setView("path"));
  }

  // ---------- Unit vocabulary ----------
  // Builds a read-only word/phrase list for a unit from its own items. Never touches progress.
  let vocabModalEl = null;
  let vocabReturnFocus = null;

  function vocabKey(text) {
    return normalizeText(text).replace(/[…]/g, "").replace(/\s+/g, " ").trim();
  }

  function vocabCleanEnglish(en) {
    return String(en || "")
      .replace(/\s*\((?:[^)]*=[^)]*)\)\s*$/, "")
      // Drop pronunciation hints such as "year (practise the å sound)" or "ski (sk before i is also 'sj')".
      .replace(/\s*\([^)]*(?:sound|practise|practice|before i|vowel|hv is|hj is)[^)]*\)/gi, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function vocabParseDialogue(translation) {
    const t = String(translation || "");
    if (t.indexOf("→") < 0) return null;
    const out = [];
    for (const part of t.split("→")) {
      const i = part.indexOf(" = ");
      if (i < 0) return null;
      const nb = part.slice(0, i).trim();
      const en = part.slice(i + 3).trim();
      if (!nb || !en) return null;
      out.push({ nb: nb, en: en });
    }
    return out.length ? out : null;
  }

  function vocabClozeSentence(prompt, answer) {
    const p = String(prompt || "");
    if (p.indexOf("___") < 0 || !answer) return "";
    let sent = "";
    const quoted = p.match(/'([^']*___[^']*)'/);
    if (quoted) {
      sent = quoted[1];
    } else {
      const complete = p.match(/Complete:\s*(.+?)\s*$/i);
      if (complete) sent = complete[1].replace(/\s*\([^)]*\)\s*$/, "");
    }
    if (!sent || sent.indexOf("___") < 0) return "";
    return sent.replace(/_{2,}/g, answer).replace(/\s+/g, " ").trim();
  }

  function vocabQuotedSentence(prompt, answer) {
    const ans = vocabKey(answer);
    if (!ans) return "";
    // "Which is the plural of 'et språk'?" quotes the base form, not a sentence to reuse.
    if (/\b(plural|definite|past tense|past participle|comparative|superlative)\b/i.test(String(prompt || ""))) return "";
    const re = /'([^']+)'/g;
    let m;
    while ((m = re.exec(String(prompt || "")))) {
      const q = m[1];
      if (q.indexOf("___") >= 0) continue;
      const qk = vocabKey(q);
      if (qk !== ans && qk.split(" ").length > 1 && (" " + qk + " ").indexOf(" " + ans + " ") >= 0) return q.trim();
    }
    return "";
  }

  function getUnitVocabulary(unitObj) {
    const items = (unitObj && unitObj.items) || [];
    const byKey = new Map();
    const order = [];

    function add(nb, en, note, fromCard) {
      nb = String(nb || "").trim();
      en = vocabCleanEnglish(en);
      if (!nb || !en) return;
      if (/^[\d\s.,]+$/.test(nb)) return;
      const key = vocabKey(nb);
      if (!key) return;
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, { nb: nb, en: en, note: String(note || "").trim(), fromCard: !!fromCard });
        order.push(key);
        return;
      }
      // Prefer the card's wording when the same Norwegian appears as a card too.
      if (fromCard && !existing.fromCard) {
        existing.nb = nb;
        existing.en = en;
        existing.note = String(note || "").trim() || existing.note;
        existing.fromCard = true;
      } else if (!existing.note && note) {
        existing.note = String(note).trim();
      }
    }

    for (const item of items) {
      const isCard = item.type === "card";
      const answer = String(item.answer_nb || "").trim();
      const translation = String(item.translation_en || "").trim();
      const note = String(item.note || "").trim();

      if (isCard) {
        add(answer, translation || item.prompt_en, note, true);
        continue;
      }

      const dialogue = vocabParseDialogue(translation);
      if (dialogue) {
        for (const pair of dialogue) {
          const isAnswer = vocabKey(pair.nb) === vocabKey(answer);
          add(pair.nb, pair.en, isAnswer ? note : "", false);
        }
        continue;
      }

      // Answer given in English digits, e.g. "Which number is 'åtte'?" -> 8.
      if (/^[\d\s.,]+$/.test(answer)) {
        const q = String(item.prompt_en || "").match(/'([^']+)'/);
        if (q) add(q[1], answer, note, false);
        continue;
      }

      // "Which article goes with 'hus'?" -> answer "et", translation "a house (et hus)".
      if (/which article goes with/i.test(item.prompt_en || "")) {
        const m = translation.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
        if (m) {
          add(m[2], m[1], note, false);
          continue;
        }
      }

      const filled = vocabClozeSentence(item.prompt_en, answer) || vocabQuotedSentence(item.prompt_en, answer);
      if (filled) {
        add(filled, translation, note, false);
        continue;
      }

      let en = translation;
      if (!en) {
        const p = String(item.prompt_en || "").trim();
        if (p && !/^(listen\b|which\b|how do you say|complete:|what\b)/i.test(p)) en = p;
      }
      // A "translation" identical to the Norwegian word (e.g. "ski") is not English.
      if (en && vocabKey(en) === vocabKey(answer) && !translation.match(/\s/)) {
        const cardSame = items.find((c) => c.type === "card" && vocabKey(c.answer_nb) === vocabKey(answer));
        en = cardSame ? cardSame.prompt_en : "";
      }
      add(answer, en, note, false);
    }

    return order.map((k) => byKey.get(k));
  }

  function ensureVocabModal() {
    if (vocabModalEl) return vocabModalEl;
    const el = document.createElement("div");
    el.id = "vocab-modal";
    el.className = "vocab-overlay hidden";
    el.innerHTML =
      '<div class="vocab-dialog" role="dialog" aria-modal="true" aria-labelledby="vocab-title">' +
        '<div class="vocab-head">' +
          '<div>' +
            '<h2 id="vocab-title" class="vocab-title"></h2>' +
            '<p id="vocab-subtitle" class="vocab-subtitle"></p>' +
          '</div>' +
          '<button type="button" class="btn-icon vocab-close" id="vocab-close" aria-label="Close vocabulary">✕</button>' +
        '</div>' +
        '<div class="vocab-list" id="vocab-list"></div>' +
      '</div>';
    document.body.appendChild(el);
    el.addEventListener("click", (e) => {
      if (e.target === el) closeVocabModal();
      const play = e.target.closest && e.target.closest("[data-vocab-speak]");
      if (play) speak(play.getAttribute("data-vocab-speak"));
    });
    el.querySelector("#vocab-close").addEventListener("click", closeVocabModal);
    vocabModalEl = el;
    return el;
  }

  function isVocabModalOpen() {
    return !!vocabModalEl && !vocabModalEl.classList.contains("hidden");
  }

  function openVocabModal(unitNum, trigger) {
    const unitObj = (DATA.units || []).find((u) => u.unit === unitNum);
    if (!unitObj) return;
    const el = ensureVocabModal();
    const rows = getUnitVocabulary(unitObj);
    el.querySelector("#vocab-title").textContent = "Unit " + unitObj.unit + " vocabulary — " + (unitObj.title_en || "");
    el.querySelector("#vocab-subtitle").textContent =
      rows.length + (rows.length === 1 ? " word or phrase" : " words and phrases") +
      (unitObj.title_nb ? " · " + unitObj.title_nb : "") + " · tap ▶ to listen";
    let html = "";
    if (!rows.length) {
      html = '<p class="vocab-empty">No vocabulary found for this unit.</p>';
    }
    rows.forEach((r, idx) => {
      html +=
        '<div class="vocab-row">' +
          '<button type="button" class="vocab-play" data-vocab-speak="' + escapeHtml(r.nb) + '" aria-label="Listen: ' + escapeHtml(r.nb) + '" title="Listen">▶</button>' +
          '<div class="vocab-text">' +
            '<div class="vocab-nb" lang="nb">' + escapeHtml(r.nb) + '</div>' +
            '<div class="vocab-en">' + escapeHtml(r.en) + '</div>' +
            (r.note ? '<div class="vocab-note">' + escapeHtml(r.note) + '</div>' : '') +
          '</div>' +
        '</div>';
    });
    el.querySelector("#vocab-list").innerHTML = html;
    el.querySelector("#vocab-list").scrollTop = 0;
    vocabReturnFocus = trigger || document.activeElement;
    el.classList.remove("hidden");
    document.body.classList.add("vocab-open");
    el.querySelector("#vocab-close").focus();
  }

  function closeVocabModal() {
    if (!isVocabModalOpen()) return;
    vocabModalEl.classList.add("hidden");
    document.body.classList.remove("vocab-open");
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    if (vocabReturnFocus && document.contains(vocabReturnFocus) && vocabReturnFocus.focus) {
      try { vocabReturnFocus.focus(); } catch (e) {}
    }
    vocabReturnFocus = null;
  }

  // ---------- Keyboard Shortcuts ----------
  document.addEventListener("keydown", (e) => {
    // While the vocabulary list is open, only Esc is handled (it closes the list).
    if (isVocabModalOpen()) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeVocabModal();
      }
      return;
    }
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    // Keys pressed on the update banner's own buttons must not drive the exercise.
    if (e.target && e.target.closest && e.target.closest("#update-banner")) return;
    if (currentView !== "session" && currentView !== "placement") return;
    if (!session || session.finished) return;

    const key = e.key.toLowerCase();
    if (key === "r") {
      const playBtn = document.getElementById("btn-play-audio");
      if (playBtn) playBtn.click();
    } else if (key === "enter") {
      const nextBtn = document.getElementById("btn-next-item") || document.getElementById("btn-pl-next");
      const revealBtn = document.getElementById("btn-reveal");
      const checkOrder = document.getElementById("btn-check-order");
      const goodBtn = document.querySelector('[data-grade="good"]');
      if (nextBtn) nextBtn.click();
      else if (revealBtn) revealBtn.click();
      else if (checkOrder && !checkOrder.disabled) checkOrder.click();
      else if (goodBtn) goodBtn.click();
    } else if (["1", "2", "3", "4"].includes(key)) {
      const idx = Number(key) - 1;
      const gradeBtns = document.querySelectorAll("[data-grade]");
      if (gradeBtns.length && idx < gradeBtns.length) {
        gradeBtns[idx].click();
        return;
      }
      const optBtns = document.querySelectorAll(".option-btn:not(:disabled)");
      if (optBtns.length && idx < optBtns.length) {
        optBtns[idx].click();
      }
    }
  });

  // ---------- Top-level Event Wiring ----------
  document.getElementById("nav-brand").addEventListener("click", () => setView("home"));
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.getAttribute("data-view")));
  });

  const dismissBanner = document.getElementById("dismiss-voice-banner");
  if (dismissBanner) {
    dismissBanner.addEventListener("click", () => {
      state.settings.voiceBannerDismissed = true;
      saveState();
      document.getElementById("voice-banner").classList.add("hidden");
    });
  }

  updateNavHighlight();
  render();

  // ---------- Update-available banner ----------
  // The build id is embedded at build time; app/version.json carries the id of the latest build.
  const BUILD_VERSION = (DATA.meta && DATA.meta.buildVersion) || "";
  const LIVE_APP_BASE = "https://ca-piedade.github.io/fem-minutter/app/";
  const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;
  const UPDATE_FIRST_CHECK_DELAY_MS = 10 * 1000;
  const IS_FILE_PROTOCOL = window.location.protocol === "file:";
  let availableUpdateVersion = null;
  let dismissedUpdateVersion = null;

  function exerciseInProgress() {
    return (currentView === "session" || currentView === "placement") && !!session && !session.finished;
  }

  function updateUpdateBanner() {
    const banner = document.getElementById("update-banner");
    if (!banner) return;
    const show = !!availableUpdateVersion &&
      availableUpdateVersion !== dismissedUpdateVersion &&
      !exerciseInProgress();
    if (show) {
      const refreshBtn = document.getElementById("update-banner-refresh");
      const downloadLink = document.getElementById("update-banner-download");
      if (refreshBtn) refreshBtn.classList.toggle("hidden", IS_FILE_PROTOCOL);
      if (downloadLink) downloadLink.classList.toggle("hidden", !IS_FILE_PROTOCOL);
    }
    banner.classList.toggle("hidden", !show);
  }

  function versionJsonUrl() {
    if (IS_FILE_PROTOCOL) return LIVE_APP_BASE + "version.json";
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      return new URL("version.json", window.location.href).href;
    }
    return null;
  }

  async function checkForUpdate() {
    if (!BUILD_VERSION || typeof fetch !== "function") return;
    if (window.navigator && window.navigator.onLine === false) return;
    const base = versionJsonUrl();
    if (!base) return;
    try {
      const res = await fetch(base + "?t=" + Date.now(), { cache: "no-store" });
      if (!res || !res.ok) return;
      const info = await res.json();
      const latest = info && typeof info.version === "string" ? info.version.trim() : "";
      if (!latest) return;
      availableUpdateVersion = latest !== BUILD_VERSION ? latest : null;
      updateUpdateBanner();
    } catch (e) {
      // Offline, blocked or opened without network access: stay silent.
    }
  }

  function refreshToLatestVersion() {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("v", availableUpdateVersion || String(Date.now()));
      window.location.replace(url.href);
    } catch (e) {
      window.location.reload();
    }
  }

  function initUpdateChecker() {
    const refreshBtn = document.getElementById("update-banner-refresh");
    if (refreshBtn) refreshBtn.addEventListener("click", refreshToLatestVersion);
    const dismissBtn = document.getElementById("update-banner-dismiss");
    if (dismissBtn) {
      dismissBtn.addEventListener("click", () => {
        dismissedUpdateVersion = availableUpdateVersion;
        updateUpdateBanner();
      });
    }
    if (!BUILD_VERSION) return;
    setTimeout(checkForUpdate, UPDATE_FIRST_CHECK_DELAY_MS);
    setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") checkForUpdate();
    });
  }

  initUpdateChecker();
})();
