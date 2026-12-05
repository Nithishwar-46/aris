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
    todayKey: toDateKey(new Date()),
    viewYear: new Date().getFullYear(),
    viewMonth: new Date().getMonth(), // 0-indexed
    selectedDate: toDateKey(new Date()),
    entries: {}, // { "YYYY-MM-DD": { date, completed, note, updatedAt } }
    events: [],  // [ { id, title, date, category, repeatYearly, createdAt } ]
    saveTimer: null,
    isDirty: false,
    userTouchedRepeat: false
  };

  // DOM References
  var el = {
    syncStatusText: document.querySelector('#sync-status .sync-text'),
    examSlideToggleBtn: document.getElementById('exam-slide-toggle-btn'),
    examSlideBtnLabel: document.getElementById('exam-slide-btn-label'),
    examSlidePanel: document.getElementById('exam-slide-panel'),
    examSlideCloseBtn: document.getElementById('exam-slide-close-btn'),
    quickAddExamBtn: document.getElementById('quick-add-exam-btn'),
    examSlideList: document.getElementById('exam-slide-list'),
    slideToggleBtn: document.getElementById('slide-toggle-btn'),
    topSlidePanel: document.getElementById('top-slide-panel'),
    slideCloseBtn: document.getElementById('slide-close-btn'),
    themeToggle: document.getElementById('theme-toggle'),
    themeLabel: document.getElementById('theme-label'),
    exportBtn: document.getElementById('export-btn'),
    importBtn: document.getElementById('import-btn'),
    importInput: document.getElementById('import-input'),
    noticeTicker: document.getElementById('notice-ticker'),
    noticeTickerTrack: document.getElementById('notice-ticker-track'),
    prevMonth: document.getElementById('prev-month'),
    nextMonth: document.getElementById('next-month'),
    todayBtn: document.getElementById('today-btn'),
    monthTitle: document.getElementById('month-title'),
    calendarGrid: document.getElementById('calendar-grid'),
    statMonth: document.getElementById('stat-month'),
    statStreak: document.getElementById('stat-streak'),
    statBest: document.getElementById('stat-best'),
    statTotal: document.getElementById('stat-total'),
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
    eventForm: document.getElementById('event-form'),
    eventTitleInput: document.getElementById('event-title-input'),
    eventCategoryInput: document.getElementById('event-category-input'),
    eventDateInput: document.getElementById('event-date-input'),
    eventRepeatInput: document.getElementById('event-repeat-input'),
    eventRepeatLabel: document.getElementById('event-repeat-label'),
    slideSavedGroups: document.getElementById('slide-saved-groups'),
    eventsListBirthday: document.getElementById('events-list-birthday'),
    eventsCountBirthday: document.getElementById('events-count-birthday'),
    eventsListExam: document.getElementById('events-list-exam'),
    eventsCountExam: document.getElementById('events-count-exam'),
    eventsListImportant: document.getElementById('events-list-important'),
    eventsCountImportant: document.getElementById('events-count-important'),
    recentList: document.getElementById('recent-list'),
    recentCount: document.getElementById('recent-count')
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
    renderRecentEntries();
  }

  function flushPendingSave() {
    if (!state.isDirty) return;
    clearTimeout(state.saveTimer);
    state.saveTimer = null;
    var entry = getEntry(state.selectedDate);
    persistDay(state.selectedDate, entry.completed, el.dailyNote.value);
  }

  /* Slim Moving Notification:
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

  /* Exam Days Slide: ALL upcoming exam days shown in full */
  function renderExamSlide() {
    state.todayKey = toDateKey(new Date());
    var examItems = [];

    state.events.forEach(function (evt) {
      if (evt.category !== 'EXAM') return;
      var nextDate = getNextOccurrenceDate(evt, state.todayKey);
      var daysLeft = diffDays(state.todayKey, nextDate);
      if (daysLeft >= 0) {
        examItems.push({
          event: evt,
          nextDate: nextDate,
          daysLeft: daysLeft
        });
      }
    });

    examItems.sort(function (a, b) {
      if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
      return a.event.title.localeCompare(b.event.title);
    });

    el.examSlideBtnLabel.textContent =
      examItems.length > 0 ? 'EXAM DAYS (' + examItems.length + ')' : 'EXAM DAYS';

    el.examSlideList.innerHTML = '';

    if (examItems.length === 0) {
      var emptyLi = document.createElement('li');
      emptyLi.className = 'recent-empty';
      emptyLi.textContent = 'No upcoming exam days scheduled.';
      el.examSlideList.appendChild(emptyLi);
      return;
    }

    var fragment = document.createDocumentFragment();
    examItems.forEach(function (item) {
      fragment.appendChild(createEventListItem(item, true));
    });

    el.examSlideList.appendChild(fragment);
  }

  function renderAllReminders() {
    renderNoticeTicker();
    renderExamSlide();
  }

  function setSlideState(panelEl, toggleBtnEl, isOpen) {
    panelEl.classList.toggle('is-open', isOpen);
    panelEl.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
    toggleBtnEl.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  function toggleTopSlide(forceOpen, presetCategory) {
    var currentlyOpen = el.topSlidePanel.classList.contains('is-open');
    var nextOpen = typeof forceOpen === 'boolean' ? forceOpen : !currentlyOpen;
    if (nextOpen) {
      setSlideState(el.examSlidePanel, el.examSlideToggleBtn, false);
    }
    setSlideState(el.topSlidePanel, el.slideToggleBtn, nextOpen);
    if (nextOpen) {
      el.eventDateInput.value = state.selectedDate;
      if (presetCategory) {
        el.eventCategoryInput.value = presetCategory;
        state.userTouchedRepeat = false;
        syncDefaultRepeat();
      }
      setTimeout(function () {
        el.eventTitleInput.focus();
      }, 60);
    }
  }

  function toggleExamSlide(forceOpen) {
    var currentlyOpen = el.examSlidePanel.classList.contains('is-open');
    var nextOpen = typeof forceOpen === 'boolean' ? forceOpen : !currentlyOpen;
    if (nextOpen) {
      setSlideState(el.topSlidePanel, el.slideToggleBtn, false);
    }
    setSlideState(el.examSlidePanel, el.examSlideToggleBtn, nextOpen);
  }

  /* Calendar Rendering */
  function renderCalendar() {
    state.todayKey = toDateKey(new Date());
    el.monthTitle.textContent = MONTH_NAMES[state.viewMonth] + ' ' + state.viewYear;
    el.calendarGrid.innerHTML = '';

    var firstOfMonth = new Date(state.viewYear, state.viewMonth, 1);
    var lastOfMonth = new Date(state.viewYear, state.viewMonth + 1, 0);

    // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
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

      // Put X mark on successful past/today days; leave empty otherwise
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
  }

  /* Detail Panel Rendering */
  function renderDetailPanel() {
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

    // Events scheduled on this selected date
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
  }

  function updateNoteMeta(text) {
    var len = text.length;
    el.notesMeta.textContent = len + (len === 1 ? ' char' : ' chars');
  }

  /* Separated Saved Entries Lists (Birthdays / Exam Days / Important Days) */
  function renderCategoryList(listEl, countEl, items, emptyText) {
    countEl.textContent = String(items.length);
    listEl.innerHTML = '';

    if (items.length === 0) {
      var emptyLi = document.createElement('li');
      emptyLi.className = 'recent-empty';
      emptyLi.textContent = emptyText;
      listEl.appendChild(emptyLi);
      return;
    }

    items.sort(function (a, b) {
      var aUpcoming = a.daysLeft >= 0;
      var bUpcoming = b.daysLeft >= 0;
      if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
      if (aUpcoming) return a.daysLeft - b.daysLeft;
      return b.daysLeft - a.daysLeft;
    });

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

    listEl.appendChild(fragment);
  }

  function renderEventsList() {
    state.todayKey = toDateKey(new Date());
    var buckets = {
      BIRTHDAY: [],
      EXAM: [],
      IMPORTANT: []
    };

    state.events.forEach(function (evt) {
      var nextDate = getNextOccurrenceDate(evt, state.todayKey);
      var daysLeft = diffDays(state.todayKey, nextDate);
      var item = {
        event: evt,
        nextDate: nextDate,
        daysLeft: daysLeft
      };
      if (buckets[evt.category]) {
        buckets[evt.category].push(item);
      } else {
        buckets.IMPORTANT.push(item);
      }
    });

    renderCategoryList(
      el.eventsListBirthday,
      el.eventsCountBirthday,
      buckets.BIRTHDAY,
      'No birthdays saved.'
    );
    renderCategoryList(
      el.eventsListExam,
      el.eventsCountExam,
      buckets.EXAM,
      'No upcoming exam days.'
    );
    renderCategoryList(
      el.eventsListImportant,
      el.eventsCountImportant,
      buckets.IMPORTANT,
      'No important days saved.'
    );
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

    // Best streak across all recorded completed days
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

    // Current streak ending today (or yesterday if today isn't marked yet)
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

  /* Recent Entries */
  function renderRecentEntries() {
    var keys = Object.keys(state.entries)
      .filter(function (key) {
        var e = state.entries[key];
        var validCompleted = e && e.completed && !isFutureDate(key);
        var hasNote = e && e.note && e.note.trim() !== '';
        return validCompleted || hasNote;
      })
      .sort()
      .reverse();

    el.recentCount.textContent = String(keys.length);
    el.recentList.innerHTML = '';

    if (keys.length === 0) {
      var emptyLi = document.createElement('li');
      emptyLi.className = 'recent-empty';
      emptyLi.textContent = 'No activity or notes recorded yet.';
      el.recentList.appendChild(emptyLi);
      return;
    }

    var fragment = document.createDocumentFragment();
    keys.slice(0, 12).forEach(function (key) {
      var entry = state.entries[key];
      var isCompleted = entry.completed && !isFutureDate(key);
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'recent-item-btn';
      btn.setAttribute('data-date', key);

      var markBox = document.createElement('span');
      markBox.className = 'recent-item-mark';
      if (isCompleted) {
        markBox.appendChild(createXSvg(12));
      }

      var body = document.createElement('div');
      body.className = 'recent-item-body';

      var dateSpan = document.createElement('div');
      dateSpan.className = 'recent-item-date';
      dateSpan.textContent = key;

      var preview = document.createElement('div');
      preview.className = 'recent-item-preview';
      var trimmed = (entry.note || '').trim();
      preview.textContent = trimmed ? trimmed : (isCompleted ? 'Marked complete (no note)' : '');

      body.appendChild(dateSpan);
      body.appendChild(preview);
      btn.appendChild(markBox);
      btn.appendChild(body);
      li.appendChild(btn);
      fragment.appendChild(li);
    });

    el.recentList.appendChild(fragment);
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
    renderDetailPanel();
  }

  function toggleDateCompletion(dateKey) {
    state.todayKey = toDateKey(new Date());
    if (isFutureDate(dateKey)) {
      return; // Strictly block X marks on upcoming days
    }

    flushPendingSave();
    var entry = getEntry(dateKey);
    var nextCompleted = !entry.completed;
    var note = dateKey === state.selectedDate ? el.dailyNote.value : entry.note;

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
      renderDetailPanel();
    }
    renderCalendar();
    renderStats();
    renderRecentEntries();

    persistDay(dateKey, nextCompleted, note);
  }

  function shiftMonth(delta) {
    var d = new Date(state.viewYear, state.viewMonth + delta, 1);
    state.viewYear = d.getFullYear();
    state.viewMonth = d.getMonth();
    renderCalendar();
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
      el.eventTitleInput.value = '';
      state.userTouchedRepeat = false;
      syncDefaultRepeat();
      renderAllReminders();
      renderEventsList();
      renderCalendar();
      renderDetailPanel();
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
      renderAllReminders();
      renderEventsList();
      renderCalendar();
      renderDetailPanel();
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
      events: state.events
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
      await cleanupExpiredExams();
      renderAllReminders();
      renderCalendar();
      renderStats();
      renderDetailPanel();
      renderEventsList();
      renderRecentEntries();
      el.saveIndicator.textContent = 'IMPORTED';
    } catch (err) {
      console.error('Import failed:', err);
      el.saveIndicator.textContent = 'IMPORT ERROR';
    } finally {
      event.target.value = '';
    }
  }

  /* Event Bindings */
  function bindEvents() {
    el.examSlideToggleBtn.addEventListener('click', function () {
      toggleExamSlide();
    });

    el.examSlideCloseBtn.addEventListener('click', function () {
      toggleExamSlide(false);
    });

    el.quickAddExamBtn.addEventListener('click', function () {
      toggleTopSlide(true, 'EXAM');
    });

    el.slideToggleBtn.addEventListener('click', function () {
      toggleTopSlide();
    });

    el.slideCloseBtn.addEventListener('click', function () {
      toggleTopSlide(false);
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

    el.examSlideList.addEventListener('click', function (e) {
      var delBtn = e.target.closest('.event-delete-btn');
      if (delBtn) {
        handleDeleteEvent(delBtn.getAttribute('data-delete-id'));
        return;
      }
      var mainBtn = e.target.closest('.event-item-main');
      if (mainBtn) {
        selectDate(mainBtn.getAttribute('data-date'), true);
      }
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
        renderDetailPanel();
      });
    });

    el.eventCategoryInput.addEventListener('change', syncDefaultRepeat);
    el.eventRepeatInput.addEventListener('change', function () {
      state.userTouchedRepeat = true;
    });
    el.eventForm.addEventListener('submit', handleAddEvent);

    el.slideSavedGroups.addEventListener('click', function (e) {
      var delBtn = e.target.closest('.event-delete-btn');
      if (delBtn) {
        handleDeleteEvent(delBtn.getAttribute('data-delete-id'));
        return;
      }
      var mainBtn = e.target.closest('.event-item-main');
      if (mainBtn) {
        selectDate(mainBtn.getAttribute('data-date'), true);
      }
    });

    el.recentList.addEventListener('click', function (e) {
      var btn = e.target.closest('.recent-item-btn');
      if (!btn) return;
      var dateKey = btn.getAttribute('data-date');
      selectDate(dateKey, true);
    });

    el.exportBtn.addEventListener('click', exportJsonBackup);
    el.importBtn.addEventListener('click', function () {
      el.importInput.click();
    });
    el.importInput.addEventListener('change', handleImportFile);

    // Keyboard shortcut: Escape closes open top slides; 'x' outside inputs toggles X mark (past/today only)
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (el.topSlidePanel.classList.contains('is-open')) {
          toggleTopSlide(false);
          return;
        }
        if (el.examSlidePanel.classList.contains('is-open')) {
          toggleExamSlide(false);
          return;
        }
      }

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

    global.addEventListener('beforeunload', flushPendingSave);
  }

  /* Initialization */
  async function init() {
    syncThemeUI();
    syncDefaultRepeat();
    el.syncStatusText.textContent = Storage.getAdapterName();
    bindEvents();

    try {
      var results = await Promise.all([
        Storage.getAllDays(),
        Storage.getAllEvents()
      ]);
      state.entries = results[0] || {};
      state.events = results[1] || [];
      await cleanupExpiredExams();
      setSyncStatus(true);
    } catch (err) {
      console.error('Failed to load ARIS data:', err);
      setSyncStatus(false, err && err.message);
      state.entries = {};
      state.events = [];
    }

    renderAllReminders();
    renderCalendar();
    renderStats();
    renderDetailPanel();
    renderEventsList();
    renderRecentEntries();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
