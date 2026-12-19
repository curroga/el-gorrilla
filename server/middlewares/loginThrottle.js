const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60_000;
const failuresByIp = new Map();

// The demo connects directly to Express: forwarded headers are not trusted here.
const peerIp = (req) => req.socket.remoteAddress;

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

function limitLogin(req, res, next) {
  if (activeWindow(peerIp(req), Date.now())?.failures >= MAX_FAILURES) {
    return tooManyFailures(res);
  }
  next();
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

  // Another request from this IP may have reached the limit during credential validation.
  if (window.failures >= MAX_FAILURES) {
    return tooManyFailures(res);
  }
  window.failures++;
  return res.status(401).json({ errorMessage: "Credenciales no validas" });
}

module.exports = { limitLogin, rejectInvalidCredentials };
