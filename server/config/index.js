const express = require("express");
// registro de peticiones en la terminal
const logger = require("morgan");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const { saltosDeProxy, PROXY_INVALIDO } = require("./proxy");

// orígenes del cliente separados por comas (producción, vistas previas…);
// se ignoran los espacios y la barra final
const ORIGENES = (process.env.ORIGIN || "http://localhost:3000")
  .split(",")
  .map((origen) => origen.trim().replace(/\/+$/, ""))
  .filter(Boolean);

// La API solo devuelve datos: sus respuestas no pueden cargar nada, ni mostrarse
// dentro de otra página, ni interpretarse como otro tipo de contenido
function cabecerasDeSeguridad(req, res, next) {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
  });
  next();
}

// tokens y datos de la cuenta: ni el navegador ni un proxy guardan la respuesta
function sinCache(req, res, next) {
  res.set("Cache-Control", "no-store");
  next();
}

// Middleware configuration
module.exports = (app) => {
  app.disable("x-powered-by");
  // antes que CORS y los lectores de cuerpo: también en preflights y errores
  app.use(cabecerasDeSeguridad);
  app.use("/api/auth", sinCache);

  // proxies de confianza delante de la API (TRUST_PROXY, por defecto 0): req.ip
  // es la IP real del cliente y la usan los límites por IP
  const saltos = saltosDeProxy();
  if (saltos === null) throw new Error(PROXY_INVALIDO);
  app.set("trust proxy", saltos);

  // solo se aceptan peticiones del frontend (ORIGIN)
  app.use(cors({ origin: ORIGENES }));

  app.use(logger("dev"));

  // para leer el body de las peticiones
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
};
