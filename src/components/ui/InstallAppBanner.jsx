import React, { useEffect, useState } from 'react';

// Aviso para agregar AGUA/24 a la pantalla de inicio del celular.
// Android/Chrome: usa el aviso nativo de instalación.
// iPhone/Safari: muestra cómo hacerlo con el botón Compartir.
const DISMISS_KEY = 'agua24InstallDismissedAt';
const INSTALLED_KEY = 'agua24AppInstalled';
const DISMISS_DAYS = 7;

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function markInstalled() {
  try { window.localStorage.setItem(INSTALLED_KEY, '1'); } catch { /* sin almacenamiento */ }
}

function alreadyInstalled() {
  try { return window.localStorage.getItem(INSTALLED_KEY) === '1'; } catch { return false; }
}

function recentlyDismissed() {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY) || 0);
    return at && Date.now() - at < DISMISS_DAYS * 86400000;
  } catch { return false; }
}

export default function InstallAppBanner() {
  const [prompt, setPrompt] = useState(null);
  const [showIos, setShowIos] = useState(false);
  const [hidden, setHidden] = useState(() => {
    if (isStandalone()) { markInstalled(); return true; }
    return alreadyInstalled() || recentlyDismissed();
  });

  useEffect(() => {
    if (hidden) return undefined;
    const onPrompt = (event) => { event.preventDefault(); setPrompt(event); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    const ua = window.navigator.userAgent || '';
    const isIos = /iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua);
    if (isIos) setShowIos(true);
    const onInstalled = () => { markInstalled(); setHidden(true); };
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [hidden]);

  const dismiss = () => {
    try { window.localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* sin almacenamiento */ }
    setHidden(true);
  };

  const install = async () => {
    if (!prompt) return;
    prompt.prompt();
    const choice = await prompt.userChoice.catch(() => null);
    if (choice?.outcome === 'accepted') markInstalled();
    setPrompt(null);
    setHidden(true);
  };

  if (hidden || (!prompt && !showIos)) return null;

  return (
    <div style={{ position: 'fixed', left: 12, right: 12, bottom: 12, zIndex: 9999, background: '#fff', borderRadius: 16,
      boxShadow: '0 10px 30px rgba(15,23,42,0.18)', border: '1px solid rgba(15,23,42,0.08)', padding: '12px 14px',
      display: 'flex', alignItems: 'center', gap: 12, maxWidth: 520, margin: '0 auto' }}>
      <img src="/icons/icon-192.png" alt="" width={40} height={40} style={{ borderRadius: 10, flexShrink: 0 }} />
      <div style={{ flex: 1, fontSize: 13, color: '#0f172a', lineHeight: 1.35 }}>
        <strong style={{ display: 'block', fontSize: 14 }}>Agrega AGUA/24 a tu celular</strong>
        {prompt
          ? 'Ten la app a un toque desde tu pantalla de inicio.'
          : <>Toca <b>Compartir</b> (el cuadro con flecha) y luego <b>“Agregar a inicio”</b>.</>}
      </div>
      {!prompt && (
        <button type="button" onClick={() => { markInstalled(); setHidden(true); }} style={{ background: '#1E3F7A', color: '#fff', border: 0,
          borderRadius: 10, padding: '9px 10px', fontWeight: 600, fontSize: 12 }}>Ya lo agregué</button>
      )}
      {prompt && (
        <button type="button" onClick={install} style={{ background: '#1E3F7A', color: '#fff', border: 0, borderRadius: 10,
          padding: '9px 12px', fontWeight: 600, fontSize: 13 }}>Agregar</button>
      )}
      <button type="button" onClick={dismiss} aria-label="Cerrar" style={{ background: 'transparent', border: 0, fontSize: 20,
        color: '#64748b', padding: 4, lineHeight: 1 }}>×</button>
    </div>
  );
}
