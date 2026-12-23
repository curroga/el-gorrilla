const { Schema, model, default: mongoose } = require("mongoose");

const userSchema = new Schema(
  {
    username: {
      type: String,
      trim: true,
      // el login es por username: debe identificar a un único usuario
      required: [true, "El nombre de usuario es obligatorio"],
      unique: true
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      required: [true, 'Password is required.']
    },
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user"
    },
    favoritos: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "Calles"
    }],
    // uso interno: cada alta de coche, aparcamiento, salida y aviso lo incrementa dentro
    // de su transacción (usarCuenta) para que choque con otra alta (máximo de coches) y
    // con el borrado de la cuenta. No se envía al cliente.
    carsVersion: {
      type: Number,
      select: false
    },
    // uso interno: cambiar la contraseña lo incrementa. Cada token lleva el valor que
    // tenía al emitirse y deja de valer si ya no coincide (ausente = 0).
    sessionVersion: {
      type: Number,
      select: false
    }
  },
  {
    // añade createdAt y updatedAt
    timestamps: true
  }
);

const User = model("User", userSchema);

module.exports = User;
