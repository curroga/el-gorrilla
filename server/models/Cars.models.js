const mongoose = require("mongoose")

const MAX_MODELO = 50
const MAX_COLOR = 30

const carsSchema = new mongoose.Schema (
  {
  modelo: {
    type: String,
    required: [true, "El modelo es obligatorio"],
    maxlength: [MAX_MODELO, `El modelo no puede superar los ${MAX_MODELO} caracteres`]
  },
  matricula: {
    type: String,
    required: [true, "La matrícula es obligatoria"]
  },
  color: {
    type: String,
    maxlength: [MAX_COLOR, `El color no puede superar los ${MAX_COLOR} caracteres`]
  },
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User"
  },
  aparcadoDesde: {
    type: Date,
    select: false
  },
  // uso interno: cada aparcamiento lo incrementa dentro de su transacción para
  // que dos operaciones sobre el mismo coche choquen. No se envía al cliente.
  parkVersion: {
    type: Number,
    select: false
  },
  // uso interno: true si la API guardó la matrícula ya normalizada y validada.
  // Solo esos coches entran en el índice único por dueño; los datos anteriores
  // no se migran y no bloquean el arranque al crear el índice. No se envía al cliente.
  matriculaNormalizada: {
    type: Boolean,
    select: false
  }
 },
 {
    timestamps: true
 }
);

// un usuario no repite matrícula (comparación ya normalizada); dos usuarios sí
// pueden. El índice hace segura la regla frente a altas o ediciones simultáneas.
carsSchema.index(
  { owner: 1, matricula: 1 },
  { unique: true, partialFilterExpression: { matriculaNormalizada: true } }
);

const Cars = mongoose.model("Cars", carsSchema);

module.exports = Cars
module.exports.MAX_MODELO = MAX_MODELO
module.exports.MAX_COLOR = MAX_COLOR
