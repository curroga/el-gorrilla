const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60_000;
const failuresByIp = new Map();

// Client IP as resolved by Express: the socket address unless TRUST_PROXY
// trusts a hosting proxy's X-Forwarded-For (config/proxy.js).
const peerIp = (req) => req.ip;

function activeWindow(ip, now) {
  const window = failuresByIp.get(ip);
  if (window && now >= window.expiresAt) {
    clearTimeout(window.timer);
    failuresByIp.delete(ip);
    return;
  }
  return window;
}

function tooManyFailures(res) {
  return res.status(429).json({
    errorMessage: "Demasiados intentos de inicio de sesión. Inténtalo de nuevo más tarde.",
  });
}

// Pending checks stay reserved even if the failure window expires mid-request.
const pendingByIp = new Map();

function limitLogin(validate) {
  return async (req, res) => {
    const ip = peerIp(req);
    const pending = pendingByIp.get(ip) ?? 0;
    const failures = activeWindow(ip, Date.now())?.failures ?? 0;
    if (failures + pending >= MAX_FAILURES) return tooManyFailures(res);

    pendingByIp.set(ip, pending + 1);
    try {
      return await validate(req, res);
    } finally {
      const remaining = pendingByIp.get(ip) - 1;
      if (remaining === 0) pendingByIp.delete(ip);
      else pendingByIp.set(ip, remaining);
    }
  };
}

function rejectInvalidCredentials(req, res) {
  const ip = peerIp(req);
  const now = Date.now();
  let window = activeWindow(ip, now);
  if (!window) {
    // Expire even if this IP never logs in again; neither success nor 429 renews it.
    const timer = setTimeout(() => failuresByIp.delete(ip), WINDOW_MS).unref();
    window = { failures: 0, expiresAt: now + WINDOW_MS, timer };
    failuresByIp.set(ip, window);
  }

  window.failures++;
  return res.status(401).json({ errorMessage: "Credenciales no validas" });
}

module.exports = { limitLogin, rejectInvalidCredentials };
