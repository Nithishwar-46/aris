(function (global) {
  'use strict';

  var Storage = global.ActivityStorage;

  var MONTH_NAMES = [
    'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
    'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'
  ];

  var SHORT_MONTHS = [
    'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
    'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'
  ];

  var WEEKDAY_NAMES = [
    'SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'
  ];

  var CATEGORY_LABELS = {
    BIRTHDAY: 'BIRTHDAY',
    EXAM: 'EXAM DAY',
    IMPORTANT: 'IMPORTANT'
  };

  var state = {
    activeView: 'calendar', // 'calendar' | 'reminders'
    todayKey: toDateKey(new Date()),
    viewYear: new Date().getFullYear(),
    viewMonth: new Date().getMonth(), // 0-indexed
    selectedDate: toDateKey(new Date()),
    entries: {}, // { "YYYY-MM-DD": { date, completed, note, updatedAt } }
    events: [],  // [ { id, title, date, category, repeatYearly, createdAt } ]
    todos: [],   // [ { id, text, done, dueDate, createdAt, updatedAt } ]
    todoFilter: 'all', // 'all' | 'open' | 'selected'
    todoPreset: 'none', // 'none' | 'tomorrow' | 'selected' | 'custom'
    remFilter: 'ALL', // 'ALL' | 'EXAM' | 'BIRTHDAY' | 'IMPORTANT'
    aiOpen: false,
    aiBusy: false,
    aiHistory: [],
    saveTimer: null,
    isDirty: false,
    userTouchedRepeat: false,
    justMarkedDate: null
  };

  // DOM References
  var el = {
    syncStatusText: document.querySelector('#sync-status .sync-text'),
    navCalendarBtn: document.getElementById('nav-calendar-btn'),
    navRemindersBtn: document.getElementById('nav-reminders-btn'),
    navRemindersBadge: document.getElementById('nav-reminders-badge'),
    viewCalendar: document.getElementById('view-calendar'),
    viewReminders: document.getElementById('view-reminders'),
    backToCalendarBtn: document.getElementById('back-to-calendar-btn'),
    themeToggle: document.getElementById('theme-toggle'),
    themeLabel: document.getElementById('theme-label'),
    exportBtn: document.getElementById('export-btn'),
    importBtn: document.getElementById('import-btn'),
    importInput: document.getElementById('import-input'),
    noticeTicker: document.getElementById('notice-ticker'),
    noticeTickerTrack: document.getElementById('notice-ticker-track'),
    workspaceSlideBar: document.getElementById('workspace-slide-bar'),
    workspace: document.getElementById('workspace'),
    prevMonth: document.getElementById('prev-month'),
    nextMonth: document.getElementById('next-month'),
    todayBtn: document.getElementById('today-btn'),
    monthTitle: document.getElementById('month-title'),
    calendarGrid: document.getElementById('calendar-grid'),
    statMonth: document.getElementById('stat-month'),
    statStreak: document.getElementById('stat-streak'),
    statBest: document.getElementById('stat-best'),
    statTotal: document.getElementById('stat-total'),
    detailBody: document.getElementById('detail-body'),
    detailWeekday: document.getElementById('detail-weekday'),
    detailDate: document.getElementById('detail-date'),
    detailTodayBadge: document.getElementById('detail-today-badge'),
    toggleXBtn: document.getElementById('toggle-x-btn'),
    toggleXTitle: document.getElementById('toggle-x-title'),
    toggleXSub: document.getElementById('toggle-x-sub'),
    dayEventsBox: document.getElementById('day-events-box'),
    dayEventsList: document.getElementById('day-events-list'),
    dailyNote: document.getElementById('daily-note'),
    saveIndicator: document.getElementById('save-indicator'),
    notesMeta: document.getElementById('notes-meta'),
    clearDayBtn: document.getElementById('clear-day-btn'),
    todoSummary: document.getElementById('todo-summary'),
    todoOpenAddBtn: document.getElementById('todo-open-add-btn'),
    todoCancelAddBtn: document.getElementById('todo-cancel-add-btn'),
    todoForm: document.getElementById('todo-form'),
    todoTextInput: document.getElementById('todo-text-input'),
    todoPresets: document.getElementById('todo-presets'),
    todoDateInput: document.getElementById('todo-date-input'),
    todoFilters: document.getElementById('todo-filters'),
    todoClearDoneBtn: document.getElementById('todo-clear-done-btn'),
    todoList: document.getElementById('todo-list'),
    remStatNext: document.getElementById('rem-stat-next'),
    remOpenAddBtn: document.getElementById('rem-open-add-btn'),
    remCancelAddBtn: document.getElementById('rem-cancel-add-btn'),
    remFilterTabs: document.getElementById('rem-filter-tabs'),
    remCountAll: document.getElementById('rem-count-all'),
    remRuleHint: document.getElementById('rem-rule-hint'),
    categoryPills: document.getElementById('category-pills'),
    eventForm: document.getElementById('event-form'),
    eventTitleInput: document.getElementById('event-title-input'),
    eventCategoryInput: document.getElementById('event-category-input'),
    eventDateInput: document.getElementById('event-date-input'),
    eventRepeatInput: document.getElementById('event-repeat-input'),
    eventRepeatLabel: document.getElementById('event-repeat-label'),
    eventsList: document.getElementById('events-list'),
    eventsCountBirthday: document.getElementById('events-count-birthday'),
    eventsCountExam: document.getElementById('events-count-exam'),
    eventsCountImportant: document.getElementById('events-count-important'),
    aiFab: document.getElementById('ai-fab'),
    aiBubble: document.getElementById('ai-bubble'),
    aiBubbleTag: document.getElementById('ai-bubble-tag'),
    aiBubbleClose: document.getElementById('ai-bubble-close'),
    aiBubbleBody: document.getElementById('ai-bubble-body'),
    aiBubbleAlert: document.getElementById('ai-bubble-alert'),
    aiBubbleQuote: document.getElementById('ai-bubble-quote'),
    aiPanel: document.getElementById('ai-panel'),
    aiProviderTag: document.getElementById('ai-provider-tag'),
    aiClearBtn: document.getElementById('ai-clear-btn'),
    aiCloseBtn: document.getElementById('ai-close-btn'),
    aiMessages: document.getElementById('ai-messages'),
    aiQuickPrompts: document.getElementById('ai-quick-prompts'),
    aiForm: document.getElementById('ai-form'),
    aiInput: document.getElementById('ai-input'),
    aiSendBtn: document.getElementById('ai-send-btn')
  };

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function toDateKey(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function parseDateKey(dateKey) {
    var parts = dateKey.split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function addDays(dateKey, delta) {
    var d = parseDateKey(dateKey);
    d.setDate(d.getDate() + delta);
    return toDateKey(d);
  }

  function diffDays(fromKey, toKey) {
    var a = parseDateKey(fromKey);
    var b = parseDateKey(toKey);
    var utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    var utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  function makeValidDate(year, monthIndex, day) {
    var d = new Date(year, monthIndex, day);
    if (d.getMonth() !== monthIndex) {
      return new Date(year, monthIndex + 1, 0);
    }
    return d;
  }

  function isFutureDate(dateKey) {
    return dateKey > state.todayKey;
  }

  function getEntry(dateKey) {
    return state.entries[dateKey] || { date: dateKey, completed: false, note: '', updatedAt: null };
  }

  function getNextOccurrenceDate(evt, todayKey) {
    if (!evt.repeatYearly) {
      return evt.date;
    }
    var parts = evt.date.split('-');
    var monthIndex = Number(parts[1]) - 1;
    var day = Number(parts[2]);
    var todayObj = parseDateKey(todayKey);

    var thisYearKey = toDateKey(makeValidDate(todayObj.getFullYear(), monthIndex, day));
    if (thisYearKey >= todayKey) {
      return thisYearKey;
    }
    return toDateKey(makeValidDate(todayObj.getFullYear() + 1, monthIndex, day));
  }

  function doesEventMatchDate(evt, dateKey) {
    if (!evt.repeatYearly) {
      return evt.date === dateKey;
    }
    var target = parseDateKey(dateKey);
    var parts = evt.date.split('-');
    var monthIndex = Number(parts[1]) - 1;
    var day = Number(parts[2]);
    var occurrence = toDateKey(makeValidDate(target.getFullYear(), monthIndex, day));
    return occurrence === dateKey;
  }

  function getEventsForDate(dateKey) {
    return state.events.filter(function (evt) {
      return doesEventMatchDate(evt, dateKey);
    });
  }

  function formatCountdownLabel(daysLeft) {
    if (daysLeft === 0) return 'TODAY';
    if (daysLeft === 1) return '1 DAY LEFT';
    if (daysLeft > 1) return daysLeft + ' DAYS LEFT';
    return Math.abs(daysLeft) + (Math.abs(daysLeft) === 1 ? ' DAY AGO' : ' DAYS AGO');
  }

  function triggerAnimClass(node, className) {
    if (!node) return;
    node.classList.remove(className);
    void node.offsetWidth;
    node.classList.add(className);
  }

  function createXSvg(size) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    if (size) {
      svg.setAttribute('width', String(size));
      svg.setAttribute('height', String(size));
    }
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.75');
    svg.setAttribute('stroke-linecap', 'square');

    var l1 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l1.setAttribute('x1', '4');
    l1.setAttribute('y1', '4');
    l1.setAttribute('x2', '20');
    l1.setAttribute('y2', '20');

    var l2 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l2.setAttribute('x1', '20');
    l2.setAttribute('y1', '4');
    l2.setAttribute('x2', '4');
    l2.setAttribute('y2', '20');

    svg.appendChild(l1);
    svg.appendChild(l2);
    return svg;
  }

  function createCheckSvg() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '12');
    svg.setAttribute('height', '12');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '3');
    svg.setAttribute('stroke-linecap', 'square');

    var poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    poly.setAttribute('points', '4 12 9 17 20 6');
    svg.appendChild(poly);
    return svg;
  }

  /* Page Navigation (Calendar Page <-> Separate Birthdays & Exams Page) */
  function switchView(viewName, updateHash) {
    var target = viewName === 'reminders' ? 'reminders' : 'calendar';
    state.activeView = target;

    var showCalendar = target === 'calendar';
    el.viewCalendar.hidden = !showCalendar;
    el.viewReminders.hidden = showCalendar;

    el.viewCalendar.classList.toggle('is-active', showCalendar);
    el.viewReminders.classList.toggle('is-active', !showCalendar);
    triggerAnimClass(showCalendar ? el.viewCalendar : el.viewReminders, 'is-active');

    el.navCalendarBtn.classList.toggle('is-active', showCalendar);
    el.navRemindersBtn.classList.toggle('is-active', !showCalendar);

    if (showCalendar) {
      el.navCalendarBtn.setAttribute('aria-current', 'page');
      el.navRemindersBtn.removeAttribute('aria-current');
    } else {
      el.navRemindersBtn.setAttribute('aria-current', 'page');
      el.navCalendarBtn.removeAttribute('aria-current');
      el.eventDateInput.value = state.selectedDate;
    }

    if (updateHash !== false) {
      try {
        history.replaceState(null, '', '#' + target);
      } catch (e) {}
    }
  }

  /* Theme Management */
  function syncThemeUI() {
    var current = document.documentElement.getAttribute('data-theme') || 'light';
    el.themeLabel.textContent = current === 'dark' ? 'LIGHT' : 'DARK';
  }

  function toggleTheme() {
    var current = document.documentElement.getAttribute('data-theme') || 'light';
    var next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      global.localStorage.setItem('aris_theme', next);
    } catch (e) {}
    syncThemeUI();
  }

  function setSyncStatus(ok, detail) {
    if (!el.syncStatusText) return;
    var badge = el.syncStatusText.parentElement;
    if (ok) {
      el.syncStatusText.textContent = Storage.getAdapterName();
      if (badge) badge.title = 'Connected and syncing.';
    } else {
      el.syncStatusText.textContent = 'DB ERROR';
      if (badge) badge.title = detail || 'Database connection failed.';
    }
  }

  /* Persistence */
  async function persistDay(dateKey, completed, note) {
    var safeCompleted = isFutureDate(dateKey) ? false : Boolean(completed);
    el.saveIndicator.textContent = 'SAVING...';
    try {
      var saved = await Storage.saveDay(dateKey, { completed: safeCompleted, note: note });
      if (saved.completed || (saved.note && saved.note.trim() !== '')) {
        state.entries[dateKey] = saved;
      } else {
        delete state.entries[dateKey];
      }
      state.isDirty = false;
      el.saveIndicator.textContent = 'SAVED';
      setSyncStatus(true);
    } catch (err) {
      console.error('Save failed:', err);
      el.saveIndicator.textContent = 'SAVE ERROR';
      setSyncStatus(false, err && err.message);
    }
    renderCalendar();
    renderStats();
  }

  function flushPendingSave() {
    if (!state.isDirty) return;
    clearTimeout(state.saveTimer);
    state.saveTimer = null;
    var entry = getEntry(state.selectedDate);
    persistDay(state.selectedDate, entry.completed, el.dailyNote.value);
  }

  /* Main Calendar Page Moving Notification:
     - Birthdays: ONLY the single nearest birthday within 3 days with countdown
     - Important Days: upcoming within 2 days with countdown
  */
  function renderNoticeTicker() {
    state.todayKey = toDateKey(new Date());
    var birthdayCandidates = [];
    var importantItems = [];

    state.events.forEach(function (evt) {
      var nextDate = getNextOccurrenceDate(evt, state.todayKey);
      var daysLeft = diffDays(state.todayKey, nextDate);
      if (daysLeft < 0) return;

      var item = {
        event: evt,
        nextDate: nextDate,
        daysLeft: daysLeft
      };

      if (evt.category === 'BIRTHDAY') {
        if (daysLeft <= 3) {
          birthdayCandidates.push(item);
        }
      } else if (evt.category === 'IMPORTANT' && daysLeft <= 2) {
        importantItems.push(item);
      }
    });

    birthdayCandidates.sort(function (a, b) {
      if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
      return a.event.title.localeCompare(b.event.title);
    });

    var notifications = importantItems.slice();
    if (birthdayCandidates.length > 0) {
      notifications.push(birthdayCandidates[0]);
    }

    notifications.sort(function (a, b) {
      if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
      return a.event.title.localeCompare(b.event.title);
    });

    el.noticeTickerTrack.innerHTML = '';

    if (notifications.length === 0) {
      el.noticeTicker.hidden = true;
      return;
    }

    el.noticeTicker.hidden = false;

    function buildGroup() {
      var group = document.createElement('div');
      group.className = 'ticker-group';

      notifications.forEach(function (item) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ticker-item';
        btn.setAttribute('data-date', item.nextDate);

        var countSpan = document.createElement('span');
        countSpan.className = 'ticker-countdown';
        countSpan.textContent = formatCountdownLabel(item.daysLeft);

        var catSpan = document.createElement('span');
        catSpan.className = 'ticker-cat';
        catSpan.textContent = CATEGORY_LABELS[item.event.category] || item.event.category;

        var titleSpan = document.createElement('span');
        titleSpan.className = 'ticker-title';
        titleSpan.textContent = item.event.title + ' · ' + item.nextDate;

        var sep = document.createElement('span');
        sep.className = 'ticker-sep';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '///';

        btn.appendChild(countSpan);
        btn.appendChild(catSpan);
        btn.appendChild(titleSpan);
        group.appendChild(btn);
        group.appendChild(sep);
      });

      return group;
    }

    var primaryGroup = buildGroup();
    var duplicateGroup = primaryGroup.cloneNode(true);
    duplicateGroup.setAttribute('aria-hidden', 'true');
    el.noticeTickerTrack.appendChild(primaryGroup);
    el.noticeTickerTrack.appendChild(duplicateGroup);
  }

  function createEventListItem(item, isAlert) {
    var evt = item.event;
    var li = document.createElement('li');
    li.className = 'event-item' + (isAlert ? ' is-alert' : '');

    var mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'event-item-main';
    mainBtn.setAttribute('data-date', item.nextDate);
    mainBtn.title = 'Open ' + item.nextDate + ' on Calendar';

    var top = document.createElement('div');
    top.className = 'event-item-top';

    var tag = document.createElement('span');
    tag.className = 'day-event-tag';
    tag.textContent = CATEGORY_LABELS[evt.category] || evt.category;

    var title = document.createElement('span');
    title.className = 'event-item-title';
    title.textContent = evt.title;

    top.appendChild(tag);
    top.appendChild(title);

    var meta = document.createElement('div');
    meta.className = 'event-item-meta';
    meta.textContent = item.nextDate + (evt.repeatYearly ? ' · YEARLY' : '');

    mainBtn.appendChild(top);
    mainBtn.appendChild(meta);

    var badge = document.createElement('span');
    badge.className = 'event-countdown' + (isAlert ? ' is-soon' : '');
    badge.textContent = formatCountdownLabel(item.daysLeft);

    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'event-delete-btn';
    delBtn.setAttribute('data-delete-id', evt.id);
    delBtn.setAttribute('aria-label', 'Delete ' + evt.title);
    delBtn.title = 'Delete';
    delBtn.textContent = 'DEL';

    li.appendChild(mainBtn);
    li.appendChild(badge);
    li.appendChild(delBtn);
    return li;
  }

  /* Calendar Rendering */
  function renderCalendar(monthDirection) {
    state.todayKey = toDateKey(new Date());
    el.monthTitle.textContent = MONTH_NAMES[state.viewMonth] + ' ' + state.viewYear;
    el.calendarGrid.innerHTML = '';

    var firstOfMonth = new Date(state.viewYear, state.viewMonth, 1);
    var lastOfMonth = new Date(state.viewYear, state.viewMonth + 1, 0);

    var startOffset = (firstOfMonth.getDay() + 6) % 7;
    var totalDaysInMonth = lastOfMonth.getDate();
    var totalCells = Math.ceil((startOffset + totalDaysInMonth) / 7) * 7;

    var gridStartDate = new Date(state.viewYear, state.viewMonth, 1 - startOffset);
    var fragment = document.createDocumentFragment();

    for (var i = 0; i < totalCells; i++) {
      var cellDate = new Date(
        gridStartDate.getFullYear(),
        gridStartDate.getMonth(),
        gridStartDate.getDate() + i
      );
      var dateKey = toDateKey(cellDate);
      var isOutside = cellDate.getMonth() !== state.viewMonth;
      var future = isFutureDate(dateKey);
      var entry = getEntry(dateKey);
      var isCompleted = entry.completed && !future;
      var hasNote = Boolean(entry.note && entry.note.trim().length > 0);
      var dayEvents = getEventsForDate(dateKey);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'day-cell';
      if (isOutside) btn.classList.add('is-outside');
      if (future) btn.classList.add('is-future');
      if (dateKey === state.todayKey) btn.classList.add('is-today');
      if (dateKey === state.selectedDate) btn.classList.add('is-selected');
      if (isCompleted) btn.classList.add('is-completed');
      if (isCompleted && state.justMarkedDate === dateKey) {
        btn.classList.add('is-just-marked');
      }

      btn.setAttribute('data-date', dateKey);
      btn.setAttribute('role', 'gridcell');

      var ariaParts = [dateKey];
      if (future) {
        ariaParts.push('upcoming day (locked for X)');
      } else {
        ariaParts.push(isCompleted ? 'successful day (marked X)' : 'empty');
      }
      if (hasNote) ariaParts.push('has note');
      if (dayEvents.length > 0) {
        ariaParts.push(dayEvents.map(function (ev) { return ev.title; }).join(', '));
      }
      btn.setAttribute('aria-label', ariaParts.join(', '));
      btn.setAttribute('aria-selected', dateKey === state.selectedDate ? 'true' : 'false');

      if (dayEvents.length > 0) {
        btn.title = dayEvents.map(function (ev) {
          return (CATEGORY_LABELS[ev.category] || ev.category) + ': ' + ev.title;
        }).join(' | ');
      }

      var topRow = document.createElement('div');
      topRow.className = 'day-cell-top';

      var num = document.createElement('span');
      num.className = 'day-number';
      num.textContent = String(cellDate.getDate());
      topRow.appendChild(num);

      if (hasNote || dayEvents.length > 0) {
        var indicators = document.createElement('span');
        indicators.className = 'day-indicators';

        if (dayEvents.length > 0) {
          var evMark = document.createElement('span');
          evMark.className = 'day-event-mark';
          indicators.appendChild(evMark);
        }

        if (hasNote) {
          var dot = document.createElement('span');
          dot.className = 'day-note-dot';
          dot.title = 'Has daily note';
          indicators.appendChild(dot);
        }

        topRow.appendChild(indicators);
      }

      btn.appendChild(topRow);

      if (isCompleted) {
        var mark = document.createElement('span');
        mark.className = 'day-x-mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.appendChild(createXSvg());
        btn.appendChild(mark);
      }

      fragment.appendChild(btn);
    }

    el.calendarGrid.appendChild(fragment);
    state.justMarkedDate = null;

    if (monthDirection === 'next') {
      el.calendarGrid.classList.remove('anim-prev');
      triggerAnimClass(el.calendarGrid, 'anim-next');
    } else if (monthDirection === 'prev') {
      el.calendarGrid.classList.remove('anim-next');
      triggerAnimClass(el.calendarGrid, 'anim-prev');
    }
  }

  /* Detail Panel Rendering */
  function renderDetailPanel(animateSwitch) {
    state.todayKey = toDateKey(new Date());
    var dateKey = state.selectedDate;
    var dateObj = parseDateKey(dateKey);
    var future = isFutureDate(dateKey);
    var entry = getEntry(dateKey);
    var isCompleted = entry.completed && !future;

    el.detailWeekday.textContent = WEEKDAY_NAMES[dateObj.getDay()];
    el.detailDate.textContent =
      SHORT_MONTHS[dateObj.getMonth()] + ' ' + pad2(dateObj.getDate()) + ', ' + dateObj.getFullYear();

    el.detailTodayBadge.hidden = dateKey !== state.todayKey;

    if (future) {
      el.toggleXBtn.disabled = true;
      el.toggleXBtn.setAttribute('aria-pressed', 'false');
      el.toggleXTitle.textContent = 'UPCOMING DAY — LOCKED';
      el.toggleXSub.textContent = 'Cannot put an X mark on future dates';
    } else {
      el.toggleXBtn.disabled = false;
      el.toggleXBtn.setAttribute('aria-pressed', isCompleted ? 'true' : 'false');
      if (isCompleted) {
        el.toggleXTitle.textContent = 'SUCCESSFUL DAY [X]';
        el.toggleXSub.textContent = 'Marked complete — click to leave empty';
      } else {
        el.toggleXTitle.textContent = 'MARK AS SUCCESSFUL';
        el.toggleXSub.textContent = 'Currently empty — nothing recorded';
      }
    }

    var dayEvents = getEventsForDate(dateKey);
    el.dayEventsList.innerHTML = '';
    if (dayEvents.length > 0) {
      el.dayEventsBox.hidden = false;
      dayEvents.forEach(function (ev) {
        var li = document.createElement('li');
        li.className = 'day-event-row';

        var left = document.createElement('div');
        var tag = document.createElement('span');
        tag.className = 'day-event-tag';
        tag.textContent = CATEGORY_LABELS[ev.category] || ev.category;
        var title = document.createElement('span');
        title.textContent = ev.title;
        left.appendChild(tag);
        left.appendChild(title);

        var right = document.createElement('span');
        right.className = 'event-item-meta';
        var daysLeft = diffDays(state.todayKey, dateKey);
        right.textContent = formatCountdownLabel(daysLeft);

        li.appendChild(left);
        li.appendChild(right);
        el.dayEventsList.appendChild(li);
      });
    } else {
      el.dayEventsBox.hidden = true;
    }

    el.dailyNote.value = entry.note || '';
    updateNoteMeta(el.dailyNote.value);
    el.saveIndicator.textContent = 'SAVED';
    el.eventDateInput.value = dateKey;
    if (state.todoPreset === 'selected') {
      el.todoDateInput.value = dateKey;
    }

    if (animateSwitch) {
      triggerAnimClass(el.detailBody, 'anim-switch');
    }
  }

  function updateNoteMeta(text) {
    var len = text.length;
    el.notesMeta.textContent = len + (len === 1 ? ' char' : ' chars');
  }

  /* Mobile Horizontal Swipe / Slide Workspace */
  function setActiveSlideIndicator(index) {
    if (!el.workspaceSlideBar) return;
    var btns = el.workspaceSlideBar.querySelectorAll('.slide-switch-btn');
    btns.forEach(function (btn, idx) {
      var active = idx === index;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function slideToWorkspacePanel(index) {
    if (!el.workspace) return;
    var panels = el.workspace.children;
    if (!panels || !panels[index]) return;
    var targetLeft = panels[index].offsetLeft - panels[0].offsetLeft;
    el.workspace.scrollTo({
      left: targetLeft,
      behavior: 'smooth'
    });
    setActiveSlideIndicator(index);
  }

  /* Minimal Reminders Page: Unified Tabbed List + On-Demand Add Form */
  function setReminderFilter(filterName, slideDirection) {
    state.remFilter = filterName;
    var tabs = el.remFilterTabs.querySelectorAll('.rem-filter-tab');
    tabs.forEach(function (tab) {
      var active = tab.getAttribute('data-rem-filter') === filterName;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    if (filterName === 'EXAM') {
      el.remRuleHint.textContent = 'Auto-deleted after exam day passes';
    } else if (filterName === 'BIRTHDAY') {
      el.remRuleHint.textContent = 'Always saved · Nearest reminded 3d before on Calendar';
    } else if (filterName === 'IMPORTANT') {
      el.remRuleHint.textContent = 'Reminded 2 days before on Calendar';
    } else {
      el.remRuleHint.textContent = 'Sorted by soonest · Exams auto-clear after date';
    }

    renderEventsPage();

    if (slideDirection === 'next') {
      el.eventsList.classList.remove('anim-prev');
      triggerAnimClass(el.eventsList, 'anim-next');
    } else if (slideDirection === 'prev') {
      el.eventsList.classList.remove('anim-next');
      triggerAnimClass(el.eventsList, 'anim-prev');
    }
  }

  function openReminderForm() {
    if (state.remFilter === 'EXAM' || state.remFilter === 'BIRTHDAY' || state.remFilter === 'IMPORTANT') {
      selectCategoryPill(state.remFilter);
    }
    el.eventDateInput.value = state.selectedDate;
    el.eventForm.hidden = false;
    el.remOpenAddBtn.hidden = true;
    el.remOpenAddBtn.setAttribute('aria-expanded', 'true');
    el.eventTitleInput.focus();
  }

  function closeReminderForm() {
    el.eventForm.hidden = true;
    el.remOpenAddBtn.hidden = false;
    el.remOpenAddBtn.setAttribute('aria-expanded', 'false');
    el.eventTitleInput.value = '';
  }

  function renderEventsPage() {
    state.todayKey = toDateKey(new Date());
    var counts = {
      BIRTHDAY: 0,
      EXAM: 0,
      IMPORTANT: 0
    };
    var nearestDays = null;
    var items = [];

    state.events.forEach(function (evt) {
      var nextDate = getNextOccurrenceDate(evt, state.todayKey);
      var daysLeft = diffDays(state.todayKey, nextDate);
      if (daysLeft >= 0 && (nearestDays === null || daysLeft < nearestDays)) {
        nearestDays = daysLeft;
      }

      if (counts[evt.category] !== undefined) {
        counts[evt.category] += 1;
      } else {
        counts.IMPORTANT += 1;
      }

      if (state.remFilter === 'ALL' || evt.category === state.remFilter) {
        items.push({
          event: evt,
          nextDate: nextDate,
          daysLeft: daysLeft
        });
      }
    });

    items.sort(function (a, b) {
      var aUpcoming = a.daysLeft >= 0;
      var bUpcoming = b.daysLeft >= 0;
      if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
      if (aUpcoming) return a.daysLeft - b.daysLeft;
      return b.daysLeft - a.daysLeft;
    });

    el.eventsList.innerHTML = '';
    if (items.length === 0) {
      var emptyLi = document.createElement('li');
      emptyLi.className = 'recent-empty';
      if (state.remFilter === 'EXAM') {
        emptyLi.textContent = 'No upcoming exam days.';
      } else if (state.remFilter === 'BIRTHDAY') {
        emptyLi.textContent = 'No birthdays saved yet.';
      } else if (state.remFilter === 'IMPORTANT') {
        emptyLi.textContent = 'No important days saved yet.';
      } else {
        emptyLi.textContent = 'No dates saved yet. Click + ADD to create one.';
      }
      el.eventsList.appendChild(emptyLi);
    } else {
      var fragment = document.createDocumentFragment();
      items.forEach(function (item) {
        var evt = item.event;
        var isAlert =
          item.daysLeft >= 0 &&
          (evt.category === 'EXAM' ||
            (evt.category === 'BIRTHDAY' && item.daysLeft <= 3) ||
            (evt.category === 'IMPORTANT' && item.daysLeft <= 2));
        fragment.appendChild(createEventListItem(item, isAlert));
      });
      el.eventsList.appendChild(fragment);
    }

    el.remCountAll.textContent = String(state.events.length);
    el.eventsCountExam.textContent = String(counts.EXAM);
    el.eventsCountBirthday.textContent = String(counts.BIRTHDAY);
    el.eventsCountImportant.textContent = String(counts.IMPORTANT);
    el.remStatNext.textContent =
      nearestDays === null ? '—' : (nearestDays === 0 ? 'TODAY' : nearestDays + 'D');

    var totalCount = state.events.length;
    el.navRemindersBadge.textContent = String(totalCount);
    el.navRemindersBadge.hidden = totalCount === 0;
  }

  /* Statistics */
  function renderStats() {
    state.todayKey = toDateKey(new Date());
    var monthPrefix = state.viewYear + '-' + pad2(state.viewMonth + 1) + '-';
    var monthCount = 0;
    var totalCount = 0;
    var completedKeys = [];

    Object.keys(state.entries).forEach(function (key) {
      if (isFutureDate(key)) return;
      var entry = state.entries[key];
      if (entry && entry.completed) {
        totalCount += 1;
        completedKeys.push(key);
        if (key.indexOf(monthPrefix) === 0) {
          monthCount += 1;
        }
      }
    });

    completedKeys.sort();

    var bestStreak = 0;
    var running = 0;
    var prevKey = null;

    completedKeys.forEach(function (key) {
      if (prevKey && addDays(prevKey, 1) === key) {
        running += 1;
      } else {
        running = 1;
      }
      if (running > bestStreak) {
        bestStreak = running;
      }
      prevKey = key;
    });

    var currentStreak = 0;
    var cursor = null;
    if (getEntry(state.todayKey).completed) {
      cursor = state.todayKey;
    } else {
      var yesterdayKey = addDays(state.todayKey, -1);
      if (getEntry(yesterdayKey).completed) {
        cursor = yesterdayKey;
      }
    }

    while (cursor && getEntry(cursor).completed) {
      currentStreak += 1;
      cursor = addDays(cursor, -1);
    }

    el.statMonth.textContent = String(monthCount);
    el.statStreak.textContent = String(currentStreak);
    el.statBest.textContent = String(bestStreak);
    el.statTotal.textContent = String(totalCount);
  }

  /* Separate To-Do Notes Rendering & Actions */
  function syncTodoPresetUI(preset) {
    state.todayKey = toDateKey(new Date());
    state.todoPreset = preset;

    if (preset === 'none') {
      el.todoDateInput.value = '';
    } else if (preset === 'tomorrow') {
      el.todoDateInput.value = addDays(state.todayKey, 1);
    } else if (preset === 'selected') {
      el.todoDateInput.value = state.selectedDate;
    }

    var chips = el.todoPresets.querySelectorAll('.todo-chip');
    chips.forEach(function (chip) {
      chip.classList.toggle('is-active', chip.getAttribute('data-todo-preset') === preset);
    });
  }

  function setTodoFilter(filterName) {
    state.todoFilter = filterName;
    var buttons = el.todoFilters.querySelectorAll('.todo-filter-btn');
    buttons.forEach(function (btn) {
      var active = btn.getAttribute('data-todo-filter') === filterName;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    renderTodos();
  }

  function formatTodoDateTag(dueDate) {
    var daysLeft = diffDays(state.todayKey, dueDate);
    if (daysLeft === 0) return { label: 'TODAY · ' + dueDate, soon: true };
    if (daysLeft === 1) return { label: 'TOMORROW · ' + dueDate, soon: true };
    if (daysLeft < 0) return { label: 'OVERDUE · ' + dueDate, soon: true };
    return { label: dueDate, soon: false };
  }

  function renderTodos() {
    state.todayKey = toDateKey(new Date());
    var openCount = 0;
    var doneCount = 0;

    state.todos.forEach(function (todo) {
      if (todo.done) doneCount += 1;
      else openCount += 1;
    });

    el.todoSummary.textContent =
      openCount + ' OPEN' + (doneCount > 0 ? ' · ' + doneCount + ' DONE' : '');
    el.todoClearDoneBtn.hidden = doneCount === 0;

    var filtered = state.todos.filter(function (todo) {
      if (state.todoFilter === 'open') return !todo.done;
      if (state.todoFilter === 'selected') return todo.dueDate === state.selectedDate;
      return true;
    });

    filtered.sort(function (a, b) {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate < b.dueDate ? -1 : 1;
      }
      if (Boolean(a.dueDate) !== Boolean(b.dueDate)) {
        return a.dueDate ? -1 : 1;
      }
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    el.todoList.innerHTML = '';

    if (filtered.length === 0) {
      var emptyLi = document.createElement('li');
      emptyLi.className = 'recent-empty';
      if (state.todoFilter === 'selected') {
        emptyLi.textContent = 'No to-dos scheduled for ' + state.selectedDate + '.';
      } else if (state.todoFilter === 'open') {
        emptyLi.textContent = 'All to-dos are completed.';
      } else {
        emptyLi.textContent = 'No to-dos yet. Add one for tomorrow or anytime.';
      }
      el.todoList.appendChild(emptyLi);
      return;
    }

    var fragment = document.createDocumentFragment();
    filtered.forEach(function (todo) {
      var li = document.createElement('li');
      li.className = 'todo-item';
      if (todo.done) li.classList.add('is-done');
      if (todo.dueDate && todo.dueDate === state.selectedDate) {
        li.classList.add('is-selected-date');
      }

      var checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.className = 'todo-check-btn';
      checkBtn.setAttribute('data-todo-toggle', todo.id);
      checkBtn.setAttribute('aria-pressed', todo.done ? 'true' : 'false');
      checkBtn.setAttribute('aria-label', (todo.done ? 'Unmark ' : 'Complete ') + todo.text);
      if (todo.done) {
        checkBtn.appendChild(createCheckSvg());
      }

      var body = document.createElement('div');
      body.className = 'todo-item-body';

      var textEl = document.createElement('div');
      textEl.className = 'todo-item-text';
      textEl.textContent = todo.text;
      body.appendChild(textEl);

      if (todo.dueDate) {
        var meta = document.createElement('div');
        meta.className = 'todo-item-meta';
        var tagInfo = formatTodoDateTag(todo.dueDate);
        var dateBtn = document.createElement('button');
        dateBtn.type = 'button';
        dateBtn.className = 'todo-date-badge' + (tagInfo.soon && !todo.done ? ' is-soon' : '');
        dateBtn.setAttribute('data-todo-date', todo.dueDate);
        dateBtn.title = 'Jump to ' + todo.dueDate;
        dateBtn.textContent = tagInfo.label;
        meta.appendChild(dateBtn);
        body.appendChild(meta);
      }

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'todo-delete-btn';
      delBtn.setAttribute('data-todo-delete', todo.id);
      delBtn.setAttribute('aria-label', 'Delete to-do: ' + todo.text);
      delBtn.title = 'Delete to-do';
      delBtn.textContent = 'DEL';

      li.appendChild(checkBtn);
      li.appendChild(body);
      li.appendChild(delBtn);
      fragment.appendChild(li);
    });

    el.todoList.appendChild(fragment);
  }

  function openTodoForm() {
    el.todoForm.hidden = false;
    el.todoOpenAddBtn.hidden = true;
    el.todoOpenAddBtn.setAttribute('aria-expanded', 'true');
    el.todoTextInput.focus();
  }

  function closeTodoForm() {
    el.todoForm.hidden = true;
    el.todoOpenAddBtn.hidden = false;
    el.todoOpenAddBtn.setAttribute('aria-expanded', 'false');
    el.todoTextInput.value = '';
  }

  async function handleAddTodo(e) {
    e.preventDefault();
    var text = el.todoTextInput.value.trim();
    if (!text) return;

    var dueDate = el.todoDateInput.value || '';
    try {
      var saved = await Storage.saveTodo({
        text: text,
        done: false,
        dueDate: dueDate
      });
      state.todos.unshift(saved);
      closeTodoForm();
      renderTodos();
      setSyncStatus(true);
    } catch (err) {
      console.error('Failed to save to-do:', err);
      setSyncStatus(false, err && err.message);
      global.alert('Could not save to-do: ' + (err && err.message ? err.message : 'Server error'));
    }
  }

  async function handleToggleTodo(todoId) {
    var idx = state.todos.findIndex(function (item) { return item.id === todoId; });
    if (idx < 0) return;

    var current = state.todos[idx];
    var nextTodo = Object.assign({}, current, {
      done: !current.done,
      updatedAt: new Date().toISOString()
    });
    state.todos[idx] = nextTodo;
    renderTodos();

    try {
      var saved = await Storage.saveTodo(nextTodo);
      state.todos[idx] = saved;
      setSyncStatus(true);
    } catch (err) {
      state.todos[idx] = current;
      renderTodos();
      console.error('Failed to update to-do:', err);
      setSyncStatus(false, err && err.message);
    }
  }

  async function handleDeleteTodo(todoId) {
    try {
      await Storage.deleteTodo(todoId);
      state.todos = state.todos.filter(function (item) { return item.id !== todoId; });
      renderTodos();
      setSyncStatus(true);
    } catch (err) {
      console.error('Failed to delete to-do:', err);
      setSyncStatus(false, err && err.message);
    }
  }

  async function handleClearDoneTodos() {
    try {
      await Storage.clearCompletedTodos();
      state.todos = state.todos.filter(function (item) { return !item.done; });
      renderTodos();
      setSyncStatus(true);
    } catch (err) {
      console.error('Failed to clear completed to-dos:', err);
      setSyncStatus(false, err && err.message);
    }
  }

  /* Selection & Actions */
  function selectDate(dateKey, syncMonth) {
    if (dateKey === state.selectedDate && !syncMonth) return;
    flushPendingSave();
    state.selectedDate = dateKey;
    if (syncMonth) {
      var d = parseDateKey(dateKey);
      state.viewYear = d.getFullYear();
      state.viewMonth = d.getMonth();
    }
    renderCalendar();
    renderStats();
    renderDetailPanel(true);
    renderTodos();
  }

  function toggleDateCompletion(dateKey) {
    state.todayKey = toDateKey(new Date());
    if (isFutureDate(dateKey)) {
      return;
    }

    flushPendingSave();
    var entry = getEntry(dateKey);
    var nextCompleted = !entry.completed;
    var note = dateKey === state.selectedDate ? el.dailyNote.value : entry.note;

    if (nextCompleted) {
      state.justMarkedDate = dateKey;
    }

    if (nextCompleted || (note && note.trim() !== '')) {
      state.entries[dateKey] = {
        date: dateKey,
        completed: nextCompleted,
        note: note,
        updatedAt: new Date().toISOString()
      };
    } else {
      delete state.entries[dateKey];
    }

    if (dateKey === state.selectedDate) {
      renderDetailPanel(false);
    }
    renderCalendar();
    renderStats();

    persistDay(dateKey, nextCompleted, note);
  }

  function shiftMonth(delta) {
    var d = new Date(state.viewYear, state.viewMonth + delta, 1);
    state.viewYear = d.getFullYear();
    state.viewMonth = d.getMonth();
    renderCalendar(delta > 0 ? 'next' : 'prev');
    renderStats();
  }

  /* Auto-delete exam days once their date has passed; birthdays always remain saved */
  async function cleanupExpiredExams() {
    state.todayKey = toDateKey(new Date());
    var expired = state.events.filter(function (evt) {
      return evt.category === 'EXAM' && evt.date < state.todayKey;
    });
    if (expired.length === 0) return;

    await Promise.all(expired.map(function (evt) {
      return Storage.deleteEvent(evt.id).catch(function (err) {
        console.error('Failed to auto-delete expired exam:', err);
      });
    }));

    var expiredIds = {};
    expired.forEach(function (evt) { expiredIds[evt.id] = true; });
    state.events = state.events.filter(function (evt) {
      return !expiredIds[evt.id];
    });
  }

  function selectCategoryPill(category) {
    el.eventCategoryInput.value = category;
    var pills = el.categoryPills.querySelectorAll('.cat-pill');
    pills.forEach(function (pill) {
      var active = pill.getAttribute('data-category') === category;
      pill.classList.toggle('is-active', active);
      pill.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    syncDefaultRepeat();
  }

  async function handleAddEvent(e) {
    e.preventDefault();
    state.todayKey = toDateKey(new Date());
    var title = el.eventTitleInput.value.trim();
    var date = el.eventDateInput.value;
    var category = el.eventCategoryInput.value;
    var repeatYearly = category === 'EXAM' ? false : el.eventRepeatInput.checked;

    if (!title || !date) return;

    try {
      var saved = await Storage.saveEvent({
        title: title,
        date: date,
        category: category,
        repeatYearly: repeatYearly
      });
      state.events.push(saved);
      await cleanupExpiredExams();
      closeReminderForm();
      state.userTouchedRepeat = false;
      syncDefaultRepeat();
      renderNoticeTicker();
      renderEventsPage();
      renderCalendar();
      renderDetailPanel(false);
      setSyncStatus(true);
    } catch (err) {
      console.error('Failed to save event:', err);
      setSyncStatus(false, err && err.message);
      global.alert('Could not save reminder: ' + (err && err.message ? err.message : 'Server error'));
    }
  }

  async function handleDeleteEvent(eventId) {
    try {
      await Storage.deleteEvent(eventId);
      state.events = state.events.filter(function (evt) { return evt.id !== eventId; });
      renderNoticeTicker();
      renderEventsPage();
      renderCalendar();
      renderDetailPanel(false);
      setSyncStatus(true);
    } catch (err) {
      console.error('Failed to delete event:', err);
      setSyncStatus(false, err && err.message);
      global.alert('Could not delete reminder: ' + (err && err.message ? err.message : 'Server error'));
    }
  }

  function syncDefaultRepeat() {
    var category = el.eventCategoryInput.value;
    if (category === 'EXAM') {
      el.eventRepeatInput.checked = false;
      el.eventRepeatInput.disabled = true;
      el.eventRepeatLabel.classList.add('is-disabled');
      return;
    }

    el.eventRepeatInput.disabled = false;
    el.eventRepeatLabel.classList.remove('is-disabled');
    if (!state.userTouchedRepeat) {
      el.eventRepeatInput.checked = category === 'BIRTHDAY';
    }
  }

  function exportJsonBackup() {
    flushPendingSave();
    var payload = {
      exportedAt: new Date().toISOString(),
      days: state.entries,
      events: state.events,
      todos: state.todos
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'aris-backup-' + state.todayKey + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleImportFile(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      var text = await file.text();
      var parsed = JSON.parse(text);
      await Storage.importAll(parsed);
      state.entries = await Storage.getAllDays();
      state.events = await Storage.getAllEvents();
      state.todos = await Storage.getAllTodos();
      await cleanupExpiredExams();
      renderNoticeTicker();
      renderEventsPage();
      renderCalendar();
      renderStats();
      renderDetailPanel(false);
      renderTodos();
      el.saveIndicator.textContent = 'IMPORTED';
      setSyncStatus(true);
    } catch (err) {
      console.error('Import failed:', err);
      el.saveIndicator.textContent = 'IMPORT ERROR';
      setSyncStatus(false, err && err.message);
    } finally {
      event.target.value = '';
    }
  }

  /* Event Bindings */
  function bindEvents() {
    el.navCalendarBtn.addEventListener('click', function () {
      switchView('calendar');
    });

    el.navRemindersBtn.addEventListener('click', function () {
      switchView('reminders');
    });

    el.backToCalendarBtn.addEventListener('click', function () {
      switchView('calendar');
    });

    el.themeToggle.addEventListener('click', toggleTheme);

    el.prevMonth.addEventListener('click', function () {
      shiftMonth(-1);
    });

    el.nextMonth.addEventListener('click', function () {
      shiftMonth(1);
    });

    el.todayBtn.addEventListener('click', function () {
      state.todayKey = toDateKey(new Date());
      selectDate(state.todayKey, true);
    });

    el.noticeTickerTrack.addEventListener('click', function (e) {
      var btn = e.target.closest('.ticker-item');
      if (!btn) return;
      selectDate(btn.getAttribute('data-date'), true);
    });

    el.calendarGrid.addEventListener('click', function (e) {
      var cell = e.target.closest('.day-cell');
      if (!cell) return;
      var dateKey = cell.getAttribute('data-date');
      var clickedDate = parseDateKey(dateKey);
      var needsMonthSync =
        clickedDate.getFullYear() !== state.viewYear ||
        clickedDate.getMonth() !== state.viewMonth;
      selectDate(dateKey, needsMonthSync);
    });

    el.calendarGrid.addEventListener('dblclick', function (e) {
      var cell = e.target.closest('.day-cell');
      if (!cell) return;
      var dateKey = cell.getAttribute('data-date');
      toggleDateCompletion(dateKey);
    });

    el.toggleXBtn.addEventListener('click', function () {
      toggleDateCompletion(state.selectedDate);
    });

    el.dailyNote.addEventListener('input', function () {
      var text = el.dailyNote.value;
      updateNoteMeta(text);
      state.isDirty = true;
      el.saveIndicator.textContent = 'UNSAVED...';

      clearTimeout(state.saveTimer);
      var targetDate = state.selectedDate;
      state.saveTimer = setTimeout(function () {
        var entry = getEntry(targetDate);
        persistDay(targetDate, entry.completed, el.dailyNote.value);
      }, 350);
    });

    el.clearDayBtn.addEventListener('click', function () {
      clearTimeout(state.saveTimer);
      state.isDirty = false;
      el.dailyNote.value = '';
      updateNoteMeta('');
      persistDay(state.selectedDate, false, '').then(function () {
        renderDetailPanel(false);
      });
    });

    el.todoOpenAddBtn.addEventListener('click', openTodoForm);
    el.todoCancelAddBtn.addEventListener('click', closeTodoForm);
    el.todoForm.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeTodoForm();
      }
    });
    el.todoForm.addEventListener('submit', handleAddTodo);

    el.todoPresets.addEventListener('click', function (e) {
      var chip = e.target.closest('.todo-chip');
      if (!chip) return;
      syncTodoPresetUI(chip.getAttribute('data-todo-preset'));
    });

    el.todoDateInput.addEventListener('change', function () {
      if (!el.todoDateInput.value) {
        syncTodoPresetUI('none');
      } else {
        syncTodoPresetUI('custom');
      }
    });

    el.todoFilters.addEventListener('click', function (e) {
      var btn = e.target.closest('.todo-filter-btn');
      if (!btn) return;
      setTodoFilter(btn.getAttribute('data-todo-filter'));
    });

    el.todoClearDoneBtn.addEventListener('click', handleClearDoneTodos);

    el.todoList.addEventListener('click', function (e) {
      var toggleBtn = e.target.closest('[data-todo-toggle]');
      if (toggleBtn) {
        handleToggleTodo(toggleBtn.getAttribute('data-todo-toggle'));
        return;
      }
      var delBtn = e.target.closest('[data-todo-delete]');
      if (delBtn) {
        handleDeleteTodo(delBtn.getAttribute('data-todo-delete'));
        return;
      }
      var dateBadge = e.target.closest('[data-todo-date]');
      if (dateBadge) {
        selectDate(dateBadge.getAttribute('data-todo-date'), true);
        if (global.innerWidth <= 960) {
          slideToWorkspacePanel(0);
        }
      }
    });

    if (el.workspaceSlideBar && el.workspace) {
      el.workspaceSlideBar.addEventListener('click', function (e) {
        var btn = e.target.closest('.slide-switch-btn');
        if (!btn) return;
        slideToWorkspacePanel(Number(btn.getAttribute('data-slide-index')) || 0);
      });

      var slideScrollRaf = null;
      el.workspace.addEventListener('scroll', function () {
        if (slideScrollRaf) return;
        slideScrollRaf = global.requestAnimationFrame(function () {
          slideScrollRaf = null;
          var panels = el.workspace.children;
          if (!panels || panels.length < 2) return;
          var panel1Offset = panels[1].offsetLeft - panels[0].offsetLeft;
          var midpoint = el.workspace.scrollLeft + el.workspace.clientWidth * 0.5;
          var activeIdx = midpoint >= panel1Offset ? 1 : 0;
          setActiveSlideIndicator(activeIdx);
        });
      }, { passive: true });
    }

    // Touch swipe left/right between Reminders filter tabs on mobile
    var remTouchStartX = 0;
    var remTouchStartY = 0;
    var remOrder = ['ALL', 'EXAM', 'BIRTHDAY', 'IMPORTANT'];
    el.viewReminders.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      if (e.target.closest('.rem-filter-tabs')) return;
      remTouchStartX = e.touches[0].clientX;
      remTouchStartY = e.touches[0].clientY;
    }, { passive: true });

    el.viewReminders.addEventListener('touchend', function (e) {
      if (!remTouchStartX || !e.changedTouches || e.changedTouches.length !== 1) return;
      var dx = e.changedTouches[0].clientX - remTouchStartX;
      var dy = e.changedTouches[0].clientY - remTouchStartY;
      remTouchStartX = 0;
      remTouchStartY = 0;

      if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      var currIdx = remOrder.indexOf(state.remFilter);
      if (currIdx < 0) currIdx = 0;
      var nextIdx = dx < 0 ? Math.min(currIdx + 1, remOrder.length - 1) : Math.max(currIdx - 1, 0);
      if (nextIdx !== currIdx) {
        setReminderFilter(remOrder[nextIdx], dx < 0 ? 'next' : 'prev');
      }
    }, { passive: true });

    el.remOpenAddBtn.addEventListener('click', openReminderForm);
    el.remCancelAddBtn.addEventListener('click', closeReminderForm);
    el.eventForm.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeReminderForm();
      }
    });

    el.remFilterTabs.addEventListener('click', function (e) {
      var tab = e.target.closest('.rem-filter-tab');
      if (!tab) return;
      setReminderFilter(tab.getAttribute('data-rem-filter'));
    });

    el.categoryPills.addEventListener('click', function (e) {
      var pill = e.target.closest('.cat-pill');
      if (!pill) return;
      selectCategoryPill(pill.getAttribute('data-category'));
    });

    el.eventRepeatInput.addEventListener('change', function () {
      state.userTouchedRepeat = true;
    });
    el.eventForm.addEventListener('submit', handleAddEvent);

    el.eventsList.addEventListener('click', function (e) {
      var delBtn = e.target.closest('.event-delete-btn');
      if (delBtn) {
        handleDeleteEvent(delBtn.getAttribute('data-delete-id'));
        return;
      }
      var mainBtn = e.target.closest('.event-item-main');
      if (mainBtn) {
        switchView('calendar');
        selectDate(mainBtn.getAttribute('data-date'), true);
        if (global.innerWidth <= 960) {
          slideToWorkspacePanel(0);
        }
      }
    });

    el.exportBtn.addEventListener('click', exportJsonBackup);
    el.importBtn.addEventListener('click', function () {
      el.importInput.click();
    });
    el.importInput.addEventListener('change', handleImportFile);

    // Keyboard shortcuts on Calendar view
    document.addEventListener('keydown', function (e) {
      if (state.activeView !== 'calendar') return;

      var activeTag = document.activeElement && document.activeElement.tagName;
      if (activeTag === 'TEXTAREA' || activeTag === 'INPUT' || activeTag === 'SELECT') return;

      if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        toggleDateCompletion(state.selectedDate);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectDate(addDays(state.selectedDate, -1), true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectDate(addDays(state.selectedDate, 1), true);
      }
    });

    global.addEventListener('hashchange', function () {
      var h = (global.location.hash || '').replace('#', '');
      if (h === 'reminders' || h === 'calendar') {
        switchView(h, false);
      }
    });

    global.addEventListener('beforeunload', flushPendingSave);

    /* Floating Draggable AI Chatbot + Pop-Up Bubble Bindings */
    if (el.aiFab && el.aiPanel) {
      var dragStartX = 0;
      var dragStartY = 0;
      var dragOrigLeft = 0;
      var dragOrigTop = 0;
      var isPointerDown = false;
      var hasDragged = false;
      var suppressNextFabClick = false;

      el.aiFab.addEventListener('pointerdown', function (e) {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        var rect = el.aiFab.getBoundingClientRect();
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        dragOrigLeft = rect.left;
        dragOrigTop = rect.top;
        isPointerDown = true;
        hasDragged = false;
        try {
          el.aiFab.setPointerCapture(e.pointerId);
        } catch (err) {}
      });

      el.aiFab.addEventListener('pointermove', function (e) {
        if (!isPointerDown) return;
        var dx = e.clientX - dragStartX;
        var dy = e.clientY - dragStartY;
        if (!hasDragged && Math.hypot(dx, dy) > 6) {
          hasDragged = true;
          el.aiFab.classList.add('is-dragging');
        }
        if (hasDragged) {
          applyAiFabPosition(dragOrigLeft + dx, dragOrigTop + dy);
          if (el.aiBubble && !el.aiBubble.hidden) {
            positionAiBubble();
          }
        }
      });

      function endFabDrag(e) {
        if (!isPointerDown) return;
        isPointerDown = false;
        el.aiFab.classList.remove('is-dragging');
        try {
          el.aiFab.releasePointerCapture(e.pointerId);
        } catch (err) {}
        if (hasDragged) {
          suppressNextFabClick = true;
          var rect = el.aiFab.getBoundingClientRect();
          saveAiFabPosition(rect.left, rect.top);
        }
      }

      el.aiFab.addEventListener('pointerup', endFabDrag);
      el.aiFab.addEventListener('pointercancel', endFabDrag);

      el.aiFab.addEventListener('click', function () {
        if (suppressNextFabClick) {
          suppressNextFabClick = false;
          return;
        }
        toggleAiPanel();
      });

      if (el.aiBubbleBody) {
        el.aiBubbleBody.addEventListener('click', function () {
          hideAiBubble();
          openAiPanel();
        });
      }
      if (el.aiBubbleClose) {
        el.aiBubbleClose.addEventListener('click', function (e) {
          e.stopPropagation();
          hideAiBubble();
        });
      }

      global.addEventListener('resize', function () {
        if (el.aiFab.style.left && el.aiFab.style.top) {
          applyAiFabPosition(parseFloat(el.aiFab.style.left), parseFloat(el.aiFab.style.top));
        }
        if (el.aiBubble && !el.aiBubble.hidden) {
          positionAiBubble();
        }
      });

      el.aiCloseBtn.addEventListener('click', closeAiPanel);
      el.aiClearBtn.addEventListener('click', clearAiChat);
      el.aiForm.addEventListener('submit', handleAiSubmit);

      el.aiQuickPrompts.addEventListener('click', function (e) {
        var chip = e.target.closest('.ai-quick-chip');
        if (!chip) return;
        var promptText = chip.getAttribute('data-ai-prompt') || '';
        if (!promptText) return;
        if (promptText.slice(-2) === ': ') {
          el.aiInput.value = promptText;
          el.aiInput.focus();
          return;
        }
        sendAiPrompt(promptText);
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && state.aiOpen) {
          closeAiPanel();
        }
      });
    }
  }

  /* Fiery Daily Quotes & Pop-Up Yell Bubble + Draggable FAB */
  var DAILY_QUOTES = [
    '"Nobody is coming to save your schedule. DO THE WORK."',
    '"Stop negotiating with your excuses and finish what you started!"',
    '"Discipline beats motivation every single morning. MOVE!"',
    '"You don\'t get an X on the calendar by staring at it!"',
    '"Comfort is a trap. Knock out the hardest task FIRST."',
    '"One hour of locked-in focus beats six hours of fake busyness."',
    '"Your future self is watching right now. Don\'t embarrass them!"',
    '"Quit scrolling. Finish one real task before you breathe."',
    '"Deadlines don\'t care how tired you feel. LOCK IN!"',
    '"Small daily X marks build an unstoppable streak. EARN IT."',
    '"If it\'s on your list, it means you promised yourself. DELIVER!"',
    '"Less talking, more crossing off. ATTACK THE LIST."',
    '"Every skipped day makes tomorrow twice as heavy. DO IT TODAY."',
    '"Focus for 25 minutes straight — NO PHONE, NO MERCY!"',
    '"Stop waiting for the mood. Action creates the mood!"',
    '"You wanted results? Then pay the effort tax TODAY."',
    '"Amateurs wait for inspiration. Pros show up and execute."',
    '"Half-done doesn\'t count. Finish it cleanly!"',
    '"Today\'s discipline is tomorrow\'s freedom. GET MOVING!"',
    '"Don\'t break the chain. Put that X on the board!"',
    '"Procrastination is just borrowing stress from tomorrow."',
    '"Cut the noise. Pick ONE task and crush it in 15 minutes!"',
    '"Tired? Good. Do it anyway and watch yourself get stronger."',
    '"Stop planning forever — EXECUTE THE FIRST STEP NOW!"'
  ];

  var AI_FAB_POS_KEY = 'aris_ai_fab_pos';
  var aiYellOffset = 0;

  function getDailyQuote(dateKey, offset) {
    var hash = 0;
    for (var i = 0; i < dateKey.length; i++) {
      hash = (hash * 31 + dateKey.charCodeAt(i)) % 100000;
    }
    var idx = (hash + (offset || 0)) % DAILY_QUOTES.length;
    return DAILY_QUOTES[idx];
  }

  function clampAiFabPosition(left, top) {
    var fabW = el.aiFab.offsetWidth || 54;
    var fabH = el.aiFab.offsetHeight || 54;
    var maxLeft = Math.max(10, (global.innerWidth || 360) - fabW - 10);
    var maxTop = Math.max(10, (global.innerHeight || 640) - fabH - 10);
    return {
      left: Math.min(Math.max(10, left), maxLeft),
      top: Math.min(Math.max(10, top), maxTop)
    };
  }

  function applyAiFabPosition(left, top) {
    var pos = clampAiFabPosition(left, top);
    el.aiFab.style.left = Math.round(pos.left) + 'px';
    el.aiFab.style.top = Math.round(pos.top) + 'px';
    el.aiFab.style.right = 'auto';
    el.aiFab.style.bottom = 'auto';
  }

  function saveAiFabPosition(left, top) {
    try {
      global.localStorage.setItem(AI_FAB_POS_KEY, JSON.stringify({
        left: Math.round(left),
        top: Math.round(top)
      }));
    } catch (e) {}
  }

  function restoreAiFabPosition() {
    if (!el.aiFab) return;
    try {
      var raw = global.localStorage.getItem(AI_FAB_POS_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.left === 'number' && typeof parsed.top === 'number') {
        applyAiFabPosition(parsed.left, parsed.top);
      }
    } catch (e) {}
  }

  function positionAiBubble() {
    if (!el.aiBubble || !el.aiFab) return;
    var fabRect = el.aiFab.getBoundingClientRect();
    var vw = global.innerWidth || 360;
    var vh = global.innerHeight || 640;
    var bubbleW = el.aiBubble.offsetWidth || 268;
    var bubbleH = el.aiBubble.offsetHeight || 110;

    var left;
    if (fabRect.left + fabRect.width * 0.5 > vw * 0.5) {
      left = fabRect.right - bubbleW;
    } else {
      left = fabRect.left;
    }
    left = Math.min(Math.max(10, left), Math.max(10, vw - bubbleW - 10));

    var top = fabRect.top - bubbleH - 10;
    if (top < 10) {
      top = fabRect.bottom + 10;
    }
    top = Math.min(Math.max(10, top), Math.max(10, vh - bubbleH - 10));

    el.aiBubble.style.left = Math.round(left) + 'px';
    el.aiBubble.style.top = Math.round(top) + 'px';
  }

  function buildAiYell() {
    state.todayKey = toDateKey(new Date());
    var tomorrowKey = addDays(state.todayKey, 1);

    var overdue = [];
    var dueToday = [];
    var dueTomorrow = [];
    var openGeneral = [];

    state.todos.forEach(function (t) {
      if (t.done) return;
      if (t.dueDate) {
        if (t.dueDate < state.todayKey) overdue.push(t);
        else if (t.dueDate === state.todayKey) dueToday.push(t);
        else if (t.dueDate === tomorrowKey) dueTomorrow.push(t);
        else openGeneral.push(t);
      } else {
        openGeneral.push(t);
      }
    });

    var soonExams = state.events
      .filter(function (ev) {
        return ev.category === 'EXAM' && diffDays(state.todayKey, ev.date) >= 0 && diffDays(state.todayKey, ev.date) <= 7;
      })
      .sort(function (a, b) {
        return a.date < b.date ? -1 : 1;
      });

    var todayDone = Boolean(getEntry(state.todayKey).completed);

    if (overdue.length > 0) {
      return overdue.length + ' OVERDUE TASK' + (overdue.length > 1 ? 'S' : '') + ' STILL SITTING THERE! DO "' + overdue[0].text + '" RIGHT NOW!';
    }
    if (soonExams.length > 0) {
      var dLeft = diffDays(state.todayKey, soonExams[0].date);
      return (dLeft === 0 ? 'EXAM IS TODAY: ' : 'EXAM IN ' + dLeft + 'D: ') + soonExams[0].title.toUpperCase() + '! PUT THE EXCUSES AWAY AND STUDY!';
    }
    if (dueToday.length > 0) {
      return dueToday.length + ' TASK' + (dueToday.length > 1 ? 'S' : '') + ' DUE TODAY! MOVE — START WITH "' + dueToday[0].text + '"!';
    }
    if (!todayDone) {
      return 'TODAY ISN\'T MARKED [X] YET! GET TO WORK AND EARN YOUR X!';
    }
    if (dueTomorrow.length > 0) {
      return dueTomorrow.length + ' TASK' + (dueTomorrow.length > 1 ? 'S' : '') + ' LINED UP FOR TOMORROW: "' + dueTomorrow[0].text + '". PREPARE NOW!';
    }
    if (openGeneral.length > 0) {
      return openGeneral.length + ' OPEN TO-DO' + (openGeneral.length > 1 ? 'S' : '') + ' WAITING! KNOCK OUT "' + openGeneral[0].text + '"!';
    }
    return 'ALL CLEAR?! DON\'T GET LAZY — TAP HERE AND PLAN TOMORROW!';
  }

  function showAiBubble(rotateQuote) {
    if (!el.aiBubble || state.aiOpen) return;
    if (rotateQuote) {
      aiYellOffset += 1;
    }
    state.todayKey = toDateKey(new Date());
    el.aiBubbleAlert.textContent = buildAiYell();
    el.aiBubbleQuote.textContent = getDailyQuote(state.todayKey, aiYellOffset);
    el.aiBubble.hidden = false;
    triggerAnimClass(el.aiBubble, 'is-pop');
    positionAiBubble();
  }

  function hideAiBubble() {
    if (!el.aiBubble) return;
    el.aiBubble.hidden = true;
  }

  /* AI Chatbot Functions */
  function openAiPanel() {
    hideAiBubble();
    state.aiOpen = true;
    el.aiPanel.hidden = false;
    document.body.classList.add('ai-chat-open');
    el.aiFab.setAttribute('aria-expanded', 'true');
    el.aiInput.focus();
    el.aiMessages.scrollTop = el.aiMessages.scrollHeight;
  }

  function closeAiPanel() {
    state.aiOpen = false;
    el.aiPanel.hidden = true;
    document.body.classList.remove('ai-chat-open');
    el.aiFab.setAttribute('aria-expanded', 'false');
  }

  function toggleAiPanel() {
    if (state.aiOpen) {
      closeAiPanel();
    } else {
      openAiPanel();
    }
  }

  function appendAiMessage(role, text, appliedActions, isError) {
    var wrap = document.createElement('div');
    wrap.className = 'ai-msg ' + (role === 'user' ? 'is-user' : 'is-bot') + (isError ? ' is-error' : '');

    var bubble = document.createElement('div');
    bubble.className = 'ai-msg-bubble';
    bubble.textContent = text;
    wrap.appendChild(bubble);

    if (Array.isArray(appliedActions) && appliedActions.length > 0) {
      var list = document.createElement('div');
      list.className = 'ai-actions-list';
      appliedActions.forEach(function (label) {
        var chip = document.createElement('span');
        chip.className = 'ai-action-chip';
        chip.textContent = label;
        list.appendChild(chip);
      });
      wrap.appendChild(list);
    }

    el.aiMessages.appendChild(wrap);
    el.aiMessages.scrollTop = el.aiMessages.scrollHeight;
    return wrap;
  }

  function clearAiChat() {
    state.aiHistory = [];
    el.aiMessages.innerHTML = '';
    appendAiMessage(
      'bot',
      'WHAT ARE YOU WAITING FOR?! Drop your tasks, exams, or tomorrow\'s plan right here and I\'ll lock them in. NO EXCUSES!'
    );
  }

  async function refreshAllDataFromStorage() {
    var results = await Promise.all([
      Storage.getAllDays(),
      Storage.getAllEvents(),
      Storage.getAllTodos()
    ]);
    state.entries = results[0] || {};
    state.events = results[1] || [];
    state.todos = results[2] || [];
    await cleanupExpiredExams();

    renderNoticeTicker();
    renderEventsPage();
    renderCalendar();
    renderStats();
    renderDetailPanel(false);
    renderTodos();
    restoreAiFabPosition();

    global.setTimeout(function () {
      showAiBubble(false);
    }, 1000);

    global.setInterval(function () {
      if (!document.hidden && !state.aiOpen) {
        showAiBubble(true);
      }
    }, 150000);
  }

  async function sendAiPrompt(message) {
    var trimmed = (message || '').trim();
    if (!trimmed || state.aiBusy) return;

    flushPendingSave();
    state.todayKey = toDateKey(new Date());
    appendAiMessage('user', trimmed);
    el.aiInput.value = '';

    state.aiBusy = true;
    el.aiSendBtn.disabled = true;
    el.aiInput.disabled = true;
    var pendingNode = appendAiMessage('bot', 'Thinking...');

    try {
      var res = await Storage.askAI({
        message: trimmed,
        todayKey: state.todayKey,
        selectedDate: state.selectedDate,
        history: state.aiHistory
      });

      pendingNode.remove();
      var replyText = (res && res.reply) || 'Done.';
      var applied = (res && Array.isArray(res.applied)) ? res.applied : [];
      appendAiMessage('bot', replyText, applied, false);

      if (res && res.provider && el.aiProviderTag) {
        el.aiProviderTag.textContent = String(res.provider).toUpperCase().slice(0, 18);
      }

      state.aiHistory.push({ role: 'user', text: trimmed });
      state.aiHistory.push({ role: 'model', text: replyText });
      if (state.aiHistory.length > 16) {
        state.aiHistory = state.aiHistory.slice(-16);
      }

      if (res && res.changed) {
        await refreshAllDataFromStorage();
      }
      setSyncStatus(true);
    } catch (err) {
      pendingNode.remove();
      appendAiMessage('bot', (err && err.message) || 'Could not reach AI assistant.', null, true);
    } finally {
      state.aiBusy = false;
      el.aiSendBtn.disabled = false;
      el.aiInput.disabled = false;
      if (state.aiOpen) {
        el.aiInput.focus();
      }
    }
  }

  function handleAiSubmit(e) {
    e.preventDefault();
    sendAiPrompt(el.aiInput.value);
  }

  /* Initialization */
  async function init() {
    syncThemeUI();
    syncDefaultRepeat();
    el.syncStatusText.textContent = Storage.getAdapterName();
    bindEvents();

    var initialHash = (global.location.hash || '').replace('#', '');
    if (initialHash === 'reminders') {
      switchView('reminders', false);
    }

    try {
      var results = await Promise.all([
        Storage.getAllDays(),
        Storage.getAllEvents(),
        Storage.getAllTodos()
      ]);
      state.entries = results[0] || {};
      state.events = results[1] || [];
      state.todos = results[2] || [];
      await cleanupExpiredExams();
      setSyncStatus(true);
    } catch (err) {
      console.error('Failed to load ARIS data:', err);
      setSyncStatus(false, err && err.message);
      state.entries = {};
      state.events = [];
      state.todos = [];
    }

    renderNoticeTicker();
    renderEventsPage();
    renderCalendar();
    renderStats();
    renderDetailPanel(false);
    renderTodos();
    restoreAiFabPosition();

    global.setTimeout(function () {
      showAiBubble(false);
    }, 1000);

    global.setInterval(function () {
      if (!document.hidden && !state.aiOpen) {
        showAiBubble(true);
      }
    }, 150000);
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
