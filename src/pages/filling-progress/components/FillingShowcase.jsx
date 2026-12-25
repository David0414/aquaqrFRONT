import React from "react";

// Espacio de exhibición de la pantalla de llenado.
// Hoy muestra el garrafón llenándose; está pensado para que después se agreguen
// otras piezas (mascota, promociones, mensajes comerciales) como nuevas "escenas".
const SCENES = {
  garrafon: GarrafonScene,
};

export default function FillingShowcase({ scene = "garrafon", progress = 0, isActive = false, targetLiters }) {
  const Scene = SCENES[scene] || GarrafonScene;
  return (
    <section className="filling-showcase" aria-label="Animación de llenado">
      <Scene progress={progress} isActive={isActive} targetLiters={targetLiters} />
    </section>
  );
}

// Garrafón de 20 L: plástico azul translúcido, costillas, tapa con estrías y agua con volumen.
const BODY = "M84 40 h32 v6 q0 4 5 6 l18 6 q23 8 23 34 v118 q0 20 -20 22 q-40 4 -84 0 q-20 -2 -20 -22 v-118 q0 -26 23 -34 l18 -6 q5 -2 5 -6 z";

function GarrafonScene({ progress, isActive, targetLiters }) {
  const pct = Math.max(0, Math.min(100, Number(progress) || 0));
  const top = 56, bottom = 230;
  const level = bottom - ((bottom - top) * pct) / 100;
  const ribs = [108, 142, 176, 206];
  return (
    <div className={`garrafon-scene${isActive ? " is-active" : ""}`}>
      <svg viewBox="0 0 200 258" className="garrafon-svg" role="img" aria-label={`Garrafón al ${Math.round(pct)}%`}>
        <defs>
          <clipPath id="g-body"><path d={BODY} /></clipPath>
          {/* Plástico: más oscuro en las orillas, claro al centro, como un cilindro */}
          <linearGradient id="g-plastic" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#9fc9e6" stopOpacity="0.85" />
            <stop offset="0.22" stopColor="#d9eefb" stopOpacity="0.55" />
            <stop offset="0.55" stopColor="#eef8ff" stopOpacity="0.4" />
            <stop offset="1" stopColor="#8bbbdc" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="g-water" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#0e5ea8" />
            <stop offset="0.25" stopColor="#2b93db" />
            <stop offset="0.5" stopColor="#4fb3ec" />
            <stop offset="0.8" stopColor="#2386d2" />
            <stop offset="1" stopColor="#0b4f93" />
          </linearGradient>
          <linearGradient id="g-depth" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.15" />
            <stop offset="1" stopColor="#06396e" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id="g-cap" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#0b4a8c" /><stop offset="0.4" stopColor="#2f86d6" /><stop offset="0.7" stopColor="#1a68b5" /><stop offset="1" stopColor="#0a3f78" />
          </linearGradient>
          <radialGradient id="g-shadow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#0b3a66" stopOpacity="0.35" /><stop offset="1" stopColor="#0b3a66" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse cx="100" cy="248" rx="70" ry="7" fill="url(#g-shadow)" />

        <g clipPath="url(#g-body)">
          <rect x="0" y="0" width="200" height="258" fill="url(#g-plastic)" />
          <g className="garrafon-fill" style={{ transform: `translateY(${level}px)` }}>
            <rect x="0" y="4" width="200" height="260" fill="url(#g-water)" />
            <rect x="0" y="4" width="200" height="260" fill="url(#g-depth)" />
            <path className="garrafon-wave garrafon-wave-back" d="M-200 4 q25 -6 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 v8 h-500 z" />
            <ellipse cx="100" cy="5" rx="66" ry="4.5" className="garrafon-surface" />
            <circle className="garrafon-bubble b1" cx="70" cy="120" r="2.6" />
            <circle className="garrafon-bubble b2" cx="112" cy="150" r="2" />
            <circle className="garrafon-bubble b3" cx="135" cy="110" r="3" />
            <circle className="garrafon-bubble b4" cx="92" cy="170" r="1.8" />
          </g>
          {/* Costillas: sombra arriba, brillo abajo, curvadas como un cilindro */}
          {ribs.map((y) => (
            <g key={y}>
              <path d={`M30 ${y} Q100 ${y + 7} 170 ${y}`} className="garrafon-rib-dark" />
              <path d={`M30 ${y + 3} Q100 ${y + 10} 170 ${y + 3}`} className="garrafon-rib-light" />
            </g>
          ))}
          {/* Brillos del plástico */}
          <rect x="52" y="70" width="9" height="150" rx="4.5" className="garrafon-gloss" />
          <rect x="65" y="80" width="3" height="130" rx="1.5" className="garrafon-gloss garrafon-gloss-thin" />
          <rect x="146" y="78" width="4" height="135" rx="2" className="garrafon-gloss garrafon-gloss-thin" />
        </g>
        <path d={BODY} className="garrafon-outline" />
        {/* Base con aro */}
        <path d="M44 232 q56 6 112 0" className="garrafon-base" />

        {/* Chorro que cae desde la boquilla */}
        {pct < 100 && <rect className="garrafon-stream" x="96.5" y="0" width="7" height={Math.max(0, level + 4)} rx="3.5" />}

        {/* Boca abierta mientras se llena; la tapa se pone al terminar */}
        <rect x="80" y="34" width="40" height="8" rx="2.5" fill="#6aa7d3" opacity="0.9" />
        <ellipse cx="100" cy="34.5" rx="17" ry="2.6" fill="#24557f" opacity="0.55" />
        <g className={`garrafon-cap${pct >= 100 ? " is-on" : ""}`}>
          <rect x="79" y="14" width="42" height="26" rx="4" fill="url(#g-cap)" />
          {[85, 92, 99, 106, 113].map((x) => <rect key={x} x={x} y="17" width="2" height="20" rx="1" className="garrafon-cap-ridge" />)}
          <rect x="77" y="36" width="46" height="6" rx="2" fill="#0a3f78" />
          <rect x="82" y="15" width="10" height="3" rx="1.5" fill="#ffffff" opacity="0.35" />
        </g>

        <text x="134" y="200" textAnchor="middle" className="garrafon-label">{targetLiters ? `${targetLiters} L` : ""}</text>
      </svg>
      <div className="garrafon-pct"><strong>{Math.round(pct)}%</strong><span>{pct >= 100 ? "¡Listo!" : isActive ? "Llenando" : "En pausa"}</span></div>
    </div>
  );
}
