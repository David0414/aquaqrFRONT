export const CALIBRATION_VOLUME_ML = 20000;

export function offsetFromCalibration(pulsesPerLiter, basePulsesPerLiter) {
  return Math.round((Number(pulsesPerLiter) / Number(basePulsesPerLiter) - 1) * CALIBRATION_VOLUME_ML);
}

export function calibrationFromOffset(offsetMl, basePulsesPerLiter) {
  if (String(offsetMl).trim() === '') throw new Error('Ingresa el desfase en mililitros');
  const offset = Number(offsetMl), base = Number(basePulsesPerLiter);
  const result = Math.round(base * (1 + offset / CALIBRATION_VOLUME_ML));
  if (!Number.isFinite(offset) || !Number.isFinite(base) || base <= 0 || result <= 0 || !Number.isSafeInteger(result)) {
    throw new Error('El desfase debe producir un volumen mayor que cero');
  }
  return result;
}

// Prueba de llenado: se pidió `requestedMl` y salieron `measuredMl` reales.
// Si salió de menos hay que contar más pulsos por litro, y al revés.
export function calibrationFromFillTest(currentPulsesPerLiter, requestedMl, measuredMl) {
  if (String(measuredMl ?? '').trim() === '') throw new Error('Escribe cuántos mililitros salieron');
  const current = Number(currentPulsesPerLiter), requested = Number(requestedMl), measured = Number(measuredMl);
  if (!Number.isFinite(current) || current <= 0) throw new Error('No hay un ajuste actual para esta máquina');
  if (!Number.isFinite(requested) || requested <= 0) throw new Error('Elige cuánto agua pediste');
  if (!Number.isFinite(measured) || measured <= 0) throw new Error('Los mililitros medidos deben ser mayores que cero');
  if (measured < requested * 0.5 || measured > requested * 1.5) throw new Error('La medición se aleja demasiado de lo pedido; revisa los mililitros');
  const result = Math.round(current * requested / measured);
  if (!Number.isSafeInteger(result) || result < 1 || result > 65535) throw new Error('El ajuste calculado está fuera de rango');
  return result;
}
