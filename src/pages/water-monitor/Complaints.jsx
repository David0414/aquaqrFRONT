import React, { useCallback, useEffect, useState } from 'react';
import Icon from '../../components/AppIcon';
import ManagementDialog from './ManagementDialog';
import { money } from './useMachineManagement';
import { COMPLAINT_STATUS, formatComplaintDate, reasonLabel, whatsappLink } from '../../lib/complaints.mjs';
import './settlements.css';
import './complaints.css';

const FILTERS = [['open', 'Abiertas'], ['RECEIVED', 'Recibidas'], ['IN_REVIEW', 'En revisión'], ['RESOLVED', 'Resueltas'], ['', 'Todas']];
const BADGE = { amber: 'm-amber', blue: '', green: 'm-green' };

function StatusBadge({ status }) {
  const info = COMPLAINT_STATUS[status] || { label: status, tone: 'amber' };
  return <span className={`m-badge ${BADGE[info.tone]}`}>{info.label}</span>;
}

// Abono rápido ligado a la queja: crea la cortesía (mismas reglas que en Cortesías) y la guarda en la queja.
function CourtesyDialog({ complaint, machine, isAdmin, request, onClose, onDone }) {
  const garrafon = machine?.pricePerGarrafonCents || 0;
  const options = garrafon ? [Math.round(garrafon / 2), garrafon] : [];
  const [amountCents, setAmountCents] = useState(options[1] || ''), [custom, setCustom] = useState('');
  const [reason, setReason] = useState(`Queja: ${reasonLabel(complaint.reason)}`), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const cents = custom !== '' ? Math.round(Number(custom) * 100) : Number(amountCents);
  const confirm = async () => {
    if (!(cents >= 100)) { setError('Indica el monto'); return; }
    if (reason.trim().length < 10) { setError('Escribe el motivo (mínimo 10 letras)'); return; }
    setBusy(true); setError('');
    try {
      const { courtesy } = await request('/api/courtesies/credit', { method: 'POST', body: JSON.stringify({ customerUserId: complaint.userId, amountCents: cents, reason: reason.trim(), machineId: complaint.machineId }) });
      await request(`/api/complaints/manage/${encodeURIComponent(complaint.id)}`, { method: 'PATCH', body: JSON.stringify({ courtesyId: courtesy.id }) });
      onDone(`Listo: ${money(cents)} abonados a ${complaint.customer?.name || complaint.customer?.email || 'el cliente'}.`);
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  return <ManagementDialog title="Abonar saldo por esta queja" description={`${complaint.customer?.name || 'Cliente'} · ${complaint.customer?.email || ''}`} busy={busy} onClose={onClose}>
    <div className="st-pay">
      <div className="st-meter-toggle" role="radiogroup" aria-label="Monto">{options.map((value, index) => <button key={value} type="button" role="radio" aria-checked={custom === '' && amountCents === value}
        className={custom === '' && amountCents === value ? 'is-current' : ''} onClick={() => { setAmountCents(value); setCustom(''); }}>{index ? '1 garrafón' : '½ garrafón'} · {money(value)}</button>)}
        <input className="m-input ct-custom" type="number" min="1" step="0.01" value={custom} onChange={(event) => setCustom(event.target.value)} placeholder="Otro $" aria-label="Otro monto" /></div>
      <label className="m-field"><span>Motivo</span><input className="m-input" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} /></label>
      <p className="st-muted">{isAdmin ? 'Lo absorbe Agua/24.' : 'Va a tu costo: se descuenta en tu corte del mes.'} Se abona a la cuenta del cliente que levantó la queja.</p>
      {error && <p role="alert" className="m-notice m-error">{error}</p>}
      <div className="m-dialog-actions"><button type="button" className="m-button" onClick={onClose} disabled={busy}>Cancelar</button>
        <button type="button" className="m-button m-primary" onClick={confirm} disabled={busy}><Icon name="Wallet" size={16} />{busy ? 'Un momento…' : `Abonar ${cents >= 100 ? money(cents) : ''}`}</button></div>
    </div>
  </ManagementDialog>;
}

function ComplaintDetail({ id, isAdmin, request, machines, onBack, onChanged }) {
  const [complaint, setComplaint] = useState(null), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [reply, setReply] = useState(''), [resolution, setResolution] = useState(''), [busy, setBusy] = useState(false), [giving, setGiving] = useState(false);
  const load = useCallback(async () => {
    try { const data = await request(`/api/complaints/manage/${encodeURIComponent(id)}`); setComplaint(data.complaint); setResolution(data.complaint.resolution || ''); setError(''); }
    catch (failure) { setError(failure.message); }
  }, [id, request]);
  useEffect(() => { load(); }, [load]);
  const act = async (fn) => { setBusy(true); setError(''); setNotice(''); try { await fn(); await load(); onChanged(); } catch (failure) { setError(failure.message); } finally { setBusy(false); } };
  const sendReply = () => act(async () => { await request(`/api/complaints/manage/${encodeURIComponent(id)}/messages`, { method: 'POST', body: JSON.stringify({ body: reply.trim() }) }); setReply(''); });
  const setStatus = (status) => act(() => request(`/api/complaints/manage/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status, resolution: resolution.trim() || undefined }) }));

  if (error && !complaint) return <div className="m-empty"><p className="m-notice m-error">{error}</p><button className="m-button" onClick={onBack}>Volver</button></div>;
  if (!complaint) return <div className="m-empty" role="status">Abriendo queja…</div>;
  const machine = machines.find((item) => item.id === complaint.machineId);
  const wa = complaint.whatsappConsent ? whatsappLink(complaint, machine?.name) : '';
  const d = complaint.dispense;
  return <div className="st-page">
    <button className="m-back-link" onClick={onBack}><Icon name="ArrowLeft" size={17} />Todas las quejas</button>
    <section className="m-surface qj-detail">
      <div className="qj-head"><div><p className="m-kicker">QUEJA · {formatComplaintDate(complaint.createdAt)}</p><h2>{reasonLabel(complaint.reason)}</h2>
        <p className="st-muted">Máquina {machine?.name ? `${machine.name} · ` : ''}{complaint.machineId}</p></div><StatusBadge status={complaint.status} /></div>
      <ul className="ct-confirm">
        <li><span>Cliente</span><b>{complaint.customer?.name || 'Sin nombre'} · {complaint.customer?.email || '—'}</b></li>
        <li><span>WhatsApp</span><b>{complaint.contactPhone ? `${complaint.contactPhone}${complaint.whatsappConsent ? ' (acepta mensajes)' : ' (no aceptó mensajes)'}` : 'No lo dejó'}</b></li>
        <li><span>Último despacho (48 h)</span><b>{d ? `${d.liters} L · ${money(d.totalCents)}${d.membershipCoveredCents ? ` (membresía ${money(d.membershipCoveredCents)})` : ''} · ${d.status} · ${formatComplaintDate(d.createdAt)}` : 'Sin despacho reciente en esa máquina'}</b></li>
        {complaint.courtesyId && <li><span>Cortesía</span><b>Ya se le abonó saldo</b></li>}
        {complaint.resolvedByName && <li><span>Resolvió</span><b>{complaint.resolvedByName}</b></li>}
      </ul>
      {complaint.description && <p className="qj-quote">{complaint.description}</p>}
      {complaint.photo && <a href={complaint.photo} target="_blank" rel="noopener noreferrer"><img className="qj-photo" src={complaint.photo} alt="Foto que mandó el cliente" /></a>}
      <div className="qj-actions">
        {wa && <a className="m-button" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="MessageCircle" size={16} />Escribir por WhatsApp</a>}
        {!complaint.courtesyId && <button className="m-button" onClick={() => setGiving(true)} disabled={busy}><Icon name="Gift" size={16} />Dar cortesía</button>}
      </div>
      {notice && <p className="m-notice">{notice}</p>}
    </section>

    <section className="m-surface">
      <div className="m-section-title"><span className="m-feature-icon"><Icon name="MessagesSquare" size={20} /></span><div><h2>Conversación</h2><p>Lo que escribas aquí lo ve el cliente en “Mis quejas”.</p></div></div>
      <div className="qj-thread">{complaint.messages.length ? complaint.messages.map((message) => <div key={message.id} className={`qj-msg ${message.authorRole === 'CUSTOMER' ? '' : 'is-team'}`}>
        <small>{message.authorRole === 'CUSTOMER' ? 'Cliente' : message.authorRole === 'ADMIN' ? 'Agua/24' : 'Socio'} · {formatComplaintDate(message.createdAt)}</small><p>{message.body}</p></div>) : <p className="st-muted">Aún no hay mensajes.</p>}</div>
      <div className="ct-search"><input className="m-input" value={reply} maxLength={1000} onChange={(event) => setReply(event.target.value)} placeholder="Escribe tu respuesta al cliente" onKeyDown={(event) => { if (event.key === 'Enter' && reply.trim()) { event.preventDefault(); sendReply(); } }} />
        <button className="m-button m-primary" onClick={sendReply} disabled={busy || !reply.trim()}><Icon name="Send" size={15} />Responder</button></div>
    </section>

    <section className="m-surface">
      <div className="m-section-title"><span className="m-feature-icon"><Icon name="CheckCircle2" size={20} /></span><div><h2>Estado</h2><p>Al marcarla resuelta queda registrado quién la resolvió.</p></div></div>
      <label className="m-field"><span>Cómo se resolvió (opcional, lo ve el cliente)</span><input className="m-input" value={resolution} maxLength={500} onChange={(event) => setResolution(event.target.value)} placeholder="Ej. Se le abonó 1 garrafón y se revisó la válvula" /></label>
      <div className="qj-actions">
        {complaint.status !== 'IN_REVIEW' && <button className="m-button" onClick={() => setStatus('IN_REVIEW')} disabled={busy}>{complaint.status === 'RESOLVED' ? 'Reabrir' : 'Marcar en revisión'}</button>}
        {complaint.status !== 'RESOLVED' && <button className="m-button m-primary" onClick={() => setStatus('RESOLVED')} disabled={busy}><Icon name="CheckCircle2" size={16} />Marcar resuelta</button>}
      </div>
      {error && <p role="alert" className="m-notice m-error">{error}</p>}
    </section>
    {giving && <CourtesyDialog complaint={complaint} machine={machine} isAdmin={isAdmin} request={request} onClose={() => setGiving(false)}
      onDone={(text) => { setGiving(false); setNotice(text); load(); onChanged(); }} />}
  </div>;
}

export default function Complaints({ isAdmin, request, machines = [], onCountChange }) {
  const [filter, setFilter] = useState('open'), [items, setItems] = useState(null), [error, setError] = useState(''), [openId, setOpenId] = useState(null);
  const load = useCallback(async () => {
    try {
      const data = await request(`/api/complaints/manage${filter && filter !== 'open' ? `?status=${filter}` : ''}`);
      const list = data.items || [];
      setItems(filter === 'open' ? list.filter((item) => item.status !== 'RESOLVED') : list); setError('');
    } catch (failure) { setError(failure.message); }
    onCountChange?.();
  }, [request, filter, onCountChange]);
  useEffect(() => { load(); }, [load]);
  const machineName = (id) => machines.find((item) => item.id === id)?.name;

  if (openId) return <ComplaintDetail id={openId} isAdmin={isAdmin} request={request} machines={machines} onBack={() => { setOpenId(null); load(); }} onChanged={() => onCountChange?.()} />;
  return <div className="st-page">
    <section className="st-heading"><div><p className="m-kicker">{isAdmin ? 'ATENCIÓN A CLIENTES' : 'QUEJAS DE TUS MÁQUINAS'}</p><h1>Quejas</h1>
      <p>Lo que los clientes reportan desde la app. Contesta aquí (lo ven en su app) o por WhatsApp si dejaron su número.</p></div></section>
    <section className="m-surface">
      <div className="st-meter-toggle qj-filters" role="radiogroup" aria-label="Filtrar quejas">{FILTERS.map(([key, label]) => <button key={label} type="button" role="radio" aria-checked={filter === key} className={filter === key ? 'is-current' : ''} onClick={() => setFilter(key)}>{label}</button>)}</div>
      {error && <p role="alert" className="m-notice m-error">{error} <button onClick={load}>Reintentar</button></p>}
      {!items && !error && <p className="st-muted">Cargando…</p>}
      {items && !items.length && <p className="st-muted">No hay quejas aquí.</p>}
      {items?.length > 0 && <ul className="qj-list">{items.map((item) => <li key={item.id}><button type="button" onClick={() => setOpenId(item.id)}>
        <div><b>{reasonLabel(item.reason)}</b><small>{machineName(item.machineId) ? `${machineName(item.machineId)} · ` : ''}{item.machineId} · {item.customer?.name || item.customer?.email || 'Cliente'} · {formatComplaintDate(item.createdAt)}</small>
          {item.description && <small className="qj-snippet">{item.description}</small>}</div>
        <div className="qj-right">{item.hasPhoto && <Icon name="Image" size={15} />}{item.whatsappConsent && <Icon name="MessageCircle" size={15} />}<StatusBadge status={item.status} /><Icon name="ChevronRight" size={16} /></div>
      </button></li>)}</ul>}
    </section>
  </div>;
}
