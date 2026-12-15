// Convierte una foto del celular en JPEG ligero (data URL) antes de subirla.
export function imageFileToDataUrl(file, { maxSide = 1280, quality = 0.7 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) { reject(new Error('Selecciona una imagen')); return; }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen')); };
    image.src = url;
  });
}

// Lee un PDF (o imagen) tal cual como data URL.
export function fileToDataUrl(file, maxBytes = 4.5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    if (!file) { reject(new Error('Selecciona un archivo')); return; }
    if (file.size > maxBytes) { reject(new Error('El archivo pesa más de 4 MB')); return; }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(file);
  });
}

// Abre un data URL (PDF o imagen) en otra pestaña.
export function openDataUrl(dataUrl) {
  const [meta, base64] = String(dataUrl).split(',');
  const type = /data:([^;]+)/.exec(meta)?.[1] || 'application/octet-stream';
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export const SANITIZATION_ITEMS = [
  { key: 'boquilla', label: 'Boquilla' },
  { key: 'ventana', label: 'Ventana y puerta' },
  { key: 'cubiculo', label: 'Cubículo de acero' },
  { key: 'exterior', label: 'Exterior de la máquina' },
];

export const LEVEL_LABELS = {
  OK: { label: 'Al día', tone: 'ok' },
  DUE: { label: 'Toca hoy', tone: 'due' },
  LATE: { label: 'Atrasada', tone: 'late' },
  CRITICAL: { label: 'Atrasada', tone: 'critical' },
};

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function lateText(daysLate) {
  if (daysLate === null || daysLate === undefined) return 'Sin registros';
  if (daysLate < 0) return `Faltan ${Math.abs(daysLate)} día(s)`;
  if (daysLate === 0) return 'Toca hoy';
  return `${daysLate} día(s) de atraso`;
}
