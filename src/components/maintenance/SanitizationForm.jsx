import React, { useState } from 'react';
import Icon from '../AppIcon';
import { imageFileToDataUrl, SANITIZATION_ITEMS } from '../../lib/maintenanceMedia';

// Registro de sanitización semanal: 3 casillas + 1 o 2 fotos. Se usa en el panel y en la app del encargado.
export default function SanitizationForm({ onSubmit, compact = false }) {
  const [checklist, setChecklist] = useState({ boquilla: false, ventana: false, cubiculo: false, exterior: false });
  const [photos, setPhotos] = useState([]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState(false);

  const addPhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try { const data = await imageFileToDataUrl(file); setPhotos((current) => [...current, data].slice(0, 2)); setError(''); }
    catch (failure) { setError(failure.message); }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!SANITIZATION_ITEMS.every((item) => checklist[item.key])) { setError('Marca todas las zonas sanitizadas'); return; }
    if (!photos.length) { setError('Agrega al menos una foto donde se vea el producto que usas'); return; }
    setBusy(true); setError('');
    try { await onSubmit({ checklist, photos, notes }); setDone(true); }
    catch (failure) { setError(failure.message || 'No se pudo enviar el registro'); }
    finally { setBusy(false); }
  };

  if (done) return <div className="mt-success" role="status"><Icon name="CircleCheck" size={22} /><div><strong>Sanitización registrada</strong><span>Gracias. La máquina queda al día.</span></div></div>;

  return <form className={`mt-form ${compact ? 'mt-compact' : ''}`} onSubmit={submit}>
    <fieldset className="mt-checks"><legend>Zonas sanitizadas</legend>
      {SANITIZATION_ITEMS.map((item) => <label key={item.key} className="mt-check">
        <input type="checkbox" checked={checklist[item.key]} onChange={(event) => { setChecklist((current) => ({ ...current, [item.key]: event.target.checked })); setError(''); }} />
        <span>{item.label}</span>
      </label>)}
    </fieldset>
    <div className="mt-photos-label">Fotos (1 o 2)</div>
    <div className="mt-photos">
      {photos.map((photo, index) => <div className="mt-photo" key={index}>
        <img src={photo} alt={`Foto ${index + 1} de la sanitización`} />
        <button type="button" aria-label={`Quitar foto ${index + 1}`} onClick={() => setPhotos((current) => current.filter((_, i) => i !== index))}><Icon name="X" size={14} /></button>
      </div>)}
      {photos.length < 2 && <label className="mt-photo-add"><Icon name="Camera" size={22} /><span>Tomar foto</span>
        <input type="file" accept="image/*" capture="environment" onChange={addPhoto} hidden /></label>}
    </div>
    <p className="mt-hint">Que se vea el producto que usas para sanitizar.</p>
    <label className="mt-notes"><span>Nota (opcional)</span><textarea rows={2} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
    {error && <p className="mt-error" role="alert">{error}</p>}
    <button className="mt-submit" type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Enviar registro'}</button>
  </form>;
}
