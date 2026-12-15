// Opciones de la bitácora en PDF (COFEPRIS).
export const LOGBOOK_SECTIONS = [
  { key: 'maintenance', label: 'Mantenimiento (filtros, membrana, UV, retrolavados, suavizador)' },
  { key: 'sanitization', label: 'Limpieza y sanitización (con fotos)' },
  { key: 'lab', label: 'Análisis de agua (laboratorio)' },
];

export function validateLogbookOptions({ sections, preset, from, to }, today = new Date().toISOString().slice(0, 10)) {
  if (!sections?.length) return 'Elige al menos una bitácora';
  if (preset !== 'custom') return null;
  if (!from || !to) return 'Elige las fechas del periodo';
  if (from > to) return 'La fecha inicial debe ser anterior a la final';
  if (from > today) return 'La fecha inicial no puede ser futura';
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000;
  if (days > 731) return 'El periodo máximo es de 2 años';
  return null;
}

export function buildLogbookQuery({ sections, preset, from, to }) {
  const params = new URLSearchParams({ sections: sections.join(','), preset });
  if (preset === 'custom') { params.set('from', from); params.set('to', to); }
  return params.toString();
}

export function logbookFileName(machine, now = new Date()) {
  const name = String(machine?.name || machine?.id || 'maquina').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'maquina';
  return `Bitacora-${name}-${now.toISOString().slice(0, 10)}.pdf`;
}
