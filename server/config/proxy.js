// Number of trusted proxy hops in front of the API (TRUST_PROXY).
// 0 (the default) means clients connect directly: X-Forwarded-For is ignored
// and req.ip is the socket address, so nobody can fake their IP to dodge the
// per-IP limits. Behind a hosting proxy (Fly.io, Render…) set it to the number
// of proxies that add X-Forwarded-For, usually 1, so req.ip is the real client.
// Returns null when the value is not a non-negative integer.
function saltosDeProxy(valor = process.env.TRUST_PROXY) {
  if (valor === undefined || valor === "") return 0;
  return /^\d+$/.test(valor) ? Number(valor) : null;
}

const PROXY_INVALIDO =
  "No se puede iniciar el servidor: TRUST_PROXY debe ser el número de proxies de confianza (0, 1, 2…).";

module.exports = { saltosDeProxy, PROXY_INVALIDO };
