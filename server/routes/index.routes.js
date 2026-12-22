const router = require("express").Router();
const mongoose = require("mongoose");

router.get("/", (req, res, next) => {
  res.json("All good in here");
});

// chequeo de salud para el hosting: 200 solo si MongoDB está conectado
router.get("/salud", (req, res) => {
  if (mongoose.connection.readyState === 1) {
    res.json({ estado: "ok", mongo: "conectado" });
  } else {
    res.status(503).json({ estado: "error", mongo: "desconectado" });
  }
});

const authRoutes = require("./auth.routes")
router.use("/auth", authRoutes)

const callesRoutes = require("./calle.routes")
router.use("/calle", callesRoutes)

const carsRoutes = require("./cars.routes")
router.use("/car", carsRoutes)

module.exports = router;
