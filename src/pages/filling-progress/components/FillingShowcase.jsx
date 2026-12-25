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

function GarrafonScene({ progress, isActive, targetLiters }) {
  const pct = Math.max(0, Math.min(100, Number(progress) || 0));
  // Zona llenable dentro del garrafón (en coordenadas del SVG)
  const top = 58, bottom = 228;
  const level = bottom - ((bottom - top) * pct) / 100;
  return (
    <div className={`garrafon-scene${isActive ? " is-active" : ""}`}>
      <svg viewBox="0 0 200 250" className="garrafon-svg" role="img" aria-label={`Garrafón al ${Math.round(pct)}%`}>
        <defs>
          <clipPath id="garrafon-body">
            <path d="M78 22 h44 v14 q0 6 6 8 q34 10 34 44 v120 q0 22 -22 22 h-80 q-22 0 -22 -22 v-120 q0 -34 34 -44 q6 -2 6 -8 z" />
          </clipPath>
          <linearGradient id="garrafon-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#5cc8f2" />
            <stop offset="1" stopColor="#1677c9" />
          </linearGradient>
          <linearGradient id="garrafon-glass" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="0.35" stopColor="#ffffff" stopOpacity="0.05" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0.25" />
          </linearGradient>
        </defs>

        <g clipPath="url(#garrafon-body)">
          <rect x="0" y="0" width="200" height="250" fill="#eaf6fd" />
          <g className="garrafon-fill" style={{ transform: `translateY(${level}px)` }}>
            <path className="garrafon-wave garrafon-wave-back" d="M-200 6 q25 -8 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 v260 h-500 z" />
            <path className="garrafon-wave garrafon-wave-front" d="M-200 8 q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 v260 h-500 z" fill="url(#garrafon-water)" />
            <circle className="garrafon-bubble b1" cx="70" cy="120" r="3" />
            <circle className="garrafon-bubble b2" cx="110" cy="150" r="2.4" />
            <circle className="garrafon-bubble b3" cx="135" cy="110" r="3.4" />
            <circle className="garrafon-bubble b4" cx="90" cy="170" r="2" />
          </g>
          {/* Costillas del garrafón */}
          <g className="garrafon-ribs">
            <path d="M40 120 h120" /><path d="M40 165 h120" /><path d="M40 205 h120" />
          </g>
          <rect x="0" y="0" width="200" height="250" fill="url(#garrafon-glass)" />
        </g>
        <path className="garrafon-outline" d="M78 22 h44 v14 q0 6 6 8 q34 10 34 44 v120 q0 22 -22 22 h-80 q-22 0 -22 -22 v-120 q0 -34 34 -44 q6 -2 6 -8 z" />
        {/* Chorro que cae desde la boquilla */}
        {pct < 100 && <rect className="garrafon-stream" x="96" y="0" width="8" height={Math.max(0, level + 4)} rx="4" />}
        <rect className="garrafon-neck" x="74" y="14" width="52" height="10" rx="3" />
        <text x="100" y="246" textAnchor="middle" className="garrafon-label">{targetLiters ? `${targetLiters} L` : ""}</text>
      </svg>
      <div className="garrafon-pct"><strong>{Math.round(pct)}%</strong><span>{pct >= 100 ? "¡Listo!" : isActive ? "Llenando" : "En pausa"}</span></div>
    </div>
  );
}
