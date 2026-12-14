import React, { useRef, useState } from 'react';

// Fotos reales de la máquina: la misma hoja de 24 cuadros (6 x 4) del giro 360° de agua24.com.mx.
const SPRITE_URL = '/assets/images/maquina-360.webp';
const COLS = 6, ROWS = 4, FRAMES = COLS * ROWS;

function frameStyle(frame) {
  const index = ((frame % FRAMES) + FRAMES) % FRAMES;
  return {
    backgroundImage: `url("${SPRITE_URL}")`,
    backgroundSize: `${COLS * 100}% ${ROWS * 100}%`,
    backgroundPosition: `${(index % COLS) * (100 / (COLS - 1))}% ${Math.floor(index / COLS) * (100 / (ROWS - 1))}%`,
  };
}

export default function MachineModel({ machine, online = false, interactive = false, compact = false }) {
  const [frame, setFrame] = useState(0);
  const drag = useRef(null);
  const onDown = (event) => {
    if (!interactive) return;
    drag.current = { x: event.clientX, frame };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onMove = (event) => {
    if (!drag.current) return;
    setFrame(drag.current.frame - Math.round((event.clientX - drag.current.x) / 14));
  };
  const onUp = () => { drag.current = null; };
  return <div className={`machine-scene machine-photo-scene ${compact ? 'machine-scene-compact' : ''} ${interactive ? 'is-interactive' : ''}`}>
    <div className="machine-scene-ground" aria-hidden="true" />
    <div className="machine-photo" role="img" aria-label={`Máquina ${machine.id}${online ? ', en línea' : ''}`}
      style={frameStyle(frame)} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
    {interactive && <button type="button" className="machine-rotate" onClick={() => setFrame(0)} aria-label="Ver la máquina de frente">
      <span className="machine-rotate-text">{frame % FRAMES === 0 ? 'Arrastra para girarla' : 'Ver de frente'}</span> <span aria-hidden="true">↻</span></button>}
  </div>;
}
