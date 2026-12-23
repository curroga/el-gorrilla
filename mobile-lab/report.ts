type ReportView = {
  transitions: string[];
  history: { time: string; speed: string; accuracy: string; step: string; car: string }[];
};

// Texto para «Compartir resultados». Solo usa horas, estados, velocidades, precisión y distancias:
// nunca recibe ni copia coordenadas, aunque la vista en directo las tenga.
export function buildReport(mode: string, { transitions, history }: ReportView) {
  return [
    'Gorrilla Lab · resultados de la prueba',
    `Modo: ${mode}`,
    '',
    `Transiciones (${transitions.length})`,
    ...(transitions.length ? transitions : ['Sin transiciones']),
    '',
    `Lecturas (${history.length}): hora · velocidad · precisión horizontal · desde la lectura anterior · hasta el coche`,
    ...(history.length
      ? history.map(({ time, speed, accuracy, step, car }) => `${time} · ${speed} · ${accuracy} · ${step} · ${car}`)
      : ['Sin lecturas']),
  ].join('\n');
}
