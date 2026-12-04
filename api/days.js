const { getJson, isAuthorized } = require('./_redis');

module.exports = async function handler(req, res) {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const days = await getJson('aris_days', {});
    return res.status(200).json(days);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
