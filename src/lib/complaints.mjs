// Quejas de clientes: textos y utilidades compartidas entre la app del cliente y el panel.
export const COMPLAINT_REASONS = [
  { key: 'NO_WATER', label: 'Me cobró y no salió agua', icon: 'Droplet' },
  { key: 'LESS_WATER', label: 'Salió menos agua', icon: 'GlassWater' },
  { key: 'OVERCHARGED', label: 'Me cobró de más', icon: 'Receipt' },
  { key: 'MACHINE_NOT_RESPONDING', label: 'La máquina no responde', icon: 'WifiOff' },
  { key: 'OTHER', label: 'Otro problema', icon: 'MessageSquare' },
];

export const COMPLAINT_STATUS = {
  RECEIVED: { label: 'Recibida', tone: 'amber' },
  IN_REVIEW: { label: 'En revisión', tone: 'blue' },
  RESOLVED: { label: 'Resuelta', tone: 'green' },
};

export const reasonLabel = (key) => COMPLAINT_REASONS.find((item) => item.key === key)?.label || key;

export function formatComplaintDate(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

// Teléfono mexicano a 10 dígitos (quita lada 52 si viene).
export function cleanPhone(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('52')) digits = digits.slice(2);
  return digits.length === 10 ? digits : '';
}

// Liga para escribirle al cliente por WhatsApp desde el teléfono de quien atiende.
export function whatsappLink(complaint, machineName) {
  const phone = cleanPhone(complaint?.contactPhone);
  if (!phone) return '';
  const day = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', day: '2-digit', month: '2-digit' }).format(new Date(complaint.createdAt));
  const text = `Hola, somos Agua/24. Recibimos tu queja de la máquina ${machineName || complaint.machineId} del ${day} (${reasonLabel(complaint.reason)}). Te escribimos para ayudarte.`;
  return `https://wa.me/52${phone}?text=${encodeURIComponent(text)}`;
}

// Reduce la foto a JPEG (máx. 1280 px) para que pese poco.
export function compressPhoto(file, maxSide = 1280, quality = 0.72) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) { reject(new Error('Elige una imagen')); return; }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la foto'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('No se pudo abrir la foto'));
      image.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
