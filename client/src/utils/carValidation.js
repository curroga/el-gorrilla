// The same required fields the server checks (POST/PATCH /api/car answer 400
// without them), checked first so the user sees why instead of a failed request.
export function carFormError({ modelo, matricula }) {
  if (!modelo || modelo.trim() === '') return 'El modelo es obligatorio'
  if (!matricula || matricula.trim() === '') return 'La matrícula es obligatoria'
  return ''
}
