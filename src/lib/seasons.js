// Temporadas de la app (hora de la Ciudad de México). Fuera de estas fechas
// todo regresa solo a lo normal. Para una temporada nueva, agrégala aquí.
export const SEASONS = [
  {
    name: 'navidad',
    from: '2026-12-01T06:00:00Z', // 1 dic 2026, 00:00 CDMX
    until: '2027-01-04T06:00:00Z', // termina el 3 ene 2027 a las 23:59 CDMX; luego sigue Reyes
    greeting: '¡Felices fiestas! te desea Agua/24',
    effect: 'snow',
    // Personaje que aparece una vez por visita en la pantalla principal.
    mascot: { src: '/seasonal/reno-navidad.webp', durationMs: 6250, label: 'Reno navideño' },
  },
  {
    name: 'reyes',
    from: '2027-01-04T06:00:00Z', // 4 ene 2027, 00:00 CDMX
    until: '2027-01-08T06:00:00Z', // termina el 7 ene 2027 a las 23:59 CDMX
    greeting: '¡Feliz Día de Reyes! te desea Agua/24',
    mascot: { src: '/seasonal/reyes-magos.webp', durationMs: 6200, label: 'Reyes Magos' },
  },
];

export function activeSeason(now = Date.now()) {
  return SEASONS.find((season) => now >= Date.parse(season.from) && now < Date.parse(season.until)) || null;
}
