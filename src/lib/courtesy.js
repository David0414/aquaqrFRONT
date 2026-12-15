// src/lib/courtesy.js
// Despacho de cortesía en curso (lo autoriza el administrador o el socio). Se guarda en la sesión del navegador
// para que el flujo normal de llenado lo use: litros fijos y sin cobro.
const KEY = 'agua24.courtesyDispense';

export function saveActiveCourtesy(courtesy) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({
      id: courtesy.id, machineId: courtesy.machineId, liters: Number(courtesy.liters),
      reason: courtesy.reason, customerName: courtesy.customerName || null,
      expiresAt: courtesy.expiresAt ? new Date(courtesy.expiresAt).getTime() : Date.now() + 30 * 60 * 1000,
    }));
  } catch { /* sin almacenamiento: el despacho sigue siendo normal */ }
}

export function getActiveCourtesy(machineId) {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const courtesy = JSON.parse(raw);
    if (!courtesy?.id || !(courtesy.expiresAt > Date.now())) { window.sessionStorage.removeItem(KEY); return null; }
    if (machineId && String(courtesy.machineId).toUpperCase() !== String(machineId).toUpperCase()) return null;
    return courtesy;
  } catch { return null; }
}

export function clearActiveCourtesy() {
  try { window.sessionStorage.removeItem(KEY); } catch { /* nada */ }
}
