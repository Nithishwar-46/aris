const { setJson, parseBody, isAuthorized } = require('./_redis');

module.exports = async function handler(req, res) {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const payload = parseBody(req);
    if (payload.days && typeof payload.days === 'object') {
      await setJson('aris_days', payload.days);
    }
    if (Array.isArray(payload.events)) {
      await setJson('aris_events', payload.events);
    }
    if (Array.isArray(payload.todos)) {
      await setJson('aris_todos', payload.todos);
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
