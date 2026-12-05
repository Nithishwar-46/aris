const { getJson, setJson, parseBody, isAuthorized } = require('./_redis');

module.exports = async function handler(req, res) {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const todos = await getJson('aris_todos', []);

    if (req.method === 'GET') {
      return res.status(200).json(Array.isArray(todos) ? todos : []);
    }

    if (req.method === 'POST') {
      const body = parseBody(req);
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!body || !text) {
        return res.status(400).json({ error: 'Invalid to-do payload' });
      }

      const todo = {
        id: body.id || ('todo_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)),
        text: text.slice(0, 200),
        done: Boolean(body.done),
        dueDate: /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate || '') ? body.dueDate : '',
        createdAt: body.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const list = Array.isArray(todos) ? todos : [];
      const idx = list.findIndex((item) => item.id === todo.id);
      if (idx >= 0) {
        list[idx] = todo;
      } else {
        list.unshift(todo);
      }

      await setJson('aris_todos', list);
      return res.status(200).json(todo);
    }

    if (req.method === 'DELETE') {
      const list = Array.isArray(todos) ? todos : [];
      const next = list.filter((item) => !item.done);
      await setJson('aris_todos', next);
      return res.status(200).json({ ok: true, remaining: next.length });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
