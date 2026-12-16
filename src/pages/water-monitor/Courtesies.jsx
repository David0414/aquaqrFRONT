import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../../components/AppIcon';
import ManagementDialog from './ManagementDialog';
import { hardwareId, money } from './useMachineManagement';
import { saveActiveCourtesy } from '../../lib/courtesy';
import './settlements.css';

const TYPE_LABELS = { DISPENSE: 'Despacho', CREDIT: 'Abono de saldo' };
const STATUS_LABELS = { PENDING: 'Por despachar', USED: 'Despachado', APPLIED: 'Abonado', CANCELLED: 'Cancelada', EXPIRED: 'Vencida' };
const REASON_MIN = 10;
const ACTIVE_WATER_MACHINE_KEY = 'agua24.activeWaterMachine';

function currentMonth() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
}
function lastMonths(count = 6) {
  const [year, month] = currentMonth().split('-').map(Number);
  return Array.from({ length: count }, (_, index) => new Date(Date.UTC(year, month - 1 - index, 1)).toISOString().slice(0, 7));
}
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const monthLabel = (month) => { const [y, m] = month.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
const bearerText = (bearer) => (bearer === 'PARTNER' ? 'Socio' : 'Agua/24');

function ConfirmDialog({ title, lines, busy, error, onCancel, onConfirm, confirmLabel }) {
  return <ManagementDialog title={title} busy={busy} onClose={onCancel}>
    <div className="st-pay">
      <ul className="ct-confirm">{lines.map(([label, value]) => <li key={label}><span>{label}</span><b>{value}</b></li>)}</ul>
      {error && <p role="alert" className="m-notice m-error">{error}</p>}
      <div className="m-dialog-actions"><button type="button" className="m-button" onClick={onCancel} disabled={busy}>Cancelar</button>
        <button type="button" className="m-button m-primary" onClick={onConfirm} disabled={busy}><Icon name="CheckCircle2" size={16} />{busy ? 'Un momento…' : confirmLabel}</button></div>
    </div>
  </ManagementDialog>;
}

// Despacho de cortesía: se crea la cortesía y se lleva a quien la autoriza al flujo normal de la máquina.
function DispenseForm({ machines, isAdmin, request, onDone }) {
  const navigate = useNavigate();
  const [machineId, setMachineId] = useState(machines[0]?.id || ''), [liters, setLiters] = useState(20);
  const [reason, setReason] = useState(''), [customerName, setCustomerName] = useState(''), [customerPhone, setCustomerPhone] = useState('');
  const [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const machine = machines.find((item) => item.id === machineId);
  const open = (event) => {
    event.preventDefault(); setError('');
    if (!machine) { setError('Elige la máquina'); return; }
    if (reason.trim().length < REASON_MIN) { setError(`Escribe el motivo (mínimo ${REASON_MIN} letras)`); return; }
    setConfirming(true);
  };
  const confirm = async () => {
    setBusy(true); setError('');
    try {
      const { courtesy } = await request('/api/courtesies/dispense', { method: 'POST', body: JSON.stringify({
        machineId, liters, reason: reason.trim(), customerName: customerName.trim() || undefined, customerPhone: customerPhone.trim() || undefined }) });
      // Apartar la máquina como en el QR y entrar al flujo normal (medido por el contador de pulsos).
      const hw = hardwareId(machine.hardwareId || machine.id);
      try {
        await request('/api/dispense/demo/control', { method: 'POST', body: JSON.stringify({
          action: 'qr_inicio', machineId: machine.id, machineLocation: machine.location, hardwareId: hw }) });
      } catch (failure) {
        await request(`/api/courtesies/${encodeURIComponent(courtesy.id)}/cancel`, { method: 'POST', body: '{}' }).catch(() => {});
        throw new Error(/ocupada|BUSY/i.test(failure.message) ? 'La máquina está ocupada por un cliente. Espera a que termine e intenta de nuevo.' : failure.message);
      }
      saveActiveCourtesy(courtesy);
      try { window.sessionStorage.setItem(ACTIVE_WATER_MACHINE_KEY, JSON.stringify({ machineId: machine.id, machineLocation: machine.location, hardwareId: hw, at: Date.now() })); } catch { /* nada */ }
      onDone();
      navigate('/water/choose', { state: { machineId: machine.id, machineLocation: machine.location, hardwareId: hw, fromQR: true, qrInicioSent: true, qrInicioSentAt: Date.now() } });
    } catch (failure) { setError(failure.message); setBusy(false); }
  };
  return <section className="m-surface"><div className="m-section-title"><span className="m-feature-icon"><Icon name="Droplets" size={20} /></span><div><h2>Despacho de cortesía</h2>
    <p>Dale su agua al cliente sin cobro. La máquina despacha la cantidad exacta y queda registrado.{isAdmin ? ' Lo absorbe Agua/24.' : ' Va a tu costo: se descuenta en tu corte del mes.'}</p></div></div>
    <form className="ct-form" onSubmit={open}>
      <label className="m-field"><span>Máquina</span><select className="m-input" value={machineId} onChange={(event) => setMachineId(event.target.value)}>{machines.map((item) => <option key={item.id} value={item.id}>{item.name ? `${item.name} · ${item.id}` : item.id}</option>)}</select></label>
      <div className="m-field"><span>Cantidad</span><div className="st-meter-toggle" role="radiogroup" aria-label="Litros">{[5, 10, 20].map((value) => <button key={value} type="button" role="radio" aria-checked={liters === value} className={liters === value ? 'is-current' : ''} onClick={() => setLiters(value)}>{value} L</button>)}</div></div>
      <label className="m-field ct-wide"><span>Motivo (obligatorio)</span><input className="m-input" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} placeholder="Ej. Cliente reclama despacho incompleto" /></label>
      <label className="m-field"><span>Nombre del cliente (opcional)</span><input className="m-input" value={customerName} maxLength={80} onChange={(event) => setCustomerName(event.target.value)} /></label>
      <label className="m-field"><span>Teléfono (opcional)</span><input className="m-input" inputMode="tel" value={customerPhone} maxLength={20} onChange={(event) => setCustomerPhone(event.target.value)} /></label>
      {error && !confirming && <p role="alert" className="m-notice m-error ct-wide">{error}</p>}
      <div className="ct-wide"><button type="submit" className="m-button m-primary"><Icon name="Gift" size={16} />Despachar cortesía</button>
        <small className="st-muted"> Te llevamos a la pantalla de llenado de la máquina; haz el despacho como siempre, sin cobro.</small></div>
    </form>
    {confirming && <ConfirmDialog title="¿Despachar cortesía?" busy={busy} error={error} confirmLabel="Sí, ir a despachar"
      onCancel={() => { if (!busy) { setConfirming(false); setError(''); } }} onConfirm={confirm}
      lines={[['Máquina', machine?.name || machineId], ['Cantidad', `${liters} L sin cobro`], ['Motivo', reason.trim()], ['Quién paga', isAdmin ? 'Agua/24' : 'Tú (se descuenta en tu corte)']]} />}
  </section>;
}

// Abono de saldo al cliente: va a su saldo de promoción.
// Montos = precios de la máquina para 5, 10, 20 L y 2 garrafones; el tope es 2 garrafones.
const PRESET_LABELS = ['5 L', '10 L', '20 L', '2 garrafones'];
function creditOptions(machine, fallback) {
  if (!machine) return fallback;
  const garrafon = Number(machine.pricePerGarrafonCents) > 0 ? Math.round(Number(machine.pricePerGarrafonCents)) : fallback.maxCents / 2;
  const size = (value, liters) => (Number(value) > 0 ? Math.round(Number(value)) : Math.round(garrafon * liters / 20));
  return { presets: [size(machine.price5LCents, 5), size(machine.price10LCents, 10), garrafon, garrafon * 2], maxCents: garrafon * 2 };
}

function CreditForm({ machines, isAdmin, presets: generalPresets, maxCents: generalMax, request, onDone }) {
  const [query, setQuery] = useState(''), [found, setFound] = useState(null), [customer, setCustomer] = useState(null);
  const [machineId, setMachineId] = useState(isAdmin ? '' : machines[0]?.id || ''), [reason, setReason] = useState('');
  const { presets, maxCents } = creditOptions(machines.find((item) => item.id === machineId), { presets: generalPresets, maxCents: generalMax });
  const [presetIndex, setPresetIndex] = useState(2), [custom, setCustom] = useState('');
  const amount = presets[presetIndex] ?? presets[2];
  const [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const amountCents = custom !== '' ? Math.round(Number(custom) * 100) : amount;
  const search = async () => {
    setError(''); setFound(null); setCustomer(null);
    try { const { items } = await request(`/api/courtesies/customers?q=${encodeURIComponent(query.trim())}`); setFound(items); if (items.length === 1) setCustomer(items[0]); }
    catch (failure) { setError(failure.message); }
  };
  const open = (event) => {
    event.preventDefault(); setError(''); setMessage('');
    if (!customer) { setError('Busca y elige al cliente'); return; }
    if (!(amountCents >= 100)) { setError('Indica el monto'); return; }
    if (amountCents > maxCents) { setError(`El abono máximo es de ${money(maxCents)}`); return; }
    if (!isAdmin && !machineId) { setError('Elige la máquina'); return; }
    if (reason.trim().length < REASON_MIN) { setError(`Escribe el motivo (mínimo ${REASON_MIN} letras)`); return; }
    setConfirming(true);
  };
  const confirm = async () => {
    setBusy(true); setError('');
    try {
      await request('/api/courtesies/credit', { method: 'POST', body: JSON.stringify({ customerUserId: customer.id, amountCents, reason: reason.trim(), machineId: machineId || undefined }) });
      setMessage(`Listo: ${money(amountCents)} abonados a ${customer.name || customer.email}.`);
      setConfirming(false); setCustomer(null); setFound(null); setQuery(''); setReason(''); setCustom(''); onDone();
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  return <section className="m-surface"><div className="m-section-title"><span className="m-feature-icon"><Icon name="Wallet" size={20} /></span><div><h2>Abono de saldo a cliente</h2>
    <p>Para reclamos que llegan después (por WhatsApp): le abonas saldo y él despacha cuando quiera.{isAdmin ? ' Lo absorbe Agua/24.' : ' Va a tu costo: se descuenta en tu corte del mes.'}</p></div></div>
    <form className="ct-form" onSubmit={open}>
      <div className="m-field ct-wide"><span>Cliente (correo o teléfono con el que se registró)</span>
        <div className="ct-search"><input className="m-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="cliente@correo.com o 4421234567" onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); search(); } }} />
          <button type="button" className="m-button" onClick={search}><Icon name="Search" size={15} />Buscar</button></div>
        {found && !found.length && <small className="st-muted">No encontramos a nadie con ese dato. Revisa que el cliente esté registrado en la app.</small>}
        {found?.length > 0 && <div className="ct-results">{found.map((item) => <button key={item.id} type="button" className={`m-button ${customer?.id === item.id ? 'm-primary' : ''}`} onClick={() => setCustomer(item)}>
          <Icon name={customer?.id === item.id ? 'CheckCircle2' : 'User'} size={14} />{item.name || 'Sin nombre'} · {item.email || item.phone}</button>)}</div>}
      </div>
      <label className="m-field"><span>Máquina{isAdmin ? ' (opcional)' : ''}</span><select className="m-input" value={machineId} onChange={(event) => setMachineId(event.target.value)}>{isAdmin && <option value="">Sin máquina</option>}{machines.map((item) => <option key={item.id} value={item.id}>{item.name ? `${item.name} · ${item.id}` : item.id}</option>)}</select></label>
      <div className="m-field ct-wide"><span>Monto · tope 2 garrafones ({money(maxCents)})</span><div className="st-meter-toggle" role="radiogroup" aria-label="Monto">{presets.map((value, index) => <button key={PRESET_LABELS[index]} type="button" role="radio" aria-checked={custom === '' && presetIndex === index} className={custom === '' && presetIndex === index ? 'is-current' : ''} onClick={() => { setPresetIndex(index); setCustom(''); }}>{PRESET_LABELS[index]} · {money(value)}</button>)}
        <input className="m-input ct-custom" type="number" min="1" max={maxCents / 100} step="0.01" value={custom} onChange={(event) => setCustom(event.target.value)} placeholder="Otro $" aria-label="Otro monto" /></div></div>
      <label className="m-field"><span>Motivo (obligatorio)</span><input className="m-input" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} placeholder="Ej. Se cobró y no salió agua" /></label>
      {error && !confirming && <p role="alert" className="m-notice m-error ct-wide">{error}</p>}
      {message && <p className="m-notice ct-wide">{message}</p>}
      <div className="ct-wide"><button type="submit" className="m-button m-primary"><Icon name="Wallet" size={16} />Abonar saldo</button></div>
    </form>
    {confirming && <ConfirmDialog title="¿Abonar saldo?" busy={busy} error={error} confirmLabel="Sí, abonar"
      onCancel={() => { if (!busy) { setConfirming(false); setError(''); } }} onConfirm={confirm}
      lines={[['Cliente', customer?.name || customer?.email || '—'], ['Monto', money(amountCents)], ['Motivo', reason.trim()], ['Quién paga', isAdmin ? 'Agua/24' : 'Tú (se descuenta en tu corte)']]} />}
  </section>;
}

export default function Courtesies({ isAdmin, request, machines = [] }) {
  const usable = useMemo(() => machines.filter((item) => !item.detectedOnly), [machines]);
  const [month, setMonth] = useState(currentMonth()), [data, setData] = useState(null), [error, setError] = useState(''), [version, setVersion] = useState(0);
  const load = useCallback(async () => {
    try { setData(await request(`/api/courtesies?month=${month}`)); setError(''); } catch (failure) { setError(failure.message); }
  }, [request, month]);
  useEffect(() => { load(); }, [load, version]);
  const items = data?.items || [];
  const machineName = (id) => usable.find((item) => item.id === id)?.name || id || '—';
  const partnerLiters = items.filter((item) => item.costBearer === 'PARTNER').reduce((sum, item) => sum + (item.litersDispensed || 0), 0);
  const partnerCredits = items.filter((item) => item.costBearer === 'PARTNER' && item.type === 'CREDIT').reduce((sum, item) => sum + (item.amountCents || 0), 0);
  return <div className="st-page">
    <section className="st-heading"><div><p className="m-kicker">{isAdmin ? 'ATENCIÓN A CLIENTES' : 'TUS CORTESÍAS'}</p><h1>Cortesías</h1>
      <p>Cuando un cliente está molesto, resuélvelo en el momento: despáchale su agua sin cobro o abónale saldo. Todo queda registrado con su motivo.</p></div></section>
    {!usable.length ? <div className="m-empty"><Icon name="Boxes" size={36} /><h2>Sin máquinas</h2><p>Necesitas al menos una máquina para dar cortesías.</p></div> : <>
      <DispenseForm machines={usable} isAdmin={isAdmin} request={request} onDone={() => setVersion((v) => v + 1)} />
      <CreditForm machines={usable} isAdmin={isAdmin} presets={data?.presetsCents || [875, 1750, 3500, 7000]} maxCents={data?.maxCreditCents || 7000} request={request} onDone={() => setVersion((v) => v + 1)} />
    </>}
    <section className="m-surface"><div className="ct-history-head"><div className="m-section-title"><span className="m-feature-icon"><Icon name="History" size={20} /></span><div><h2>Historial</h2>
      <p>{isAdmin ? 'Todas las cortesías.' : 'Las de tus máquinas.'} Las que da el socio se descuentan en su corte del mes; las del administrador las absorbe Agua/24.</p></div></div>
      <select className="m-input" value={month} onChange={(event) => setMonth(event.target.value)} aria-label="Mes">{lastMonths().map((value) => <option key={value} value={value}>{monthLabel(value)}</option>)}</select></div>
      {error && <p role="alert" className="m-notice m-error">{error} <button onClick={load}>Reintentar</button></p>}
      {!data && !error && <p className="st-muted">Cargando…</p>}
      {data && !items.length && <p className="st-muted">Sin cortesías en {monthLabel(month)}.</p>}
      {items.length > 0 && <>
        <p className="st-muted">A cargo del socio este mes: {Math.round(partnerLiters * 100) / 100} L despachados y {money(partnerCredits)} en abonos.</p>
        <div className="ct-table-wrap"><table className="st-sheet-table ct-table"><thead><tr><th>Fecha</th><th>Máquina</th><th>Tipo</th><th>Litros / monto</th><th>Motivo</th><th>Cliente</th><th>Autorizó</th><th>Paga</th></tr></thead>
          <tbody>{items.map((item) => <tr key={item.id}>
            <td>{new Date(item.createdAt).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
            <td>{machineName(item.machineId)}</td>
            <td>{TYPE_LABELS[item.type]}<small>{STATUS_LABELS[item.status] || item.status}</small></td>
            <td>{item.type === 'CREDIT' ? money(item.amountCents) : item.status === 'USED' ? `${item.litersDispensed} de ${item.liters} L` : `${item.liters} L`}</td>
            <td>{item.reason}</td>
            <td>{item.customerName || item.customerEmail || '—'}{item.customerPhone ? <small>{item.customerPhone}</small> : null}</td>
            <td>{item.grantedByName || (item.grantedByRole === 'ADMIN' ? 'Administrador' : 'Socio')}<small>{item.grantedByRole === 'ADMIN' ? 'Administrador' : 'Socio'}</small></td>
            <td>{bearerText(item.costBearer)}</td>
          </tr>)}</tbody></table></div>
      </>}
    </section>
  </div>;
}
