const { getJson, setJson, parseBody, isAuthorized } = require('./_redis');

module.exports = async function handler(req, res) {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const events = await getJson('aris_events', []);

    if (req.method === 'GET') {
      return res.status(200).json(events);
    }

    if (req.method === 'POST') {
      const evt = parseBody(req);
      if (!evt || !evt.title || !evt.date) {
        return res.status(400).json({ error: 'Invalid event payload' });
      }
      const next = events.filter((item) => item.id !== evt.id);
      next.push(evt);
      await setJson('aris_events', next);
      return res.status(200).json(evt);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
