const { redisCommand, findEnvPair, getDetectedEnvKeys } = require('./_redis');

module.exports = async function handler(req, res) {
  const pair = findEnvPair();
  const detectedEnvKeys = getDetectedEnvKeys();

  if (!pair) {
    return res.status(500).json({
      ok: false,
      error: 'No Upstash/KV REST URL & token found in environment variables.',
      detectedEnvKeys
    });
  }

  try {
    const pong = await redisCommand(['PING']);
    return res.status(200).json({
      ok: pong === 'PONG',
      pong,
      urlKey: pair.urlKey,
      detectedEnvKeys
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      urlKey: pair.urlKey,
      error: err.message,
      detectedEnvKeys
    });
  }
};
