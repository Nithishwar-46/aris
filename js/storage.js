(function (global) {
  'use strict';

  /**
   * Storage configuration for ARIS.
   * 'auto' uses ServerAdapter when served over HTTP/HTTPS (Cloudflare / wrangler dev)
   * and falls back to LocalAdapter when opened directly via file://.
   */
  var STORAGE_CONFIG = {
    mode: 'auto', // 'auto' | 'local' | 'server'
    daysStorageKey: 'aris_daily_activity',
    eventsStorageKey: 'aris_important_events',
    todosStorageKey: 'aris_todos',
    legacyDaysKey: 'mono_daily_activity_v1',
    apiKeyStorageKey: 'aris_api_key',
    serverBaseUrl: '/api'
  };

  function normalizeEntry(date, raw) {
    if (!raw || typeof raw !== 'object') {
      return { date: date, completed: false, note: '', updatedAt: null };
    }
    return {
      date: date,
      completed: Boolean(raw.completed),
      note: typeof raw.note === 'string' ? raw.note : '',
      updatedAt: raw.updatedAt || null
    };
  }

  function isEntryEmpty(entry) {
    return !entry.completed && (!entry.note || entry.note.trim() === '');
  }

  function normalizeEvent(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (!raw.date || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) return null;
    var title = typeof raw.title === 'string' ? raw.title.trim() : '';
    if (!title) return null;

    var category = typeof raw.category === 'string' ? raw.category.toUpperCase() : 'IMPORTANT';
    if (category !== 'BIRTHDAY' && category !== 'EXAM' && category !== 'IMPORTANT') {
      category = 'IMPORTANT';
    }

    return {
      id: raw.id || ('evt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)),
      title: title,
      date: raw.date,
      category: category,
      repeatYearly: Boolean(raw.repeatYearly),
      createdAt: raw.createdAt || new Date().toISOString()
    };
  }

  function normalizeTodo(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 200) : '';
    if (!text) return null;
    var dueDate = typeof raw.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dueDate)
      ? raw.dueDate
      : '';
    var now = new Date().toISOString();
    return {
      id: raw.id || ('todo_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)),
      text: text,
      done: Boolean(raw.done),
      dueDate: dueDate,
      createdAt: raw.createdAt || now,
      updatedAt: raw.updatedAt || now
    };
  }

  /**
   * LocalStorage-backed adapter used until the backend server is implemented.
   */
  var LocalAdapter = {
    name: 'LOCAL STORAGE',

    _readJsonSync: function (key, fallback) {
      try {
        var raw = global.localStorage.getItem(key);
        if (!raw) return fallback;
        var parsed = JSON.parse(raw);
        return parsed !== null && parsed !== undefined ? parsed : fallback;
      } catch (err) {
        console.error('Failed to read local storage:', err);
        return fallback;
      }
    },

    _writeJsonSync: function (key, value) {
      global.localStorage.setItem(key, JSON.stringify(value));
    },

    _readDaysMapSync: function () {
      var current = this._readJsonSync(STORAGE_CONFIG.daysStorageKey, null);
      if (current && typeof current === 'object') {
        return current;
      }
      var legacy = this._readJsonSync(STORAGE_CONFIG.legacyDaysKey, {});
      return legacy && typeof legacy === 'object' ? legacy : {};
    },

    getAllDays: async function () {
      var rawMap = this._readDaysMapSync();
      var result = {};
      Object.keys(rawMap).forEach(function (dateKey) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
          var entry = normalizeEntry(dateKey, rawMap[dateKey]);
          if (!isEntryEmpty(entry)) {
            result[dateKey] = entry;
          }
        }
      });
      return result;
    },

    saveDay: async function (dateKey, data) {
      var all = this._readDaysMapSync();
      var entry = normalizeEntry(dateKey, {
        completed: data.completed,
        note: data.note,
        updatedAt: new Date().toISOString()
      });

      if (isEntryEmpty(entry)) {
        delete all[dateKey];
        this._writeJsonSync(STORAGE_CONFIG.daysStorageKey, all);
        return normalizeEntry(dateKey, null);
      }

      all[dateKey] = entry;
      this._writeJsonSync(STORAGE_CONFIG.daysStorageKey, all);
      return entry;
    },

    getAllEvents: async function () {
      var list = this._readJsonSync(STORAGE_CONFIG.eventsStorageKey, []);
      if (!Array.isArray(list)) return [];
      return list.map(normalizeEvent).filter(Boolean);
    },

    saveEvent: async function (rawEvent) {
      var evt = normalizeEvent(rawEvent);
      if (!evt) throw new Error('Invalid event data.');

      var list = await this.getAllEvents();
      var idx = list.findIndex(function (item) { return item.id === evt.id; });
      if (idx >= 0) {
        list[idx] = evt;
      } else {
        list.push(evt);
      }
      this._writeJsonSync(STORAGE_CONFIG.eventsStorageKey, list);
      return evt;
    },

    deleteEvent: async function (eventId) {
      var list = await this.getAllEvents();
      var next = list.filter(function (item) { return item.id !== eventId; });
      this._writeJsonSync(STORAGE_CONFIG.eventsStorageKey, next);
      return true;
    },

    getAllTodos: async function () {
      var list = this._readJsonSync(STORAGE_CONFIG.todosStorageKey, []);
      if (!Array.isArray(list)) return [];
      return list.map(normalizeTodo).filter(Boolean);
    },

    saveTodo: async function (rawTodo) {
      var todo = normalizeTodo(rawTodo);
      if (!todo) throw new Error('Invalid to-do data.');
      todo.updatedAt = new Date().toISOString();

      var list = await this.getAllTodos();
      var idx = list.findIndex(function (item) { return item.id === todo.id; });
      if (idx >= 0) {
        list[idx] = todo;
      } else {
        list.unshift(todo);
      }
      this._writeJsonSync(STORAGE_CONFIG.todosStorageKey, list);
      return todo;
    },

    deleteTodo: async function (todoId) {
      var list = await this.getAllTodos();
      var next = list.filter(function (item) { return item.id !== todoId; });
      this._writeJsonSync(STORAGE_CONFIG.todosStorageKey, next);
      return true;
    },

    clearCompletedTodos: async function () {
      var list = await this.getAllTodos();
      var next = list.filter(function (item) { return !item.done; });
      this._writeJsonSync(STORAGE_CONFIG.todosStorageKey, next);
      return true;
    },

    askAI: async function () {
      throw new Error('AI Assistant requires the deployed Vercel server with GEMINI_API_KEY configured.');
    },

    importAll: async function (payload) {
      if (!payload || typeof payload !== 'object') {
        throw new Error('Invalid backup format.');
      }
      var daysInput = payload.days && typeof payload.days === 'object' ? payload.days : payload;
      var sanitizedDays = {};
      Object.keys(daysInput).forEach(function (dateKey) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
          var entry = normalizeEntry(dateKey, daysInput[dateKey]);
          if (!isEntryEmpty(entry)) {
            sanitizedDays[dateKey] = entry;
          }
        }
      });
      this._writeJsonSync(STORAGE_CONFIG.daysStorageKey, sanitizedDays);

      if (Array.isArray(payload.events)) {
        var sanitizedEvents = payload.events.map(normalizeEvent).filter(Boolean);
        this._writeJsonSync(STORAGE_CONFIG.eventsStorageKey, sanitizedEvents);
      }

      if (Array.isArray(payload.todos)) {
        var sanitizedTodos = payload.todos.map(normalizeTodo).filter(Boolean);
        this._writeJsonSync(STORAGE_CONFIG.todosStorageKey, sanitizedTodos);
      }

      return true;
    }
  };

  /**
   * Future REST API adapter for saving everything on a server.
   * Expected endpoints:
   *   GET    {base}/days         -> { "YYYY-MM-DD": { date, completed, note, updatedAt }, ... }
   *   PUT    {base}/days/:date   -> saved entry JSON
   *   DELETE {base}/days/:date   -> 204 No Content
   *   GET    {base}/events       -> [ { id, title, date, category, repeatYearly, createdAt }, ... ]
   *   POST   {base}/events       -> saved event JSON
   *   DELETE {base}/events/:id   -> 204 No Content
   *   POST   {base}/import       -> bulk import { days, events }
   */
  var ServerAdapter = {
    name: 'SERVER SYNCED',

    _getApiKey: function () {
      try {
        return global.localStorage.getItem(STORAGE_CONFIG.apiKeyStorageKey) || '';
      } catch (e) {
        return '';
      }
    },

    _setApiKey: function (key) {
      try {
        if (key) {
          global.localStorage.setItem(STORAGE_CONFIG.apiKeyStorageKey, key);
        } else {
          global.localStorage.removeItem(STORAGE_CONFIG.apiKeyStorageKey);
        }
      } catch (e) {}
    },

    _request: async function (path, options, allowRetry) {
      var headers = Object.assign({ 'Content-Type': 'application/json' }, (options && options.headers) || {});
      var key = this._getApiKey();
      if (key) {
        headers['X-ARIS-Key'] = key;
      }

      var res = await fetch(STORAGE_CONFIG.serverBaseUrl + path, Object.assign({}, options, {
        headers: headers
      }));

      if (res.status === 401 && allowRetry !== false) {
        var entered = global.prompt('Enter ARIS passcode:');
        if (entered !== null && entered !== '') {
          this._setApiKey(entered.trim());
          return this._request(path, options, false);
        }
      }

      if (!res.ok) {
        var errMsg = 'Server error: ' + res.status;
        try {
          var errData = await res.json();
          if (errData && errData.error) errMsg = errData.error;
        } catch (e) {}
        throw new Error(errMsg);
      }
      if (res.status === 204) return null;
      return res.json();
    },

    getAllDays: async function () {
      var data = await this._request('/days', { method: 'GET' });
      var result = {};
      Object.keys(data || {}).forEach(function (dateKey) {
        var entry = normalizeEntry(dateKey, data[dateKey]);
        if (!isEntryEmpty(entry)) {
          result[dateKey] = entry;
        }
      });
      return result;
    },

    saveDay: async function (dateKey, data) {
      var entry = normalizeEntry(dateKey, {
        completed: data.completed,
        note: data.note,
        updatedAt: new Date().toISOString()
      });

      if (isEntryEmpty(entry)) {
        await this._request('/days/' + encodeURIComponent(dateKey), { method: 'DELETE' });
        return normalizeEntry(dateKey, null);
      }

      var saved = await this._request('/days/' + encodeURIComponent(dateKey), {
        method: 'PUT',
        body: JSON.stringify(entry)
      });
      return normalizeEntry(dateKey, saved || entry);
    },

    getAllEvents: async function () {
      var list = await this._request('/events', { method: 'GET' });
      if (!Array.isArray(list)) return [];
      return list.map(normalizeEvent).filter(Boolean);
    },

    saveEvent: async function (rawEvent) {
      var evt = normalizeEvent(rawEvent);
      if (!evt) throw new Error('Invalid event data.');
      var saved = await this._request('/events', {
        method: 'POST',
        body: JSON.stringify(evt)
      });
      return normalizeEvent(saved || evt);
    },

    deleteEvent: async function (eventId) {
      await this._request('/events/' + encodeURIComponent(eventId), { method: 'DELETE' });
      return true;
    },

    getAllTodos: async function () {
      var list = await this._request('/todos', { method: 'GET' });
      if (!Array.isArray(list)) return [];
      return list.map(normalizeTodo).filter(Boolean);
    },

    saveTodo: async function (rawTodo) {
      var todo = normalizeTodo(rawTodo);
      if (!todo) throw new Error('Invalid to-do data.');
      var saved = await this._request('/todos', {
        method: 'POST',
        body: JSON.stringify(todo)
      });
      return normalizeTodo(saved || todo);
    },

    deleteTodo: async function (todoId) {
      await this._request('/todos/' + encodeURIComponent(todoId), { method: 'DELETE' });
      return true;
    },

    clearCompletedTodos: async function () {
      await this._request('/todos', { method: 'DELETE' });
      return true;
    },

    importAll: async function (payload) {
      return this._request('/import', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    askAI: async function (payload) {
      return this._request('/ai', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    }
  };

  function resolveAdapter() {
    if (STORAGE_CONFIG.mode === 'server') return ServerAdapter;
    if (STORAGE_CONFIG.mode === 'local') return LocalAdapter;
    var isFile = typeof global.location !== 'undefined' && global.location.protocol === 'file:';
    return isFile ? LocalAdapter : ServerAdapter;
  }

  var activeAdapter = resolveAdapter();

  global.ActivityStorage = {
    config: STORAGE_CONFIG,
    getAdapterName: function () {
      return activeAdapter.name;
    },
    getAllDays: function () {
      return activeAdapter.getAllDays();
    },
    saveDay: function (dateKey, data) {
      return activeAdapter.saveDay(dateKey, data);
    },
    getAllEvents: function () {
      return activeAdapter.getAllEvents();
    },
    saveEvent: function (eventData) {
      return activeAdapter.saveEvent(eventData);
    },
    deleteEvent: function (eventId) {
      return activeAdapter.deleteEvent(eventId);
    },
    getAllTodos: function () {
      return activeAdapter.getAllTodos();
    },
    saveTodo: function (todoData) {
      return activeAdapter.saveTodo(todoData);
    },
    deleteTodo: function (todoId) {
      return activeAdapter.deleteTodo(todoId);
    },
    clearCompletedTodos: function () {
      return activeAdapter.clearCompletedTodos();
    },
    importAll: function (payload) {
      return activeAdapter.importAll(payload);
    },
    askAI: function (payload) {
      return activeAdapter.askAI(payload);
    }
  };
})(window);
