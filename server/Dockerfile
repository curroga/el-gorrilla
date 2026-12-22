# Imagen de la API, válida para cualquier hosting de contenedores (Fly.io,
# Render, Koyeb…). No incluye ningún archivo de entorno: TOKEN_SECRET,
# MONGODB_URI, ORIGIN, TRUST_PROXY y PORT llegan del hosting
# (docs/architecture/deployment.md).
FROM node:26.15.1-trixie-slim

ENV NODE_ENV=production
WORKDIR /app

# Primero solo las dependencias, para reutilizar esta capa si no cambian
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY . .

# Sin privilegios: el usuario node de la imagen oficial
USER node

# La API escucha en PORT o, si el hosting no lo define, en 5005
EXPOSE 5005

# node directamente (no npm start): recibe SIGTERM y cierra en orden
CMD ["node", "server.js"]
