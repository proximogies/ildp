// Small in-memory limiter for authentication endpoints (single instance deployments).
// Counts failed and successful attempts per key inside a sliding window.
export function rateLimit({ windowMs, max, key, message }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, list] of hits) {
      const recent = list.filter(t => now - t < windowMs);
      recent.length ? hits.set(k, recent) : hits.delete(k);
    }
  }, windowMs).unref();
  return (req, res, next) => {
    const k = key(req);
    const now = Date.now();
    const recent = (hits.get(k) || []).filter(t => now - t < windowMs);
    if (recent.length >= max) {
      const retry = Math.ceil((windowMs - (now - recent[0])) / 1000);
      res.setHeader('Retry-After', retry);
      return res.status(429).json({ success: false, message: message || `Too many attempts. Try again in ${Math.ceil(retry / 60)} minute(s).` });
    }
    recent.push(now);
    hits.set(k, recent);
    next();
  };
}

const ip = req => req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
export const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, key: req => `login:${ip(req)}:${String(req.body?.email || '').toLowerCase()}` });
export const passwordLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 5, key: req => `pw:${ip(req)}` });
