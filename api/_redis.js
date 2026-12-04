function getConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    throw new Error('Missing UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN environment variable.');
  }
  return { url, token };
}

async function redisCommand(commandArgs) {
  const { url, token } = getConfig();
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commandArgs)
  });
  if (!res.ok) {
    throw new Error(`Redis error: ${res.status}`);
  }
  const data = await res.json();
  return data.result;
}

async function getJson(key, fallback) {
  const raw = await redisCommand(['GET', key]);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function setJson(key, value) {
  await redisCommand(['SET', key, JSON.stringify(value)]);
  return value;
}

function isAuthorized(req) {
  const pin = process.env.ARIS_PIN;
  if (!pin) return true;
  const provided = req.headers['x-aris-key'] || '';
  return provided === pin;
}

module.exports = { getJson, setJson, isAuthorized };
