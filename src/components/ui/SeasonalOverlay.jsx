import React, { useEffect, useRef, useState } from 'react';
import { activeSeason } from '../../lib/seasons';

// Nieve discreta sobre la pantalla: no bloquea toques, se detiene si la app
// está en segundo plano y no aparece si el celular pide reducir movimiento.
function Snow() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const ctx = canvas.getContext('2d');
    let width = 0, height = 0, frame = 0, last = performance.now();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      width = window.innerWidth; height = window.innerHeight;
      canvas.width = width * ratio; canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    const count = Math.round(Math.min(45, Math.max(20, (width * height) / 14000)));
    const flakes = Array.from({ length: count }, () => ({
      x: Math.random() * width, y: Math.random() * height,
      r: 1.8 + Math.random() * 3, speed: 18 + Math.random() * 32,
      drift: Math.random() * Math.PI * 2, sway: 8 + Math.random() * 16, alpha: 0.7 + Math.random() * 0.3,
    }));
    const draw = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.speed * dt; f.drift += dt * 0.8;
        const x = f.x + Math.sin(f.drift) * f.sway;
        if (f.y > height + 6) { f.y = -6; f.x = Math.random() * width; }
        ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${f.alpha})`;
        ctx.shadowColor = 'rgba(70,125,180,0.85)'; ctx.shadowBlur = 4;
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    const onVisibility = () => { cancelAnimationFrame(frame); if (!document.hidden) { last = performance.now(); frame = requestAnimationFrame(draw); } };
    frame = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVisibility); };
  }, []);
  return <canvas ref={ref} aria-hidden="true" style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 40 }} />;
}

export function SeasonalGreeting() {
  const season = activeSeason();
  if (!season?.greeting) return null;
  return (
    <div className={`seasonal-greeting seasonal-greeting--${season.name}`} role="note">
      <span aria-hidden="true">✨</span> {season.greeting} <span aria-hidden="true">✨</span>
    </div>
  );
}

// Personaje de temporada (animación con fondo transparente). Cada vez que el
// cliente llega a la pantalla principal sale dos veces: al entrar y otra vez
// 4 segundos después de terminar. Volver a la app desde segundo plano no lo repite.
const MASCOT_RUNS = 2;
const MASCOT_GAP_MS = 4000;

// La animación se descarga una sola vez y se guarda en memoria; cada pasada
// usa una copia local para que arranque desde el primer cuadro sin volver a
// descargar ni cortarse.
const mascotCache = new Map();
function loadMascot(src) {
  if (!mascotCache.has(src)) {
    mascotCache.set(src, fetch(src).then((res) => {
      if (!res.ok) throw new Error('mascot');
      return res.blob();
    }).catch((error) => { mascotCache.delete(src); throw error; }));
  }
  return mascotCache.get(src);
}

function Mascot({ season }) {
  const [url, setUrl] = useState(null);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    let cancelled = false;
    let timer;
    let blob;
    let current;
    const { durationMs } = season.mascot;
    const show = (n) => {
      if (cancelled) return;
      if (current) URL.revokeObjectURL(current);
      current = URL.createObjectURL(blob);
      setUrl(current); setRun(n);
    };
    const hide = () => { if (!cancelled) setUrl(null); };
    loadMascot(season.mascot.src).then((data) => {
      if (cancelled) return;
      blob = data;
      // Pasada 1 al entrar; pasada 2, 4 s después de que termina la primera.
      timer = setTimeout(() => {
        show(1);
        timer = setTimeout(() => {
          hide();
          if (MASCOT_RUNS < 2) return;
          timer = setTimeout(() => {
            show(2);
            timer = setTimeout(hide, durationMs + 300);
          }, MASCOT_GAP_MS);
        }, durationMs + 300);
      }, 800);
    }).catch(() => {});
    return () => { cancelled = true; clearTimeout(timer); if (current) URL.revokeObjectURL(current); };
  }, [season.mascot]);
  if (!url) return null;
  return <img key={run} src={url} alt="" aria-hidden="true" className="seasonal-mascot" decoding="sync" />;
}

export default function SeasonalOverlay() {
  const season = activeSeason();
  if (!season) return null;
  return (
    <>
      {season.effect === 'snow' && <Snow />}
      {season.mascot && <Mascot season={season} />}
    </>
  );
}
