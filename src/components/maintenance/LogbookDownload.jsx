import React, { useEffect, useState } from 'react';
import Icon from '../AppIcon';
import { buildLogbookQuery, LOGBOOK_SECTIONS, logbookFileName, validateLogbookOptions } from '../../lib/logbook.mjs';

// Botón "Descargar bitácora en PDF" (COFEPRIS). `fetchBlob(path)` usa la sesión de quien la abre.
export default function LogbookDownload({ machine, fetchBlob, compact = false }) {
  const today = new Date().toISOString().slice(0, 10);
  const [open, setOpen] = useState(false);
  const [sections, setSections] = useState(LOGBOOK_SECTIONS.map((item) => item.key));
  const [preset, setPreset] = useState('month');
  const [from, setFrom] = useState(''), [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [file, setFile] = useState(null);
  const [url, setUrl] = useState(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const toggle = (key) => { setSections((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key]); setFile(null); setError(''); };
  const generate = async (event) => {
    event.preventDefault(); if (busy) return;
    const problem = validateLogbookOptions({ sections, preset, from, to });
    if (problem) { setError(problem); return; }
    setBusy(true); setError(''); setFile(null);
    try {
      const blob = await fetchBlob(`/api/maintenance/machines/${encodeURIComponent(machine.id)}/logbook.pdf?${buildLogbookQuery({ sections, preset, from, to })}`);
      const pdf = new File([blob], logbookFileName(machine), { type: 'application/pdf' });
      if (url) URL.revokeObjectURL(url);
      setUrl(URL.createObjectURL(pdf));
      setFile(pdf);
    } catch (failure) { setError(failure.message || 'No se pudo generar el PDF'); }
    finally { setBusy(false); }
  };
  const canShare = Boolean(file && typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] }));
  const share = async () => {
    try { await navigator.share({ files: [file], title: file.name, text: `Bitácora de ${machine.name || machine.id}` }); }
    catch (failure) { if (failure?.name !== 'AbortError') setError('No se pudo compartir. Usa "Descargar".'); }
  };
  const download = () => { const link = document.createElement('a'); link.href = url; link.download = file.name; document.body.appendChild(link); link.click(); link.remove(); };
  const print = () => { window.open(url, '_blank', 'noopener'); };

  if (!open) return <button type="button" className={`mt-logbook-open${compact ? ' is-compact' : ''}`} onClick={() => setOpen(true)}><Icon name="FileDown" size={18} />Descargar bitácora en PDF</button>;
  return <form className="mt-logbook" onSubmit={generate}>
    <div className="mt-logbook-head"><strong><Icon name="FileDown" size={18} />Bitácora en PDF</strong><button type="button" aria-label="Cerrar" onClick={() => { setOpen(false); setFile(null); setError(''); }}><Icon name="X" size={16} /></button></div>
    <fieldset><legend>Bitácoras</legend>
      {LOGBOOK_SECTIONS.map((item) => <label key={item.key} className="mt-check"><input type="checkbox" checked={sections.includes(item.key)} onChange={() => toggle(item.key)} /><span>{item.label}</span></label>)}
    </fieldset>
    <fieldset><legend>Periodo</legend>
      <div className="mt-logbook-presets">{[['month', 'Último mes'], ['year', 'Últimos 12 meses'], ['custom', 'Elegir fechas']].map(([value, label]) => <label key={value} className={`mt-chip${preset === value ? ' is-on' : ''}`}><input type="radio" name={`logbook-preset-${machine.id}`} value={value} checked={preset === value} onChange={() => { setPreset(value); setFile(null); setError(''); }} />{label}</label>)}</div>
      {preset === 'custom' && <div className="mt-logbook-dates"><label><span>Desde</span><input type="date" max={to || today} value={from} onChange={(event) => { setFrom(event.target.value); setFile(null); }} /></label><label><span>Hasta</span><input type="date" max={today} value={to} onChange={(event) => { setTo(event.target.value); setFile(null); }} /></label></div>}
    </fieldset>
    {error && <p className="mt-error" role="alert">{error}</p>}
    {!file ? <button className="mt-submit" type="submit" disabled={busy}>{busy ? 'Generando PDF…' : 'Generar PDF'}</button>
      : <div className="mt-logbook-actions" role="status"><p className="mt-ok"><Icon name="CircleCheck" size={16} /> Listo: {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)</p>
        {canShare && <button type="button" className="mt-submit" onClick={share}><Icon name="Share2" size={17} />Compartir (WhatsApp, correo…)</button>}
        <button type="button" className="mt-secondary" onClick={download}><Icon name="Download" size={17} />Descargar</button>
        <button type="button" className="mt-secondary" onClick={print}><Icon name="Printer" size={17} />Abrir para imprimir</button>
      </div>}
    <p className="mt-hint">La norma pide conservar las bitácoras por lo menos un año.</p>
  </form>;
}
