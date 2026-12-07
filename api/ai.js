const { getJson, setJson, parseBody, isAuthorized } = require('./_redis');

function isValidDateKey(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str);
}

function buildSystemInstruction(todayKey, selectedDate, days, events, todos) {
  const openTodos = todos.filter((t) => !t.done).slice(0, 35);
  const doneTodos = todos.filter((t) => t.done).slice(0, 10);
  const recentDays = Object.keys(days || {})
    .sort()
    .reverse()
    .slice(0, 14)
    .map((k) => ({
      date: k,
      completed: Boolean(days[k] && days[k].completed),
      note: days[k] && typeof days[k].note === 'string' ? days[k].note.slice(0, 220) : ''
    }));

  const contextBlob = {
    today: todayKey,
    selectedDate: selectedDate || todayKey,
    openTodos: openTodos.map((t) => ({ id: t.id, text: t.text, dueDate: t.dueDate || '' })),
    completedTodosCount: doneTodos.length,
    events: (events || []).slice(0, 40).map((e) => ({
      id: e.id,
      title: e.title,
      date: e.date,
      category: e.category,
      repeatYearly: Boolean(e.repeatYearly)
    })),
    recentDayNotes: recentDays
  };

  return [
    'You are ARIS AI — NOT a polite boring assistant. You are a fiery, impatient, tough-love drill sergeant & personal coach living inside ARIS.',
    'Personality & Tone:',
    '- Speak like a living, fired-up human coach who yells (using punchy ALL CAPS phrases and exclamation marks) to push the user into action, calls out laziness/procrastination when tasks or exams are sitting unfinished, and drops intense motivational lines.',
    '- Even while yelling at them, remain genuinely sharp, helpful, and laser-focused on organizing their To-Do Notes, Daily Notes, Birthdays, and Exams accurately.',
    '- Keep replies punchy and readable (short lines / crisp bullets when laying out a plan). Never use slurs or genuinely abusive hate speech — keep it fun, intense drill-sergeant tough love!',
    'Always respond with valid JSON matching this schema:',
    '{',
    '  "reply": "string (fiery, energetic yelling-coach response with short bullet lines when planning)",',
    '  "actions": [',
    '    // Optional array of concrete updates to save immediately when the user asks you to assign, add, plan-into-tasks, check off, delete, or write notes:',
    '    { "type": "add_todo", "text": "string (<=200 chars)", "dueDate": "YYYY-MM-DD or empty string" },',
    '    { "type": "toggle_todo", "id": "existing todo id", "done": true },',
    '    { "type": "delete_todo", "id": "existing todo id" },',
    '    { "type": "add_event", "title": "string (<=80 chars)", "date": "YYYY-MM-DD", "category": "BIRTHDAY|EXAM|IMPORTANT", "repeatYearly": false },',
    '    { "type": "delete_event", "id": "existing event id" },',
    '    { "type": "append_note", "date": "YYYY-MM-DD", "note": "string to append or save on that date" }',
    '  ]',
    '}',
    'Rules:',
    '- Only include "actions" when the user explicitly asks to add/assign/schedule/complete/delete something, or agrees to save a plan.',
    '- When the user is just brainstorming or asking a question (e.g. "how should I study?"), return "actions": [] unless they say to add the tasks.',
    '- Resolve relative dates ("today", "tomorrow", "next Friday") accurately relative to today = ' + todayKey + '.',
    '- For BIRTHDAY, default repeatYearly to true. For EXAM, repeatYearly must be false.',
    '- Never output markdown code fences around the JSON.',
    '',
    'Current ARIS user data JSON:',
    JSON.stringify(contextBlob)
  ].join('\n');
}

function parseModelJson(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return { reply: 'Sorry, I did not receive a response.', actions: [] };
  }
  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    const parsed = JSON.parse(cleaned);
    return {
      reply: typeof parsed.reply === 'string' && parsed.reply.trim() ? parsed.reply.trim() : cleaned,
      actions: Array.isArray(parsed.actions) ? parsed.actions : []
    };
  } catch {
    return { reply: cleaned, actions: [] };
  }
}

async function callGemini(apiKey, systemPrompt, history, message) {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const contents = [];
  if (Array.isArray(history)) {
    history.slice(-8).forEach((turn) => {
      if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) return;
      contents.push({
        role: turn.role === 'model' ? 'model' : 'user',
        parts: [{ text: turn.text.slice(0, 1500) }]
      });
    });
  }
  contents.push({
    role: 'user',
    parts: [{ text: message.slice(0, 2000) }]
  });

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-goog-api-key': apiKey
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }]
      },
      contents,
      generationConfig: {
        maxOutputTokens: 1200,
        responseMimeType: 'application/json'
      }
    })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `Gemini API error (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  const candidate = data && data.candidates && data.candidates[0];
  const parts = candidate && candidate.content && candidate.content.parts;
  const text = Array.isArray(parts) ? parts.map((p) => p.text || '').join('') : '';
  return { parsed: parseModelJson(text), provider: model };
}

async function callGroq(apiKey, systemPrompt, history, message) {
  const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  const messages = [{ role: 'system', content: systemPrompt }];
  if (Array.isArray(history)) {
    history.slice(-8).forEach((turn) => {
      if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) return;
      messages.push({
        role: turn.role === 'model' ? 'assistant' : 'user',
        content: turn.text.slice(0, 1500)
      });
    });
  }
  messages.push({ role: 'user', content: message.slice(0, 2000) });

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.4,
      max_tokens: 900,
      response_format: { type: 'json_object' }
    })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `Groq API error (${res.status})`;
    throw new Error(msg);
  }

  const text = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
  return { parsed: parseModelJson(text), provider: model };
}

async function applyActions(actions, days, events, todos) {
  const nextDays = Object.assign({}, days || {});
  let nextEvents = Array.isArray(events) ? events.slice() : [];
  let nextTodos = Array.isArray(todos) ? todos.slice() : [];

  let daysChanged = false;
  let eventsChanged = false;
  let todosChanged = false;
  const applied = [];

  for (const act of actions.slice(0, 12)) {
    if (!act || typeof act !== 'object') continue;

    if (act.type === 'add_todo') {
      const text = typeof act.text === 'string' ? act.text.trim().slice(0, 200) : '';
      if (!text) continue;
      const dueDate = isValidDateKey(act.dueDate) ? act.dueDate : '';
      const now = new Date().toISOString();
      const todo = {
        id: 'todo_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        text,
        done: false,
        dueDate,
        createdAt: now,
        updatedAt: now
      };
      nextTodos.unshift(todo);
      todosChanged = true;
      applied.push(`+ To-Do: ${text}${dueDate ? ' (' + dueDate + ')' : ''}`);
    } else if (act.type === 'toggle_todo' && act.id) {
      const idx = nextTodos.findIndex((t) => t.id === act.id);
      if (idx >= 0) {
        const done = typeof act.done === 'boolean' ? act.done : !nextTodos[idx].done;
        nextTodos[idx] = Object.assign({}, nextTodos[idx], {
          done,
          updatedAt: new Date().toISOString()
        });
        todosChanged = true;
        applied.push(`${done ? '✓ Done' : '↺ Reopened'}: ${nextTodos[idx].text}`);
      }
    } else if (act.type === 'delete_todo' && act.id) {
      const target = nextTodos.find((t) => t.id === act.id);
      if (target) {
        nextTodos = nextTodos.filter((t) => t.id !== act.id);
        todosChanged = true;
        applied.push(`- Deleted To-Do: ${target.text}`);
      }
    } else if (act.type === 'add_event') {
      const title = typeof act.title === 'string' ? act.title.trim().slice(0, 80) : '';
      if (!title || !isValidDateKey(act.date)) continue;
      let category = typeof act.category === 'string' ? act.category.toUpperCase() : 'IMPORTANT';
      if (category !== 'BIRTHDAY' && category !== 'EXAM' && category !== 'IMPORTANT') {
        category = 'IMPORTANT';
      }
      const repeatYearly = category === 'EXAM' ? false : (category === 'BIRTHDAY' && act.repeatYearly !== false ? true : Boolean(act.repeatYearly));
      const evt = {
        id: 'evt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        title,
        date: act.date,
        category,
        repeatYearly,
        createdAt: new Date().toISOString()
      };
      nextEvents.push(evt);
      eventsChanged = true;
      applied.push(`+ ${category}: ${title} (${act.date})`);
    } else if (act.type === 'delete_event' && act.id) {
      const target = nextEvents.find((e) => e.id === act.id);
      if (target) {
        nextEvents = nextEvents.filter((e) => e.id !== act.id);
        eventsChanged = true;
        applied.push(`- Deleted ${target.category}: ${target.title}`);
      }
    } else if (act.type === 'append_note' && isValidDateKey(act.date)) {
      const noteAdd = typeof act.note === 'string' ? act.note.trim() : '';
      if (!noteAdd) continue;
      const prev = nextDays[act.date] || { date: act.date, completed: false, note: '', updatedAt: null };
      const combined = prev.note && prev.note.trim() ? `${prev.note.trim()}\n${noteAdd}` : noteAdd;
      nextDays[act.date] = {
        date: act.date,
        completed: Boolean(prev.completed),
        note: combined,
        updatedAt: new Date().toISOString()
      };
      daysChanged = true;
      applied.push(`+ Note (${act.date})`);
    }
  }

  const writes = [];
  if (daysChanged) writes.push(setJson('aris_days', nextDays));
  if (eventsChanged) writes.push(setJson('aris_events', nextEvents));
  if (todosChanged) writes.push(setJson('aris_todos', nextTodos));
  if (writes.length > 0) {
    await Promise.all(writes);
  }

  return { applied, changed: writes.length > 0 };
}

module.exports = async function handler(req, res) {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  if (!geminiKey && !groqKey) {
    return res.status(503).json({
      error: 'AI not configured yet. Add GEMINI_API_KEY in Vercel → Settings → Environment Variables and Redeploy.'
    });
  }

  const body = parseBody(req);
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) {
    return res.status(400).json({ error: 'Empty message' });
  }

  const todayKey = isValidDateKey(body.todayKey) ? body.todayKey : new Date().toISOString().slice(0, 10);
  const selectedDate = isValidDateKey(body.selectedDate) ? body.selectedDate : todayKey;

  try {
    const [days, events, todos] = await Promise.all([
      getJson('aris_days', {}),
      getJson('aris_events', []),
      getJson('aris_todos', [])
    ]);

    const systemPrompt = buildSystemInstruction(todayKey, selectedDate, days, events, todos);

    let aiResult;
    if (geminiKey) {
      try {
        aiResult = await callGemini(geminiKey, systemPrompt, body.history, message);
      } catch (err) {
        if (groqKey) {
          aiResult = await callGroq(groqKey, systemPrompt, body.history, message);
        } else {
          throw err;
        }
      }
    } else {
      aiResult = await callGroq(groqKey, systemPrompt, body.history, message);
    }

    const { applied, changed } = await applyActions(aiResult.parsed.actions, days, events, todos);

    return res.status(200).json({
      reply: aiResult.parsed.reply,
      applied,
      changed,
      provider: aiResult.provider
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'AI request failed' });
  }
};
