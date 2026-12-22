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

// Middleware configuration
module.exports = (app) => {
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
