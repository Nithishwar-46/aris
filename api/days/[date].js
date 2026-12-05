const { getJson, setJson, parseBody, isAuthorized } = require('../_redis');

module.exports = async function handler(req, res) {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { date } = req.query;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Invalid date format' });
  }

  try {
    const days = await getJson('aris_days', {});

    if (req.method === 'DELETE') {
      delete days[date];
      await setJson('aris_days', days);
      return res.status(204).end();
    }

    if (req.method === 'PUT') {
      const body = parseBody(req);
      const entry = {
        date,
        completed: Boolean(body.completed),
        note: typeof body.note === 'string' ? body.note : '',
        updatedAt: new Date().toISOString()
      };

      if (!entry.completed && entry.note.trim() === '') {
        delete days[date];
      } else {
        days[date] = entry;
      }

      await setJson('aris_days', days);
      return res.status(200).json(entry);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
