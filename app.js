(() => {
  'use strict';

  const STORAGE_KEY = 'routine_app_v1';
  const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];

  const DEFAULT_DATA = {
    routines: {
      morning: [
        { id: 'm1', text: 'ベッドを整える' },
        { id: 'm2', text: 'スキンケア・髭剃り' },
        { id: 'm3', text: 'コップ1杯の水を飲む' }
      ],
      night: [
        { id: 'n1', text: 'お風呂・スキンケア' },
        { id: 'n2', text: '明日の準備をする' },
        { id: 'n3', text: '歯磨きをして早めに寝る' }
      ]
    },
    // Keyed by 'YYYY-MM-DD'
    // { morningChecked: string[], nightChecked: string[], morningDone: boolean, nightDone: boolean }
    records: {},
    // Keyed by badgeId: { text: string, claimed: boolean }
    rewards: {}
  };

  // ==================== STATE ====================
  let data = loadData();
  let currentView = 'routine'; // 'routine' | 'calendar' | 'rewards'
  let currentPeriod = getInitialPeriod(); // 'morning' | 'night'
  let editMode = false;
  let editingItemId = null;
  let editingRewardBadgeId = null;

  const today = new Date();
  let calYear = today.getFullYear();
  let calMonth = today.getMonth(); // 0-indexed
  let selectedDateKey = null;
  let toastTimer = null;

  // ==================== DOM ====================
  const el = {
    todayDateLabel: document.getElementById('today-date-label'),
    btnEditMode: document.getElementById('btn-edit-mode'),
    tabMorning: document.getElementById('tab-morning'),
    tabNight: document.getElementById('tab-night'),
    badgeMorningDone: document.getElementById('badge-morning-done'),
    badgeNightDone: document.getElementById('badge-night-done'),
    progressCard: document.getElementById('progress-card'),
    progressTitle: document.getElementById('progress-title'),
    progressCount: document.getElementById('progress-count'),
    periodStreakPill: document.getElementById('period-streak-pill'),
    progressStatusPill: document.getElementById('progress-status-pill'),
    progressBarWrap: document.getElementById('progress-bar-wrap'),
    progressFill: document.getElementById('progress-fill'),
    completionMessage: document.getElementById('completion-message'),
    routineList: document.getElementById('routine-list'),
    emptyState: document.getElementById('empty-state'),
    btnOpenAdd: document.getElementById('btn-open-add'),

    viewRoutine: document.getElementById('view-routine'),
    viewCalendar: document.getElementById('view-calendar'),
    viewRewards: document.getElementById('view-rewards'),
    navRoutine: document.getElementById('nav-routine'),
    navCalendar: document.getElementById('nav-calendar'),
    navRewards: document.getElementById('nav-rewards'),

    badgeProgressPill: document.getElementById('badge-progress-pill'),
    rewardMonthSubtitle: document.getElementById('reward-month-subtitle'),
    rewardUnlockedCount: document.getElementById('reward-unlocked-count'),
    rewardReadyCount: document.getElementById('reward-ready-count'),
    badgeList: document.getElementById('badge-list'),

    rewardModal: document.getElementById('reward-modal'),
    rewardModalTitle: document.getElementById('reward-modal-title'),
    rewardModalBadgeDesc: document.getElementById('reward-modal-badge-desc'),
    rewardForm: document.getElementById('reward-form'),
    rewardInput: document.getElementById('reward-input'),
    btnCloseRewardModal: document.getElementById('btn-close-reward-modal'),
    btnClearReward: document.getElementById('btn-clear-reward'),

    btnCalToday: document.getElementById('btn-cal-today'),
    btnPrevMonth: document.getElementById('btn-prev-month'),
    btnNextMonth: document.getElementById('btn-next-month'),
    calMonthLabel: document.getElementById('cal-month-label'),
    calendarGrid: document.getElementById('calendar-grid'),
    statMorningDays: document.getElementById('stat-morning-days'),
    statNightDays: document.getElementById('stat-night-days'),
    statBothDays: document.getElementById('stat-both-days'),
    streakMorningDays: document.getElementById('streak-morning-days'),
    streakNightDays: document.getElementById('streak-night-days'),
    streakBothDays: document.getElementById('streak-both-days'),
    streakBestLabel: document.getElementById('streak-best-label'),

    itemModal: document.getElementById('item-modal'),
    itemModalTitle: document.getElementById('item-modal-title'),
    itemForm: document.getElementById('item-form'),
    itemInput: document.getElementById('item-input'),
    btnCloseItemModal: document.getElementById('btn-close-item-modal'),
    btnCancelItem: document.getElementById('btn-cancel-item'),

    dayModal: document.getElementById('day-modal'),
    dayModalTitle: document.getElementById('day-modal-title'),
    dayMorningSub: document.getElementById('day-morning-sub'),
    dayNightSub: document.getElementById('day-night-sub'),
    btnToggleDayMorning: document.getElementById('btn-toggle-day-morning'),
    btnToggleDayNight: document.getElementById('btn-toggle-day-night'),
    btnCloseDayModal: document.getElementById('btn-close-day-modal'),

    toast: document.getElementById('toast'),
    confettiCanvas: document.getElementById('confetti-canvas')
  };

  // ==================== HELPERS ====================
  function getDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatJapaneseDate(date) {
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    const w = WEEKDAYS_JA[date.getDay()];
    return `${y}年${m}月${d}日（${w}）`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function getInitialPeriod() {
    const hour = new Date().getHours();
    return hour >= 16 || hour < 4 ? 'night' : 'morning';
  }

  function cloneDefault(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneDefault(DEFAULT_DATA);
      const parsed = JSON.parse(raw);
      const parsedRoutines = parsed && parsed.routines ? parsed.routines : {};
      return {
        routines: {
          morning: Array.isArray(parsedRoutines.morning) ? parsedRoutines.morning : cloneDefault(DEFAULT_DATA.routines.morning),
          night: Array.isArray(parsedRoutines.night) ? parsedRoutines.night : cloneDefault(DEFAULT_DATA.routines.night)
        },
        records: parsed && parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
        rewards: parsed && parsed.rewards && typeof parsed.rewards === 'object' ? parsed.rewards : {}
      };
    } catch (e) {
      return cloneDefault(DEFAULT_DATA);
    }
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      showToast('保存に失敗しました（ストレージ容量をご確認ください）');
    }
  }

  function getTodayRecord() {
    const key = getDateKey(new Date());
    if (!data.records[key]) {
      data.records[key] = {
        morningChecked: [],
        nightChecked: [],
        morningDone: false,
        nightDone: false
      };
    }
    return data.records[key];
  }

  function getCheckedKey(period) {
    return period === 'morning' ? 'morningChecked' : 'nightChecked';
  }

  function getDoneKey(period) {
    return period === 'morning' ? 'morningDone' : 'nightDone';
  }

  function syncTodayCompletion(period) {
    const items = data.routines[period];
    const rec = getTodayRecord();
    const checkedKey = getCheckedKey(period);
    const doneKey = getDoneKey(period);

    // Filter out deleted item IDs
    const validIds = new Set(items.map(i => i.id));
    rec[checkedKey] = rec[checkedKey].filter(id => validIds.has(id));

    const wasDone = rec[doneKey];
    const isNowDone = items.length > 0 && rec[checkedKey].length === items.length;
    rec[doneKey] = isNowDone;

    if (!wasDone && isNowDone) {
      const label = period === 'morning' ? '☀️ 朝のルーティン達成！' : '🌙 夜のルーティン達成！';
      showToast(`${label} カレンダーに記録しました`);
      launchConfetti(period);
      el.progressCard.classList.remove('celebrate');
      void el.progressCard.offsetWidth;
      el.progressCard.classList.add('celebrate');
    }
  }

  // ==================== STREAK CALCULATION ====================
  function isRecordDoneForType(rec, type) {
    if (!rec) return false;
    if (type === 'morning') return Boolean(rec.morningDone);
    if (type === 'night') return Boolean(rec.nightDone);
    return Boolean(rec.morningDone && rec.nightDone);
  }

  function calculateCurrentStreak(type) {
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);

    const todayRec = data.records[getDateKey(cursor)];
    if (!isRecordDoneForType(todayRec, type)) {
      // If today isn't completed yet, check from yesterday so ongoing streaks stay visible
      cursor.setDate(cursor.getDate() - 1);
    }

    let streak = 0;
    while (true) {
      const rec = data.records[getDateKey(cursor)];
      if (!isRecordDoneForType(rec, type)) break;
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function calculateBestStreak(type) {
    const doneKeys = Object.keys(data.records)
      .filter(k => isRecordDoneForType(data.records[k], type))
      .sort();
    if (doneKeys.length === 0) return 0;

    let best = 1;
    let current = 1;
    for (let i = 1; i < doneKeys.length; i++) {
      const prev = parseDateKey(doneKeys[i - 1]);
      const curr = parseDateKey(doneKeys[i]);
      const diffDays = Math.round((curr - prev) / 86400000);
      if (diffDays === 1) {
        current++;
        if (current > best) best = current;
      } else if (diffDays > 1) {
        current = 1;
      }
    }
    return best;
  }

  function calculateBestBothStreak() {
    return calculateBestStreak('both');
  }

  function getMonthKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  function calculateMonthlyBestBothStreak(year, month) {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let best = 0;
    let current = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const key = getDateKey(new Date(year, month, d));
      const rec = data.records[key];
      if (isRecordDoneForType(rec, 'both')) {
        current++;
        if (current > best) best = current;
      } else {
        current = 0;
      }
    }
    return best;
  }

  // ==================== MONTHLY REWARD CHALLENGES ====================
  function getMonthlyBadgesStatus(date = new Date()) {
    const year = date.getFullYear();
    const month = date.getMonth();
    const bestBothThisMonth = calculateMonthlyBestBothStreak(year, month);

    const defs = [
      {
        id: 'monthly_both_10',
        icon: '🔥',
        name: '10日連続達成',
        desc: '今月、朝・夜の両方を10日連続で達成',
        example: '例：好きなカフェでラテやスイーツを楽しむ',
        current: bestBothThisMonth,
        target: 10
      },
      {
        id: 'monthly_both_20',
        icon: '👑',
        name: '20日連続達成',
        desc: '今月、朝・夜の両方を20日連続で達成',
        example: '例：ちょっと贅沢な外食や映画に行く',
        current: bestBothThisMonth,
        target: 20
      },
      {
        id: 'monthly_both_30',
        icon: '💎',
        name: '30日連続達成',
        desc: '今月、朝・夜の両方を30日連続で達成',
        example: '例：ずっと欲しかった服やガジェットを買う',
        current: bestBothThisMonth,
        target: 30
      }
    ];

    return defs.map((b) => ({
      id: b.id,
      icon: b.icon,
      name: b.name,
      desc: b.desc,
      example: b.example,
      current: Math.min(b.current, b.target),
      target: b.target,
      unlocked: b.current >= b.target
    }));
  }

  function isRewardClaimedForMonth(badgeId, monthKey) {
    const rw = data.rewards[badgeId];
    if (!rw || !rw.claimedMonths) return false;
    return Boolean(rw.claimedMonths[monthKey]);
  }

  // ==================== CONFETTI ANIMATION ====================
  let confettiAnimId = null;

  function launchConfetti(period) {
    const canvas = el.confettiCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (confettiAnimId) {
      cancelAnimationFrame(confettiAnimId);
      confettiAnimId = null;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const palette = period === 'morning'
      ? ['#F59E0B', '#FBBF24', '#FB923C', '#34D399', '#F472B6', '#FFFFFF']
      : ['#6366F1', '#818CF8', '#A78BFA', '#38BDF8', '#FDE047', '#FFFFFF'];

    const particles = [];
    const count = 68;
    for (let i = 0; i < count; i++) {
      const angle = (Math.random() * Math.PI * 0.7) + Math.PI * 0.15;
      const speed = 5 + Math.random() * 8;
      particles.push({
        x: width * (0.2 + Math.random() * 0.6),
        y: height * 0.25 + (Math.random() * 40 - 20),
        vx: Math.cos(angle) * speed * (Math.random() < 0.5 ? -1 : 1) * 0.65,
        vy: -(4 + Math.random() * 7),
        size: 6 + Math.random() * 6,
        color: palette[Math.floor(Math.random() * palette.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        shape: Math.random() < 0.35 ? 'circle' : 'rect'
      });
    }

    const startTime = performance.now();
    const duration = 2200;

    function frame(now) {
      const elapsed = now - startTime;
      const progress = elapsed / duration;
      ctx.clearRect(0, 0, width, height);

      if (progress >= 1) {
        confettiAnimId = null;
        return;
      }

      const alpha = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;
      ctx.globalAlpha = alpha;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.vy += 0.26;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
        }
        ctx.restore();
      }

      ctx.globalAlpha = 1;
      confettiAnimId = requestAnimationFrame(frame);
    }

    confettiAnimId = requestAnimationFrame(frame);
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2600);
  }

  // ==================== RENDER: ROUTINE VIEW ====================
  function renderRoutineView() {
    document.body.dataset.period = currentPeriod;
    el.todayDateLabel.textContent = formatJapaneseDate(new Date());

    // Tabs
    el.tabMorning.classList.toggle('active', currentPeriod === 'morning');
    el.tabMorning.setAttribute('aria-selected', String(currentPeriod === 'morning'));
    el.tabNight.classList.toggle('active', currentPeriod === 'night');
    el.tabNight.setAttribute('aria-selected', String(currentPeriod === 'night'));

    // Edit button
    el.btnEditMode.textContent = editMode ? '完了' : '編集';
    el.btnEditMode.setAttribute('aria-pressed', String(editMode));

    const rec = getTodayRecord();
    el.badgeMorningDone.hidden = !rec.morningDone;
    el.badgeNightDone.hidden = !rec.nightDone;

    const items = data.routines[currentPeriod];
    const checkedIds = rec[getCheckedKey(currentPeriod)];
    const isDone = rec[getDoneKey(currentPeriod)];

    // Progress card
    const total = items.length;
    const doneCount = checkedIds.length;
    const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    el.progressTitle.textContent = currentPeriod === 'morning' ? '☀️ 朝の進捗' : '🌙 夜の進捗';
    el.progressCount.textContent = `${doneCount} / ${total}`;
    el.progressFill.style.width = `${percent}%`;
    el.progressBarWrap.setAttribute('aria-valuenow', String(percent));

    el.progressCard.classList.toggle('completed', isDone);
    el.progressStatusPill.textContent = isDone ? '✓ 達成済み' : `${percent}%`;
    el.completionMessage.hidden = !isDone;

    const currentStreak = calculateCurrentStreak(currentPeriod);
    el.periodStreakPill.textContent = `🔥 連続 ${currentStreak}日`;
    el.periodStreakPill.classList.toggle('active', currentStreak > 0);

    // List
    el.routineList.innerHTML = '';
    el.emptyState.hidden = total > 0;

    items.forEach((item, index) => {
      const isChecked = checkedIds.includes(item.id);
      const li = document.createElement('li');
      li.className = `routine-item${isChecked && !editMode ? ' checked' : ''}${!editMode ? ' clickable' : ''}`;

      if (!editMode) {
        li.setAttribute('role', 'checkbox');
        li.setAttribute('aria-checked', String(isChecked));
        li.tabIndex = 0;

        const circle = document.createElement('span');
        circle.className = 'check-circle';
        circle.textContent = '✓';

        const num = document.createElement('span');
        num.className = 'item-index';
        num.textContent = `${index + 1}.`;

        const text = document.createElement('span');
        text.className = 'item-text';
        text.textContent = item.text;

        li.append(circle, num, text);

        const toggle = () => toggleItemCheck(item.id);
        li.addEventListener('click', toggle);
        li.addEventListener('keydown', (e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            toggle();
          }
        });
      } else {
        const num = document.createElement('span');
        num.className = 'item-index';
        num.textContent = `${index + 1}.`;

        const text = document.createElement('span');
        text.className = 'item-text';
        text.textContent = item.text;

        const controls = document.createElement('div');
        controls.className = 'edit-controls';

        const btnUp = document.createElement('button');
        btnUp.type = 'button';
        btnUp.className = 'mini-btn';
        btnUp.textContent = '↑';
        btnUp.setAttribute('aria-label', '上へ移動');
        btnUp.disabled = index === 0;
        btnUp.addEventListener('click', () => moveItem(index, -1));

        const btnDown = document.createElement('button');
        btnDown.type = 'button';
        btnDown.className = 'mini-btn';
        btnDown.textContent = '↓';
        btnDown.setAttribute('aria-label', '下へ移動');
        btnDown.disabled = index === items.length - 1;
        btnDown.addEventListener('click', () => moveItem(index, 1));

        const btnEdit = document.createElement('button');
        btnEdit.type = 'button';
        btnEdit.className = 'mini-btn';
        btnEdit.textContent = '✎';
        btnEdit.setAttribute('aria-label', '編集');
        btnEdit.addEventListener('click', () => openItemModal(item));

        const btnDel = document.createElement('button');
        btnDel.type = 'button';
        btnDel.className = 'mini-btn danger';
        btnDel.textContent = '✕';
        btnDel.setAttribute('aria-label', '削除');
        btnDel.addEventListener('click', () => deleteItem(item.id));

        controls.append(btnUp, btnDown, btnEdit, btnDel);
        li.append(num, text, controls);
      }

      el.routineList.appendChild(li);
    });
  }

  // ==================== RENDER: CALENDAR VIEW ====================
  function renderCalendarView() {
    el.calMonthLabel.textContent = `${calYear}年${calMonth + 1}月`;

    const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const todayKey = getDateKey(new Date());

    let morningCount = 0;
    let nightCount = 0;
    let bothCount = 0;

    el.calendarGrid.innerHTML = '';

    // Leading empty cells
    for (let i = 0; i < firstDayOfWeek; i++) {
      const emptyCell = document.createElement('div');
      emptyCell.className = 'cal-cell empty';
      el.calendarGrid.appendChild(emptyCell);
    }

    // Day cells
    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(calYear, calMonth, day);
      const dayOfWeek = dateObj.getDay();
      const key = getDateKey(dateObj);
      const rec = data.records[key];
      const mDone = Boolean(rec && rec.morningDone);
      const nDone = Boolean(rec && rec.nightDone);

      if (mDone) morningCount++;
      if (nDone) nightCount++;
      if (mDone && nDone) bothCount++;

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-cell';
      if (key === todayKey) cell.classList.add('today');
      if (mDone && nDone) cell.classList.add('both-done');
      if (dayOfWeek === 0) cell.classList.add('sun');
      if (dayOfWeek === 6) cell.classList.add('sat');

      cell.setAttribute(
        'aria-label',
        `${calMonth + 1}月${day}日 朝:${mDone ? '達成' : '未達成'} 夜:${nDone ? '達成' : '未達成'}`
      );

      const numSpan = document.createElement('span');
      numSpan.className = 'cal-day-num';
      numSpan.textContent = String(day);

      const slots = document.createElement('div');
      slots.className = 'cal-slots';

      const mSlot = document.createElement('span');
      mSlot.className = `cal-slot morning${mDone ? ' done' : ''}`;
      mSlot.textContent = mDone ? '☀️' : '・';

      const nSlot = document.createElement('span');
      nSlot.className = `cal-slot night${nDone ? ' done' : ''}`;
      nSlot.textContent = nDone ? '🌙' : '・';

      slots.append(mSlot, nSlot);
      cell.append(numSpan, slots);

      cell.addEventListener('click', () => openDayModal(key));
      el.calendarGrid.appendChild(cell);
    }

    el.statMorningDays.textContent = String(morningCount);
    el.statNightDays.textContent = String(nightCount);
    el.statBothDays.textContent = String(bothCount);

    el.streakMorningDays.textContent = String(calculateCurrentStreak('morning'));
    el.streakNightDays.textContent = String(calculateCurrentStreak('night'));
    el.streakBothDays.textContent = String(calculateCurrentStreak('both'));
    el.streakBestLabel.textContent = `最高 両方 ${calculateBestBothStreak()}日`;
  }

  // ==================== RENDER: REWARDS VIEW ====================
  function renderRewardsView() {
    const now = new Date();
    const monthKey = getMonthKey(now);
    el.rewardMonthSubtitle.textContent = `${now.getFullYear()}年${now.getMonth() + 1}月のチャレンジ（毎月1日リセット）`;

    const badges = getMonthlyBadgesStatus(now);
    const unlockedCount = badges.filter(b => b.unlocked).length;
    let readyCount = 0;

    badges.forEach((b) => {
      const rw = data.rewards[b.id];
      const claimedThisMonth = isRewardClaimedForMonth(b.id, monthKey);
      if (b.unlocked && rw && rw.text && !claimedThisMonth) {
        readyCount++;
      }
    });

    el.badgeProgressPill.textContent = `🏆 ${unlockedCount} / ${badges.length}`;
    el.rewardUnlockedCount.textContent = String(unlockedCount);
    el.rewardReadyCount.textContent = String(readyCount);

    el.badgeList.innerHTML = '';
    badges.forEach((b) => {
      const rw = data.rewards[b.id] || { text: '', claimedMonths: {} };
      const hasReward = Boolean(rw.text && rw.text.trim());
      const claimedThisMonth = isRewardClaimedForMonth(b.id, monthKey);

      const card = document.createElement('article');
      card.className = `badge-card ${b.unlocked ? 'unlocked' : 'locked'}`;

      // Header row
      const head = document.createElement('div');
      head.className = 'badge-head';

      const iconWrap = document.createElement('div');
      iconWrap.className = 'badge-icon-wrap';
      iconWrap.textContent = b.icon;

      const meta = document.createElement('div');
      meta.className = 'badge-meta';

      const titleRow = document.createElement('div');
      titleRow.className = 'badge-title-row';

      const name = document.createElement('div');
      name.className = 'badge-name';
      name.textContent = b.name;

      const state = document.createElement('span');
      state.className = 'badge-state';
      state.textContent = b.unlocked ? '✓ 今月達成' : `${b.current} / ${b.target}日`;

      titleRow.append(name, state);

      const desc = document.createElement('div');
      desc.className = 'badge-desc';
      desc.textContent = b.desc;

      const barWrap = document.createElement('div');
      barWrap.className = 'badge-progress-bar';
      const barFill = document.createElement('div');
      barFill.className = 'badge-progress-fill';
      barFill.style.width = `${Math.round((b.current / b.target) * 100)}%`;
      barWrap.appendChild(barFill);

      meta.append(titleRow, desc, barWrap);
      head.append(iconWrap, meta);

      // Personal Reward Box
      const rewardBox = document.createElement('div');
      rewardBox.className = 'reward-box';

      const boxTop = document.createElement('div');
      boxTop.className = 'reward-box-top';

      const textWrap = document.createElement('div');
      textWrap.className = 'reward-text-wrap';

      const giftEmoji = document.createElement('span');
      giftEmoji.className = 'reward-gift-emoji';
      giftEmoji.textContent = '🎁';

      const rewardText = document.createElement('span');
      rewardText.className = `reward-text${hasReward ? '' : ' placeholder'}`;
      rewardText.textContent = hasReward ? rw.text : 'ご褒美が未設定です';

      textWrap.append(giftEmoji, rewardText);

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'reward-edit-btn';
      editBtn.textContent = hasReward ? '変更' : '＋ 設定';
      editBtn.addEventListener('click', () => openRewardModal(b));

      boxTop.append(textWrap, editBtn);
      rewardBox.appendChild(boxTop);

      // Claim button when badge is unlocked & reward is set
      if (b.unlocked && hasReward) {
        const claimBtn = document.createElement('button');
        claimBtn.type = 'button';
        claimBtn.className = `reward-claim-btn${claimedThisMonth ? ' claimed' : ''}`;
        claimBtn.textContent = claimedThisMonth ? '✓ 今月分を受け取り済み' : '🎁 ご褒美を受け取る！';
        claimBtn.addEventListener('click', () => toggleRewardClaim(b.id));
        rewardBox.appendChild(claimBtn);
      }

      card.append(head, rewardBox);
      el.badgeList.appendChild(card);
    });
  }

  function openRewardModal(badge) {
    editingRewardBadgeId = badge.id;
    const rw = data.rewards[badge.id];
    el.rewardModalTitle.textContent = `${badge.icon} ${badge.name} のご褒美`;
    el.rewardModalBadgeDesc.textContent = `達成条件：${badge.desc}`;
    el.rewardInput.placeholder = badge.example;
    el.rewardInput.value = rw && rw.text ? rw.text : '';
    el.rewardModal.hidden = false;
    setTimeout(() => el.rewardInput.focus(), 60);
  }

  function closeRewardModal() {
    el.rewardModal.hidden = true;
    editingRewardBadgeId = null;
    el.rewardInput.value = '';
  }

  function handleSaveReward(e) {
    e.preventDefault();
    if (!editingRewardBadgeId) return;
    const text = el.rewardInput.value.trim();
    if (!text) {
      delete data.rewards[editingRewardBadgeId];
    } else {
      const prev = data.rewards[editingRewardBadgeId];
      data.rewards[editingRewardBadgeId] = {
        text,
        claimedMonths: prev && prev.claimedMonths ? prev.claimedMonths : {}
      };
    }
    saveData();
    closeRewardModal();
    renderRewardsView();
  }

  function handleClearReward() {
    if (!editingRewardBadgeId) return;
    delete data.rewards[editingRewardBadgeId];
    saveData();
    closeRewardModal();
    renderRewardsView();
  }

  function toggleRewardClaim(badgeId) {
    const rw = data.rewards[badgeId];
    if (!rw || !rw.text) return;
    const monthKey = getMonthKey(new Date());
    if (!rw.claimedMonths) rw.claimedMonths = {};
    const nextState = !rw.claimedMonths[monthKey];
    rw.claimedMonths[monthKey] = nextState;
    saveData();
    renderRewardsView();
    if (nextState) {
      showToast(`🎁 ご褒美ゲット！「${rw.text}」`);
      launchConfetti('morning');
    }
  }

  // ==================== ACTIONS ====================
  function switchView(view) {
    currentView = view;
    const isRoutine = view === 'routine';
    const isCalendar = view === 'calendar';
    const isRewards = view === 'rewards';

    el.viewRoutine.classList.toggle('active', isRoutine);
    el.viewCalendar.classList.toggle('active', isCalendar);
    el.viewRewards.classList.toggle('active', isRewards);

    el.navRoutine.classList.toggle('active', isRoutine);
    el.navCalendar.classList.toggle('active', isCalendar);
    el.navRewards.classList.toggle('active', isRewards);
    el.navRoutine.setAttribute('aria-current', isRoutine ? 'page' : 'false');
    el.navCalendar.setAttribute('aria-current', isCalendar ? 'page' : 'false');
    el.navRewards.setAttribute('aria-current', isRewards ? 'page' : 'false');

    if (isRoutine) {
      renderRoutineView();
    } else if (isCalendar) {
      editMode = false;
      renderCalendarView();
    } else {
      editMode = false;
      renderRewardsView();
    }
  }

  function switchPeriod(period) {
    currentPeriod = period;
    renderRoutineView();
  }

  function toggleItemCheck(itemId) {
    const rec = getTodayRecord();
    const checkedKey = getCheckedKey(currentPeriod);
    const idx = rec[checkedKey].indexOf(itemId);

    if (idx === -1) {
      rec[checkedKey].push(itemId);
    } else {
      rec[checkedKey].splice(idx, 1);
    }

    syncTodayCompletion(currentPeriod);
    saveData();
    renderRoutineView();
  }

  function moveItem(index, delta) {
    const items = data.routines[currentPeriod];
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    [items[index], items[targetIndex]] = [items[targetIndex], items[index]];
    saveData();
    renderRoutineView();
  }

  function deleteItem(itemId) {
    data.routines[currentPeriod] = data.routines[currentPeriod].filter(i => i.id !== itemId);
    syncTodayCompletion(currentPeriod);
    saveData();
    renderRoutineView();
  }

  function openItemModal(item = null) {
    editingItemId = item ? item.id : null;
    const periodLabel = currentPeriod === 'morning' ? '朝' : '夜';
    el.itemModalTitle.textContent = item
      ? `${periodLabel}のルーティンを編集`
      : `${periodLabel}のルーティンを追加`;
    el.itemInput.value = item ? item.text : '';
    el.itemModal.hidden = false;
    setTimeout(() => el.itemInput.focus(), 60);
  }

  function closeItemModal() {
    el.itemModal.hidden = true;
    editingItemId = null;
    el.itemInput.value = '';
  }

  function handleSaveItem(e) {
    e.preventDefault();
    const text = el.itemInput.value.trim();
    if (!text) return;

    const items = data.routines[currentPeriod];
    if (editingItemId) {
      const target = items.find(i => i.id === editingItemId);
      if (target) target.text = text;
    } else {
      items.push({
        id: `${currentPeriod[0]}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text
      });
    }

    syncTodayCompletion(currentPeriod);
    saveData();
    closeItemModal();
    renderRoutineView();
  }

  // ==================== DAY DETAIL MODAL ====================
  function openDayModal(dateKey) {
    selectedDateKey = dateKey;
    const dateObj = parseDateKey(dateKey);
    el.dayModalTitle.textContent = formatJapaneseDate(dateObj);
    updateDayModalContent();
    el.dayModal.hidden = false;
  }

  function updateDayModalContent() {
    if (!selectedDateKey) return;
    const rec = data.records[selectedDateKey] || {
      morningChecked: [],
      nightChecked: [],
      morningDone: false,
      nightDone: false
    };

    el.dayMorningSub.textContent = rec.morningDone ? '達成済み ☀️' : '未達成';
    el.btnToggleDayMorning.textContent = rec.morningDone ? '✓ 達成済み' : '達成にする';
    el.btnToggleDayMorning.classList.toggle('done', Boolean(rec.morningDone));

    el.dayNightSub.textContent = rec.nightDone ? '達成済み 🌙' : '未達成';
    el.btnToggleDayNight.textContent = rec.nightDone ? '✓ 達成済み' : '達成にする';
    el.btnToggleDayNight.classList.toggle('done', Boolean(rec.nightDone));
  }

  function toggleDayStatus(period) {
    if (!selectedDateKey) return;
    if (!data.records[selectedDateKey]) {
      data.records[selectedDateKey] = {
        morningChecked: [],
        nightChecked: [],
        morningDone: false,
        nightDone: false
      };
    }

    const rec = data.records[selectedDateKey];
    const doneKey = getDoneKey(period);
    const checkedKey = getCheckedKey(period);
    const nextState = !rec[doneKey];
    rec[doneKey] = nextState;

    // If editing today from calendar, also sync today's checklist boxes
    if (selectedDateKey === getDateKey(new Date())) {
      rec[checkedKey] = nextState ? data.routines[period].map(i => i.id) : [];
    }

    saveData();
    updateDayModalContent();
    renderCalendarView();
  }

  function closeDayModal() {
    el.dayModal.hidden = true;
    selectedDateKey = null;
  }

  // ==================== EVENTS ====================
  el.tabMorning.addEventListener('click', () => switchPeriod('morning'));
  el.tabNight.addEventListener('click', () => switchPeriod('night'));
  el.btnEditMode.addEventListener('click', () => {
    editMode = !editMode;
    renderRoutineView();
  });
  el.btnOpenAdd.addEventListener('click', () => openItemModal(null));

  el.navRoutine.addEventListener('click', () => switchView('routine'));
  el.navCalendar.addEventListener('click', () => switchView('calendar'));
  el.navRewards.addEventListener('click', () => switchView('rewards'));

  el.btnPrevMonth.addEventListener('click', () => {
    calMonth--;
    if (calMonth < 0) {
      calMonth = 11;
      calYear--;
    }
    renderCalendarView();
  });

  el.btnNextMonth.addEventListener('click', () => {
    calMonth++;
    if (calMonth > 11) {
      calMonth = 0;
      calYear++;
    }
    renderCalendarView();
  });

  el.btnCalToday.addEventListener('click', () => {
    const now = new Date();
    calYear = now.getFullYear();
    calMonth = now.getMonth();
    renderCalendarView();
  });

  el.itemForm.addEventListener('submit', handleSaveItem);
  el.btnCloseItemModal.addEventListener('click', closeItemModal);
  el.btnCancelItem.addEventListener('click', closeItemModal);
  el.itemModal.addEventListener('click', (e) => {
    if (e.target === el.itemModal) closeItemModal();
  });

  el.btnCloseDayModal.addEventListener('click', closeDayModal);
  el.btnToggleDayMorning.addEventListener('click', () => toggleDayStatus('morning'));
  el.btnToggleDayNight.addEventListener('click', () => toggleDayStatus('night'));
  el.dayModal.addEventListener('click', (e) => {
    if (e.target === el.dayModal) closeDayModal();
  });

  el.rewardForm.addEventListener('submit', handleSaveReward);
  el.btnCloseRewardModal.addEventListener('click', closeRewardModal);
  el.btnClearReward.addEventListener('click', handleClearReward);
  el.rewardModal.addEventListener('click', (e) => {
    if (e.target === el.rewardModal) closeRewardModal();
  });

  // Auto-refresh if the date rolls over while app stays open in Safari
  let lastRenderedDate = getDateKey(new Date());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const nowKey = getDateKey(new Date());
      if (nowKey !== lastRenderedDate) {
        lastRenderedDate = nowKey;
        if (currentView === 'routine') renderRoutineView();
        else if (currentView === 'calendar') renderCalendarView();
        else renderRewardsView();
      }
    }
  });

  // Initial Render
  renderRoutineView();
})();
