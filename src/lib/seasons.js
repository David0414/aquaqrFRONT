// Temporadas de la app (hora de la Ciudad de México). Fuera de estas fechas
// todo regresa solo a lo normal. Para una temporada nueva, agrégala aquí.
export const SEASONS = [
  {
    name: 'navidad',
    from: '2026-12-01T06:00:00Z', // 1 dic 2026, 00:00 CDMX
    until: '2027-01-07T06:00:00Z', // termina el 6 ene 2027 a las 23:59 CDMX (Día de Reyes)
    greeting: '¡Felices fiestas! te desea Agua/24',
    effect: 'snow',
    // Personaje que aparece una vez por visita en la pantalla principal.
    mascot: { src: '/seasonal/reno-navidad.webp', durationMs: 6250, label: 'Reno navideño' },
  },
];

export function activeSeason(now = Date.now()) {
  return SEASONS.find((season) => now >= Date.parse(season.from) && now < Date.parse(season.until)) || null;
}
