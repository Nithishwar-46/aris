const { getJson, setJson, isAuthorized } = require('../_redis');

module.exports = async function handler(req, res) {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { id } = req.query;
  if (!id) {
    return res.status(400).json({ error: 'Missing event id' });
  }

  try {
    const events = await getJson('aris_events', []);
    const next = events.filter((item) => item.id !== id);
    await setJson('aris_events', next);
    return res.status(204).end();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
