function findEnvPair() {
  const directPairs = [
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
    ['KV_REST_API_URL', 'KV_REST_API_TOKEN']
  ];

  for (const [urlKey, tokenKey] of directPairs) {
    if (process.env[urlKey] && process.env[tokenKey]) {
      return { url: process.env[urlKey], token: process.env[tokenKey], urlKey, tokenKey };
    }
  }

  // Fallback: match prefixed Vercel Marketplace keys (e.g., ARIS_KV_REST_API_URL, MYDB_UPSTASH_REDIS_REST_URL)
  const keys = Object.keys(process.env);
  for (const k of keys) {
    if (k.endsWith('_REST_API_URL') && process.env[k]) {
      const tokenKey = k.replace(/_REST_API_URL$/, '_REST_API_TOKEN');
      if (process.env[tokenKey]) {
        return { url: process.env[k], token: process.env[tokenKey], urlKey: k, tokenKey };
      }
    }
    if (k.endsWith('_REDIS_REST_URL') && process.env[k]) {
      const tokenKey = k.replace(/_REDIS_REST_URL$/, '_REDIS_REST_TOKEN');
      if (process.env[tokenKey]) {
        return { url: process.env[k], token: process.env[tokenKey], urlKey: k, tokenKey };
      }
    }
  }

  return null;
}

function getConfig() {
  const pair = findEnvPair();
  if (!pair) {
    throw new Error(
      'Database not linked: missing Upstash/KV REST environment variables. Connect Upstash Redis in Vercel Storage and Redeploy.'
    );
  }
  return pair;
}

function getDetectedEnvKeys() {
  return Object.keys(process.env).filter(
    (k) => k.includes('REDIS') || k.includes('KV_') || k.includes('UPSTASH') || k.includes('POSTGRES') || k.includes('DATABASE')
  );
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
    throw new Error(`Redis HTTP error: ${res.status}`);
  }
  const data = await res.json();
  if (data && data.error) {
    throw new Error(`Redis error: ${data.error}`);
  }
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

function parseBody(req) {
  if (!req || req.body == null) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return req.body;
}

function isAuthorized(req) {
  const pin = process.env.ARIS_PIN;
  if (!pin) return true;
  const provided = req.headers['x-aris-key'] || '';
  return provided === pin;
}

module.exports = {
  getJson,
  setJson,
  parseBody,
  isAuthorized,
  redisCommand,
  findEnvPair,
  getDetectedEnvKeys
};
