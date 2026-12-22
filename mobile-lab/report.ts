type ReportView = {
  transitions: string[];
  history: { time: string; speed: string; accuracy: string }[];
};

// Texto para «Compartir resultados». Solo usa horas, estados, velocidades y precisión:
// nunca recibe ni copia coordenadas, aunque la vista en directo las tenga.
export function buildReport(mode: string, { transitions, history }: ReportView) {
  return [
    'Gorrilla Lab · resultados de la prueba',
    `Modo: ${mode}`,
    '',
    `Transiciones (${transitions.length})`,
    ...(transitions.length ? transitions : ['Sin transiciones']),
    '',
    `Lecturas (${history.length}): hora · velocidad · precisión horizontal`,
    ...(history.length
      ? history.map(({ time, speed, accuracy }) => `${time} · ${speed} · ${accuracy}`)
      : ['Sin lecturas']),
  ].join('\n');
}
