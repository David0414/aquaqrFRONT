import React, { useCallback, useEffect, useState } from 'react';
import Icon from '../../components/AppIcon';
import SanitizationForm from '../../components/maintenance/SanitizationForm';
import { fileToDataUrl, formatDate, imageFileToDataUrl, lateText, LEVEL_LABELS, openDataUrl } from '../../lib/maintenanceMedia';
import '../../components/maintenance/maintenance.css';

const KIND_LABELS = { SANITIZATION: 'Sanitización', TECHNICAL: 'Revisión técnica', LAB: 'Laboratorio' };

const TECH_FIELDS = [
  { group: 'Agua de entrada', fields: [
    { key: 'rawChlorinePresent', label: '¿El agua cruda trae cloro?', type: 'bool' },
    { key: 'chlorineAddedMl', label: 'Cloro agregado al tanque (ml)', type: 'number', hint: 'Si no traía, ~6 ml en 250 L' },
    { key: 'tdsIn', label: 'TDS de entrada (ppm)', type: 'number', required: true },
    { key: 'hardnessIn', label: 'Dureza de entrada', type: 'number' },
  ] },
  { group: 'Pretratamiento', fields: [
    { key: 'sedimentFilter', label: 'Filtro de sedimentos', type: 'select', options: ['Limpio', 'Sucio', 'Se cambió'] },
    { key: 'carbonFilter', label: 'Filtro mixto (carbón)', type: 'select', options: ['Bien', 'Sucio', 'Se cambió'] },
    { key: 'chlorineAfterCarbon', label: '¿Hay cloro después del carbón?', type: 'bool', hint: 'Debe ser No' },
    { key: 'softenerSalt', label: 'Sal del suavizador', type: 'select', options: ['Bien', 'Se rellenó'] },
    { key: 'hardnessOut', label: 'Dureza a la salida del suavizador', type: 'number' },
  ] },
  { group: 'Ósmosis y producto', fields: [
    { key: 'tdsOut', label: 'TDS del producto (ppm)', type: 'number', required: true },
    { key: 'pumpPressurePsi', label: 'Presión de la bomba (psi)', type: 'number' },
    { key: 'fillSeconds', label: 'Segundos para llenar 20 L', type: 'number' },
    { key: 'volumeOk', label: '¿Salieron 20 L reales?', type: 'bool', hint: 'Si no, ajusta el Ccal en Controles' },
  ] },
  { group: 'Lámpara UV', fields: [
    { key: 'uvOn', label: '¿La lámpara UV enciende?', type: 'bool' },
    { key: 'quartzCleaned', label: '¿Se limpió el tubo de cuarzo?', type: 'bool' },
    { key: 'uvReplaced', label: '¿Se cambió la lámpara hoy?', type: 'bool' },
  ] },
  { group: 'Equipo y limpieza profunda', fields: [
    { key: 'leaks', label: '¿Hay fugas?', type: 'bool' },
    { key: 'deepSanitized', label: '¿Sanitizado profundo hecho?', type: 'bool' },
    { key: 'partnerSanitizationOk', label: '¿La sanitización semanal se ve bien?', type: 'bool' },
  ] },
];

function StatusCard({ icon, title, value, detail, tone }) {
  return <div className={`mt-status mt-tone-${tone || 'neutral'}`}><Icon name={icon} size={20} /><div><span>{title}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</div></div>;
}

function TechnicalForm({ onSubmit }) {
  const [values, setValues] = useState({}), [photos, setPhotos] = useState([]), [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(null);
  const set = (key, value) => { setValues((current) => ({ ...current, [key]: value })); setError(''); };
  const tdsIn = Number(values.tdsIn), tdsOut = Number(values.tdsOut);
  const rejection = tdsIn > 0 && values.tdsOut !== undefined && values.tdsOut !== '' ? Math.round((1 - tdsOut / tdsIn) * 1000) / 10 : null;
  const addPhoto = async (event) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    try { const data = await imageFileToDataUrl(file); setPhotos((current) => [...current, data].slice(0, 3)); } catch (failure) { setError(failure.message); }
  };
  const submit = async (event) => {
    event.preventDefault(); if (busy) return;
    if (values.tdsIn === undefined || values.tdsIn === '' || values.tdsOut === undefined || values.tdsOut === '') { setError('Captura el TDS de entrada y el de producto'); return; }
    setBusy(true); setError('');
    try { const data = await onSubmit({ readings: values, photos, notes }); setSaved(data?.record?.data || {}); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  if (saved) return <div className="mt-success" role="status"><Icon name="CircleCheck" size={22} /><div><strong>Revisión técnica guardada</strong><span>{saved.rejectionPercent != null ? `Rechazo de membrana: ${saved.rejectionPercent}%` : 'Registro guardado.'}</span></div></div>;
  return <form className="mt-form" onSubmit={submit}>
    {TECH_FIELDS.map((group) => <fieldset key={group.group} className="mt-group"><legend>{group.group}</legend><div className="mt-grid">
      {group.fields.map((field) => <label key={field.key} className="mt-field"><span>{field.label}{field.required ? ' *' : ''}</span>
        {field.type === 'number' && <input type="number" inputMode="decimal" step="any" min="0" value={values[field.key] ?? ''} onChange={(event) => set(field.key, event.target.value)} />}
        {field.type === 'bool' && <select value={values[field.key] === undefined ? '' : String(values[field.key])} onChange={(event) => set(field.key, event.target.value === '' ? undefined : event.target.value === 'true')}>
          <option value="">—</option><option value="true">Sí</option><option value="false">No</option></select>}
        {field.type === 'select' && <select value={values[field.key] ?? ''} onChange={(event) => set(field.key, event.target.value || undefined)}>
          <option value="">—</option>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}</select>}
        {field.hint && <small>{field.hint}</small>}
      </label>)}
    </div>{group.group === 'Ósmosis y producto' && rejection !== null && <p className="mt-calc">Rechazo de membrana calculado: <strong>{rejection}%</strong></p>}</fieldset>)}
    <div className="mt-photos-label">Fotos (opcional, hasta 3)</div>
    <div className="mt-photos">{photos.map((photo, index) => <div className="mt-photo" key={index}><img src={photo} alt={`Foto ${index + 1}`} /><button type="button" aria-label={`Quitar foto ${index + 1}`} onClick={() => setPhotos((current) => current.filter((_, i) => i !== index))}><Icon name="X" size={14} /></button></div>)}
      {photos.length < 3 && <label className="mt-photo-add"><Icon name="Camera" size={22} /><span>Agregar foto</span><input type="file" accept="image/*" capture="environment" onChange={addPhoto} hidden /></label>}</div>
    <label className="mt-notes"><span>Observaciones</span><textarea rows={3} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
    {error && <p className="mt-error" role="alert">{error}</p>}
    <button className="mt-submit" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar revisión técnica'}</button>
  </form>;
}

function LabForm({ onSubmit }) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ performedAt: today, result: '', laboratory: 'INESA', parameters: 'Coliformes totales, color verdadero y turbiedad' });
  const [report, setReport] = useState(null), [reportName, setReportName] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(false);
  const pick = async (event) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    try { setReport(file.type === 'application/pdf' ? await fileToDataUrl(file) : await imageFileToDataUrl(file, { maxSide: 2000, quality: 0.8 })); setReportName(file.name); setError(''); }
    catch (failure) { setError(failure.message); }
  };
  const submit = async (event) => {
    event.preventDefault(); if (busy) return;
    if (!form.result) { setError('Indica si el resultado fue apto'); return; }
    if (!report) { setError('Adjunta el reporte del laboratorio (PDF o foto)'); return; }
    setBusy(true); setError('');
    try { await onSubmit({ ...form, report }); setSaved(true); } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  if (saved) return <div className="mt-success" role="status"><Icon name="CircleCheck" size={22} /><div><strong>Análisis guardado</strong><span>El cliente lo verá en "Ver último análisis".</span></div></div>;
  return <form className="mt-form" onSubmit={submit}><div className="mt-grid">
    <label className="mt-field"><span>Fecha del análisis</span><input type="date" max={today} value={form.performedAt} onChange={(event) => setForm({ ...form, performedAt: event.target.value })} /></label>
    <label className="mt-field"><span>Resultado</span><select value={form.result} onChange={(event) => { setForm({ ...form, result: event.target.value }); setError(''); }}><option value="">—</option><option value="APTO">Apto (cumple)</option><option value="NO_APTO">No apto</option></select></label>
    <label className="mt-field"><span>Laboratorio</span><input value={form.laboratory} maxLength={120} onChange={(event) => setForm({ ...form, laboratory: event.target.value })} /></label>
    <label className="mt-field"><span>Parámetros</span><input value={form.parameters} maxLength={300} onChange={(event) => setForm({ ...form, parameters: event.target.value })} /></label>
  </div>
    <label className="mt-photo-add mt-file"><Icon name="FileUp" size={20} /><span>{reportName || 'Adjuntar reporte (PDF o foto)'}</span><input type="file" accept="application/pdf,image/*" onChange={pick} hidden /></label>
    {form.result === 'NO_APTO' && <p className="mt-warn">Con un resultado no apto, la máquina deja de mostrar "Agua verificada" a los clientes.</p>}
    {error && <p className="mt-error" role="alert">{error}</p>}
    <button className="mt-submit" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar análisis'}</button>
  </form>;
}

export default function MachineMaintenance({ machine, isAdmin, request }) {
  const [data, setData] = useState(null), [error, setError] = useState('');
  const [tab, setTab] = useState('sanitization');
  const [email, setEmail] = useState(''), [assigning, setAssigning] = useState(false), [assignMsg, setAssignMsg] = useState(null);
  const [media, setMedia] = useState({});
  const base = `/api/maintenance/machines/${encodeURIComponent(machine.id)}`;

  const load = useCallback(async () => {
    try { const result = await request(base); setData(result); setEmail(result.sanitizer?.email || ''); setError(''); }
    catch (failure) { setError(failure.message); }
  }, [base, request]);
  useEffect(() => { load(); }, [load]);

  const post = (path, payload) => request(`${base}${path}`, { method: 'POST', body: JSON.stringify(payload) }).then((result) => { load(); return result; });
  const assign = async (event) => {
    event.preventDefault(); if (assigning) return;
    setAssigning(true); setAssignMsg(null);
    try { await request(`${base}/sanitizer`, { method: 'PUT', body: JSON.stringify({ email: email.trim() }) }); setAssignMsg({ ok: true, text: email.trim() ? 'Encargado asignado.' : 'Ahora la sanitización la hace el socio.' }); load(); }
    catch (failure) { setAssignMsg({ ok: false, text: failure.message }); } finally { setAssigning(false); }
  };
  const showMedia = async (record) => {
    if (media[record.id]) { setMedia((current) => ({ ...current, [record.id]: null })); return; }
    try {
      const result = await request(`${base}/records/${encodeURIComponent(record.id)}/media`);
      if (result.report) { openDataUrl(result.report); return; }
      setMedia((current) => ({ ...current, [record.id]: result.photos || [] }));
    } catch (failure) { setError(failure.message); }
  };

  if (error && !data) return <p className="m-notice m-error" role="alert">{error} <button onClick={load}>Reintentar</button></p>;
  if (!data) return <div className="m-empty" role="status">Cargando mantenimiento…</div>;
  const { status } = data;
  const level = LEVEL_LABELS[status.sanitization.level] || LEVEL_LABELS.OK;
  const tabs = [{ key: 'sanitization', label: 'Sanitización semanal' }, ...(isAdmin ? [{ key: 'technical', label: 'Revisión técnica' }, { key: 'lab', label: 'Laboratorio' }] : [])];

  return <div className="mt-panel">
    {error && <p className="m-notice m-error" role="alert">{error}</p>}
    <div className="mt-status-grid">
      <StatusCard icon="SprayCan" title="Sanitización semanal" value={status.sanitization.lastAt ? level.label : 'Sin registros'} detail={status.sanitization.lastAt ? `${lateText(status.sanitization.daysLate)} · última ${formatDate(status.sanitization.lastAt)}` : 'Registra la primera'} tone={status.sanitization.lastAt ? level.tone : 'neutral'} />
      <StatusCard icon="Wrench" title="Revisión técnica" value={status.technical.lastAt ? formatDate(status.technical.lastAt) : 'Sin registros'} detail={status.technical.dueAt ? `Próxima: ${formatDate(status.technical.dueAt)}` : null} tone={status.technical.daysLate > 0 ? 'late' : 'neutral'} />
      <StatusCard icon="FlaskConical" title="Laboratorio" value={status.lab.result ? (status.lab.result === 'APTO' ? 'Apto' : 'No apto') : 'Sin registros'} detail={status.lab.lastAt ? `${formatDate(status.lab.lastAt)} · próximo ${formatDate(status.lab.dueAt)}` : null} tone={status.lab.result === 'NO_APTO' || status.lab.daysLate > 0 ? 'late' : status.lab.result ? 'ok' : 'neutral'} />
      <StatusCard icon="ShieldCheck" title="Sello para clientes" value={status.verified ? 'Agua verificada' : 'Oculto'} detail={status.verified ? 'Visible al escanear' : 'Requiere análisis apto vigente y sanitización al día'} tone={status.verified ? 'ok' : 'neutral'} />
    </div>

    <section className="m-surface mt-section"><div className="m-section-title"><span className="m-feature-icon"><Icon name="UserRoundCheck" size={20} /></span><div><h2>Encargado de sanitizar</h2><p>Por defecto la hace el socio{data.partner ? ` (${data.partner.name || data.partner.email})` : ''}. Puedes asignar a alguien de su equipo: debe estar registrado en la app.</p></div></div>
      <form className="mt-assign" onSubmit={assign}><input type="email" placeholder="correo@ejemplo.com" aria-label="Correo del encargado" value={email} onChange={(event) => { setEmail(event.target.value); setAssignMsg(null); }} />
        <button className="m-button m-primary" type="submit" disabled={assigning}>{assigning ? 'Guardando…' : email.trim() ? 'Asignar' : 'Que lo haga el socio'}</button></form>
      <p className="mt-hint">Actual: {data.sanitizer ? `${data.sanitizer.name || ''} ${data.sanitizer.email}`.trim() : 'el socio'}</p>
      {assignMsg && <p className={assignMsg.ok ? 'mt-ok' : 'mt-error'} role="status">{assignMsg.text}</p>}
    </section>

    <section className="m-surface mt-section">
      <nav className="mt-tabs" aria-label="Registrar mantenimiento">{tabs.map((item) => <button key={item.key} type="button" className={tab === item.key ? 'is-current' : ''} aria-current={tab === item.key ? 'page' : undefined} onClick={() => setTab(item.key)}>{item.label}</button>)}</nav>
      {tab === 'sanitization' && <SanitizationForm key="san" onSubmit={(payload) => post('/sanitization', payload)} />}
      {tab === 'technical' && isAdmin && <TechnicalForm key="tech" onSubmit={(payload) => post('/technical', payload)} />}
      {tab === 'lab' && isAdmin && <LabForm key="lab" onSubmit={(payload) => post('/lab', payload)} />}
    </section>

    <section className="m-surface mt-section"><div className="m-section-title"><span className="m-feature-icon"><Icon name="History" size={20} /></span><div><h2>Bitácora</h2><p>Últimos registros de esta máquina.</p></div></div>
      {!data.records.length ? <p className="mt-hint">Todavía no hay registros.</p> : <ul className="mt-log">{data.records.map((record) => <li key={record.id}>
        <div><strong>{KIND_LABELS[record.kind] || record.kind}</strong><span>{formatDate(record.performedAt)} · {record.performedBy?.name || record.performedBy?.email || 'Administrador'}</span>
          {record.kind === 'LAB' && <span>Resultado: {record.labResult === 'APTO' ? 'Apto' : 'No apto'}</span>}
          {record.kind === 'TECHNICAL' && record.data?.rejectionPercent != null && <span>TDS {record.data.tdsIn} → {record.data.tdsOut} ppm · rechazo {record.data.rejectionPercent}%</span>}
          {record.notes && <span>{record.notes}</span>}</div>
        <button type="button" className="m-button" onClick={() => showMedia(record)}>{record.kind === 'LAB' ? 'Ver reporte' : media[record.id] ? 'Ocultar fotos' : 'Ver fotos'}</button>
        {Array.isArray(media[record.id]) && <div className="mt-log-photos">{media[record.id].length ? media[record.id].map((photo, index) => <img key={index} src={photo} alt={`Evidencia ${index + 1}`} />) : <span>Sin fotos</span>}</div>}
      </li>)}</ul>}
    </section>
  </div>;
}

// Resumen de alertas para la lista de máquinas.
export function MaintenanceAlerts({ request, onOpen }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    let cancelled = false;
    request('/api/maintenance/overview').then((data) => { if (!cancelled) setItems(data.items || []); }).catch(() => {});
    return () => { cancelled = true; };
  }, [request]);
  const late = items.filter((item) => item.sanitization?.lastAt && ['DUE', 'LATE', 'CRITICAL'].includes(item.sanitization.level));
  const labLate = items.filter((item) => item.lab?.lastAt && (item.lab.daysLate > 0 || item.lab.result === 'NO_APTO'));
  if (!late.length && !labLate.length) return null;
  return <div className="mt-alerts" role="status">
    {late.map((item) => <button key={`s-${item.machineId}`} type="button" className={`mt-alert mt-tone-${LEVEL_LABELS[item.sanitization.level].tone}`} onClick={() => onOpen(item.machineId)}>
      <Icon name={item.sanitization.level === 'CRITICAL' ? 'TriangleAlert' : 'Bell'} size={17} />
      <span><strong>{item.name || item.machineId}:</strong> sanitización {lateText(item.sanitization.daysLate).toLowerCase()}{item.sanitizer ? ` · encargado ${item.sanitizer.name || item.sanitizer.email}` : ''}</span>
    </button>)}
    {labLate.map((item) => <button key={`l-${item.machineId}`} type="button" className="mt-alert mt-tone-late" onClick={() => onOpen(item.machineId)}>
      <Icon name="FlaskConical" size={17} /><span><strong>{item.name || item.machineId}:</strong> {item.lab.result === 'NO_APTO' ? 'último análisis no apto' : 'toca análisis de laboratorio'}</span>
    </button>)}
  </div>;
}
