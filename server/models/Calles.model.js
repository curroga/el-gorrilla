const mongoose = require("mongoose")

const { NUM_APARCAMIENTOS_MSG, TRAZADO_MSG } = require("./messages")

const TRAZADO_MIN_PUNTOS = 2
const TRAZADO_MAX_PUNTOS = 100

const coordenadaValida = (valor, limite) => Number.isFinite(valor) && Math.abs(valor) <= limite

// Un trazado es una lista ordenada de 2 a 100 puntos [lat, lng], solo con números:
// Number.isFinite no convierte textos.
const trazadoValido = (valor) =>
  Array.isArray(valor) &&
  valor.length >= TRAZADO_MIN_PUNTOS &&
  valor.length <= TRAZADO_MAX_PUNTOS &&
  valor.every((punto) =>
    Array.isArray(punto) && punto.length === 2 && coordenadaValida(punto[0], 90) && coordenadaValida(punto[1], 180))

const calleSchema = new mongoose.Schema ({
  name: {
    type: String,
    required: [true, "El nombre de la calle es obligatorio"]
  },
  numAparcamientos: {
    type: Number,
    required: [true, "El número de aparcamientos es obligatorio"],
    cast: NUM_APARCAMIENTOS_MSG,
    min: [0, NUM_APARCAMIENTOS_MSG],
    validate: {
      validator: Number.isInteger,
      message: NUM_APARCAMIENTOS_MSG
    }
  },
  // plazas ocupadas por coches que no usan la app; lo ajusta el admin a mano
  ocupadosExternos: {
    type: Number,
    min: 0
  },
  coches: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "Cars"
  }], 
  positionMarker: [
    { type: Number }    
  ],
  // línea de la calle en el mapa; opcional. Sin el default, Mongoose pondría [] en
  // las calles que no tienen trazado y la clave aparecería en sus respuestas.
  trazado: {
    type: [[Number]],
    default: undefined,
    validate: {
      validator: trazadoValido,
      message: TRAZADO_MSG
    }
  }

}, {
  id: false,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
})

// Antes, numOcupados se guardaba y solo lo editaba el admin a mano, así que
// ese valor equivale al ajuste manual. Si una calle aún no tiene
// ocupadosExternos, se usa el numOcupados guardado (sin migrar los datos).
// Solo cuenta un entero >= 0; cualquier otro valor guardado cuenta como 0.
// Aparcar ya no comprueba las plazas (ADR 0004): esta cuenta solo se muestra.
const plazasValidas = (value) => (Number.isInteger(value) && value >= 0 ? value : 0)

calleSchema.pre("init", function (raw) {
  if (raw && raw.ocupadosExternos == null && Number.isInteger(raw.numOcupados) && raw.numOcupados >= 0) {
    raw.ocupadosExternos = raw.numOcupados
  }
})

// La misma cuenta como expresión de MongoDB, para comprobar una regla en la propia
// escritura (sin leer antes): plazasValidas y el respaldo de pre("init").
const plazasValidasExpr = (campo) => ({
  $cond: [
    { $isNumber: campo },
    { $cond: [{ $and: [{ $gte: [campo, 0] }, { $eq: [campo, { $trunc: campo }] }] }, campo, 0] },
    0
  ]
})

const ocupadosExternosExpr = {
  $cond: [
    { $eq: [{ $ifNull: ["$ocupadosExternos", null] }, null] },
    plazasValidasExpr("$numOcupados"),
    plazasValidasExpr("$ocupadosExternos")
  ]
}

// numOcupados y numLibres no se guardan: se calculan a partir de los coches
// aparcados, del ajuste del admin y de numAparcamientos, para que no puedan
// contradecirse.
calleSchema.virtual("numOcupados").get(function () {
  return (this.coches || []).length + plazasValidas(this.ocupadosExternos)
})

calleSchema.virtual("numLibres").get(function () {
  return Math.max((this.numAparcamientos || 0) - this.numOcupados, 0)
})

const Calles = mongoose.model("Calles", calleSchema);

module.exports = Calles
module.exports.trazadoValido = trazadoValido
module.exports.plazasValidas = plazasValidas
module.exports.plazasValidasExpr = plazasValidasExpr
module.exports.ocupadosExternosExpr = ocupadosExternosExpr