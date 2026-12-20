// Mismas reglas que el servidor (server/routes/cars.routes.js): la matrícula se
// guarda en mayúsculas sin espacios ni guiones. La validación la hace el servidor.
export const AYUDA_MATRICULA = 'De 4 a 10 letras y números, con al menos un número. Ej.: 1234 BCD'

export const normalizarMatricula = (matricula) => matricula.toUpperCase().replace(/[\s-]/g, '')
