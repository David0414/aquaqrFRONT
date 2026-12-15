import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../../components/AppIcon';
import ManagementDialog from './ManagementDialog';
import { money } from './useMachineManagement';
import { fileToDataUrl, imageFileToDataUrl, openDataUrl } from '../../lib/maintenanceMedia';
import './settlements.css';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const GARRAFON_LITERS = 20;

export function dayLabel(day) {
  if (!day) return '—';
  const date = new Date(`${day}T12:00:00Z`);
  const label = `${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()].slice(0, 3)}`;
  return label.charAt(0).toUpperCase() + label.slice(1);
}
export const monthLabel = (month) => { const [year, m] = String(month).split('-').map(Number); return `${MONTHS[m - 1]} ${year}`; };
const garrafones = (liters) => Math.round((Number(liters) || 0) / GARRAFON_LITERS * 10) / 10;
const ruleText = (rule) => {
  if (rule?.type === 'EVA_FEE') return `Agua/24 retiene ${money(rule.feePerGarrafonCents)} por garrafón`;
  if (rule?.type === 'TIERED_MONTHLY') return `Diario ${rule.percent}% · escala ${(rule.tiers || []).map((tier) => `${tier.upTo ? `≤${tier.upTo}` : 'más'}: ${tier.pct}%`).join(', ')} + IVA`;
  return `${rule?.percent ?? 20}% de la venta + IVA ${rule?.ivaPercent ?? 16}%`;
};
const KIND_TITLES = { MONTHLY_DIFF: 'Diferencia por escala', REIMBURSEMENT: 'Reembolso de agua y luz' };
export function settlementTitle(item) {
  return item.kind && item.kind !== 'DAILY' ? `${KIND_TITLES[item.kind] || 'Ajuste'} · ${monthLabel(item.month || item.day.slice(0, 7))}` : dayLabel(item.day);
}
function currentMonth() {
  const now = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit' }).format(new Date());
  return now.slice(0, 7);
}
function lastMonths(count = 12) {
  const [year, month] = currentMonth().split('-').map(Number);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - index, 1));
    return date.toISOString().slice(0, 7);
  });
}

function PayDialog({ item, request, onClose, onPaid }) {
  const [receipt, setReceipt] = useState(null), [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const pick = async (event) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    try {
      const dataUrl = /^image\//.test(file.type) ? await imageFileToDataUrl(file, { maxSide: 1600, quality: 0.75 }) : await fileToDataUrl(file);
      if (!/^data:(image\/|application\/pdf)/.test(dataUrl)) throw new Error('Sube una foto o un PDF del comprobante');
      setReceipt({ dataUrl, name: file.name }); setError('');
    } catch (failure) { setError(failure.message); }
  };
  const submit = async (event) => {
    event.preventDefault(); if (busy) return;
    if (!receipt) { setError('Sube el comprobante de la transferencia'); return; }
    setBusy(true); setError('');
    try {
      const result = await request(`/api/settlements/${encodeURIComponent(item.id)}/pay`, { method: 'POST', body: JSON.stringify({ receipt, reference: reference.trim() || undefined }) });
      onPaid(result.item);
    } catch (failure) { setError(failure.message); setBusy(false); }
  };
  return <ManagementDialog title="Registrar transferencia" description={`${item.partner?.name || item.partner?.email || 'Socio'} · ${settlementTitle(item)}`} busy={busy} onClose={onClose}>
    <form className="st-pay" onSubmit={submit}>
      <div className="st-pay-amount"><span>Monto a transferir</span><strong>{money(item.payableCents)}</strong><small>{item.kind === 'REIMBURSEMENT' ? 'Reembolso de agua y luz' : `${money(item.shareCents)} + IVA ${money(item.ivaCents)}`}</small></div>
      <label className="st-upload">
        <input type="file" accept="image/*,application/pdf" onChange={pick} />
        <Icon name={receipt ? 'FileCheck2' : 'Upload'} size={22} />
        <span>{receipt ? receipt.name : 'Sube el comprobante del banco (foto o PDF)'}</span>
      </label>
      {receipt && /^data:image\//.test(receipt.dataUrl) && <img className="st-receipt-preview" src={receipt.dataUrl} alt="Vista previa del comprobante" />}
      <label className="m-field"><span>Referencia o folio (opcional)</span><input className="m-input" value={reference} maxLength={80} onChange={(event) => setReference(event.target.value)} placeholder="Ej. 1234567" /></label>
      {error && <p role="alert" className="m-notice m-error">{error}</p>}
      <div className="m-dialog-actions"><button type="button" className="m-button" onClick={onClose} disabled={busy}>Cancelar</button>
        <button type="submit" className="m-button m-primary" disabled={busy}><Icon name="CheckCircle2" size={16} />{busy ? 'Guardando…' : 'Marcar como pagado'}</button></div>
    </form>
  </ManagementDialog>;
}

const METER_LABELS = { POWER: { concept: 'Luz', icon: 'Zap' }, WATER: { concept: 'Agua', icon: 'Droplets' } };
const num = (value, digits = 3) => (Number(value) || 0).toLocaleString('es-MX', { maximumFractionDigits: digits });
const centsFromPesos = (value) => (value === '' || value == null ? null : Math.round(Number(value) * 100));
const pesosFromCents = (value) => (value == null ? '' : String(value / 100));

async function openMeterPhoto(request, id) {
  const result = await request(`/api/settlements/meters/readings/${encodeURIComponent(id)}/photo`);
  openDataUrl(result.photo.dataUrl);
}

// Lecturas de medidor (solo admin): número + foto; el sistema toma la lectura anterior y calcula consumo × tarifa.
function MeterReadingsEditor({ data, request, onSaved }) {
  const machines = (data.partnerMachines?.length ? data.partnerMachines : data.machines.map((line) => ({ id: line.machineId, name: line.machine?.name })));
  const [machineId, setMachineId] = useState(machines[0]?.id || '');
  const [info, setInfo] = useState(null), [meter, setMeter] = useState('POWER'), [reading, setReading] = useState('');
  const [photo, setPhoto] = useState(null), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!machineId) return undefined;
    let cancelled = false;
    request(`/api/settlements/meters/${encodeURIComponent(machineId)}?month=${data.month}`)
      .then((result) => { if (!cancelled) { setInfo(result); setError(''); } })
      .catch((failure) => { if (!cancelled) setError(failure.message); });
    return () => { cancelled = true; };
  }, [machineId, data.month, request, version]);
  if (!machineId) return null;
  const current = info?.meters?.find((item) => item.meter === meter);
  const previous = current?.lastReading ? current.lastReading.reading : current?.initialReading;
  const initialMode = Boolean(current) && previous == null;
  const value = reading === '' ? null : Number(reading);
  const calc = current && previous != null && current.rateCents != null && value != null && Number.isFinite(value)
    ? { consumption: Math.round((value - previous) * 1000) / 1000, amountCents: Math.round(Math.round((value - previous) * 1000) / 1000 * current.rateCents) } : null;
  const partnerName = data.partner?.name || data.partner?.email || 'el socio';
  const pick = async (event) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    try { setPhoto({ dataUrl: await imageFileToDataUrl(file, { maxSide: 1600, quality: 0.75 }), name: file.name }); setError(''); }
    catch (failure) { setError(failure.message); }
  };
  const save = async (event) => {
    event.preventDefault(); if (busy) return;
    if (reading === '') { setError('Escribe la lectura del medidor'); return; }
    if (!initialMode && current?.rateCents == null) { setError(`Falta configurar tarifa de ${METER_LABELS[meter].concept.toLowerCase()}: no se puede generar el corte todavía`); return; }
    if (calc && calc.consumption < 0) { setError(`La lectura nueva no puede ser menor que la anterior (${num(previous)})`); return; }
    if (!photo) { setError('Sube la foto del medidor'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      await request(`/api/settlements/meters/${encodeURIComponent(machineId)}/${initialMode ? 'initial' : 'readings'}`, { method: 'POST', body: JSON.stringify({ meter, reading: Number(reading), photo, month: data.month }) });
      setMessage(initialMode ? `Lectura inicial de ${METER_LABELS[meter].concept.toLowerCase()} guardada con su foto.` : `Lectura de ${METER_LABELS[meter].concept.toLowerCase()} guardada. El reembolso del mes se actualizó.`);
      setReading(''); setPhoto(null); setVersion((v) => v + 1); onSaved();
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  const remove = async (item) => {
    setBusy(true); setError(''); setMessage('');
    try { await request(`/api/settlements/meters/readings/${encodeURIComponent(item.id)}`, { method: 'DELETE' }); setMessage('Lectura borrada.'); setVersion((v) => v + 1); onSaved(); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  const lastIds = new Set((info?.meters || []).map((item) => item.lastId).filter(Boolean));
  return <section className="m-surface st-reimburse st-no-print"><h3><Icon name="Gauge" size={17} />Reembolso de agua y luz · lecturas de medidor</h3>
    <p className="st-muted">Escribe la lectura nueva y sube la foto del medidor. La app toma la lectura anterior, calcula el consumo por la tarifa y lo suma al corte de reembolso de {monthLabel(data.month)}.</p>
    {machines.length > 1 && <label className="m-field"><span>Máquina</span><select className="m-input" value={machineId} onChange={(event) => setMachineId(event.target.value)}>{machines.map((item) => <option key={item.id} value={item.id}>{item.name || item.id}</option>)}</select></label>}
    {info && !info.hasRule && <p className="m-notice">Esta máquina no tiene regla de reparto. Configura tarifas y lecturas iniciales en "Reglas de reparto por máquina".</p>}
    <form className="st-meter-form" onSubmit={save}>
      <div className="st-meter-toggle" role="radiogroup" aria-label="Medidor">{Object.entries(METER_LABELS).map(([key, item]) => <button key={key} type="button" role="radio" aria-checked={meter === key} className={meter === key ? 'is-current' : ''} onClick={() => { setMeter(key); setReading(''); }}><Icon name={item.icon} size={15} />{item.concept}</button>)}</div>
      <div className="st-meter-grid">
        <div className="st-meter-prev"><span>Lectura anterior</span><strong>{previous != null ? `${num(previous)} ${current?.unit || ''}` : '—'}</strong><small>{current?.lastReading ? `${current.lastReading.isInitial ? 'Inicial · ' : ''}${new Date(current.lastReading.readAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}` : previous != null ? 'Lectura inicial (instalación)' : 'Sin lectura inicial'}</small></div>
        <label className="m-field"><span>{initialMode ? 'Lectura inicial' : 'Lectura nueva'} ({current?.unit || ''})</span><input className="m-input" type="number" inputMode="decimal" min="0" step="any" value={reading} onChange={(event) => setReading(event.target.value)} placeholder={previous != null ? String(previous) : ''} /></label>
        <label className="st-upload st-meter-photo"><input type="file" accept="image/*" capture="environment" onChange={pick} /><Icon name={photo ? 'CheckCircle2' : 'Camera'} size={20} /><span>{photo ? 'Foto lista' : 'Foto del medidor'}</span></label>
      </div>
      {photo && <img className="st-receipt-preview" src={photo.dataUrl} alt="Foto del medidor" />}
      {calc && <p className={`st-meter-calc ${calc.consumption < 0 ? 'is-error' : ''}`}>{calc.consumption < 0
        ? `La lectura nueva no puede ser menor que la anterior (${num(previous)}).`
        : <>Consumo <b>{num(calc.consumption)} {current.unit}</b> × {money(current.rateCents)} = <b>{money(calc.amountCents)}</b> · a transferir a {partnerName}</>}</p>}
      {initialMode && <p className="m-notice">Primero registra la <b>lectura inicial</b> de este medidor (la de la instalación) con su foto de evidencia. No genera pago.</p>}
      {!initialMode && current && current.rateCents == null && <p className="m-notice">Falta configurar tarifa de {METER_LABELS[meter].concept.toLowerCase()} en "Reglas de reparto por máquina". Sin tarifa no se genera corte.</p>}
      {error && <p role="alert" className="m-notice m-error">{error}</p>}
      <div className="st-reimburse-actions"><button type="submit" className="m-button m-primary" disabled={busy}><Icon name="Save" size={15} />{busy ? 'Guardando…' : initialMode ? 'Guardar lectura inicial' : 'Guardar lectura'}</button>{message && <span className="st-muted">{message}</span>}</div>
    </form>
    {info?.readings?.length > 0 && <div className="st-meter-list"><p className="st-rule-label">Lecturas de {monthLabel(data.month)}</p>{info.readings.map((item) => <div key={item.id} className="st-meter-item">
      <span><b>{METER_LABELS[item.meter]?.concept}</b> {item.isInitial ? `lectura inicial ${num(item.reading)} ${item.unit}` : <>{num(item.previousReading)} → {num(item.reading)} = {num(item.consumption)} {item.unit} · {money(item.amountCents)}</>}</span>
      <span className="st-row-actions"><button type="button" className="m-button" onClick={() => openMeterPhoto(request, item.id).catch((failure) => setError(failure.message))}><Icon name="Image" size={14} />Foto</button>
        {lastIds.has(item.id) && <button type="button" className="m-button st-link" disabled={busy} onClick={() => remove(item)}>Borrar</button>}</span></div>)}</div>}
  </section>;
}

function MonthlySummary({ isAdmin, request, partners, onClose, initialMonth }) {
  const [month, setMonth] = useState(initialMonth || lastMonths(2)[1]), [partnerId, setPartnerId] = useState(partners[0]?.id || '');
  const [data, setData] = useState(null), [error, setError] = useState(''), [loading, setLoading] = useState(false), [version, setVersion] = useState(0);
  const [sendMsg, setSendMsg] = useState('');
  useEffect(() => {
    if (isAdmin && !partnerId) return undefined;
    let cancelled = false; setLoading(true);
    request(`/api/settlements/monthly?month=${month}${isAdmin ? `&partnerId=${encodeURIComponent(partnerId)}` : ''}`)
      .then((result) => { if (!cancelled) { setData(result); setError(''); } })
      .catch((failure) => { if (!cancelled) setError(failure.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [isAdmin, partnerId, month, request, version]);
  const resend = async () => {
    setSendMsg('');
    try { await request('/api/settlements/monthly/send', { method: 'POST', body: JSON.stringify({ partnerId: data.partner.id, month }) }); setSendMsg('Resumen enviado por correo.'); setVersion((value) => value + 1); }
    catch (failure) { setSendMsg(failure.message); }
  };
  const totals = data?.totals;
  const closed = month < currentMonth();
  return <div className="st-summary-overlay" role="dialog" aria-modal="true" aria-label="Resumen mensual">
    <div className="st-summary-toolbar">
      <button type="button" className="m-button" onClick={onClose}><Icon name="ArrowLeft" size={16} />Volver</button>
      <select className="m-input" value={month} onChange={(event) => setMonth(event.target.value)} aria-label="Mes">{lastMonths().map((value) => <option key={value} value={value}>{monthLabel(value)}{value === currentMonth() ? ' (en curso)' : ''}</option>)}</select>
      {isAdmin && <select className="m-input" value={partnerId} onChange={(event) => setPartnerId(event.target.value)} aria-label="Socio">{partners.map((partner) => <option key={partner.id} value={partner.id}>{partner.name || partner.email}</option>)}</select>}
      <button type="button" className="m-button m-primary" onClick={() => window.print()} disabled={!totals}><Icon name="Download" size={16} />Descargar PDF</button>
      {isAdmin && closed && totals && <button type="button" className="m-button" onClick={resend}><Icon name="Mail" size={16} />{data.emailedAt ? 'Reenviar correo' : 'Enviar correo'}</button>}
      {sendMsg && <span className="st-muted">{sendMsg}</span>}
    </div>
    {!closed && <p className="m-notice">El mes aún no cierra: el porcentaje de la escala y la diferencia son preliminares.</p>}
    <article className="st-sheet">
      <header><div><p className="m-kicker">AGUA/24 · RESUMEN MENSUAL</p><h1>{monthLabel(month)}</h1></div><div className="st-sheet-to"><span>Socio</span><strong>{data?.partner?.name || data?.partner?.email || '—'}</strong><small>{data?.partner?.email}</small></div></header>
      {loading && <p className="st-muted">Cargando resumen…</p>}
      {error && <p role="alert" className="m-notice m-error">{error}</p>}
      {totals && <>
        <table className="st-sheet-table"><thead><tr><th>Máquina</th><th>Garrafones</th><th>Venta</th><th>%</th><th>Participación</th></tr></thead>
          <tbody>{data.machines.length ? data.machines.map((line) => <tr key={line.machineId}><td>{line.machine?.name || line.machineId}<small>{line.machine?.address || line.machine?.location || ''}</small><small>{ruleText(line.rule)}</small>{line.promoExcludedCents > 0 && <small>No incluye {money(line.promoExcludedCents)} pagados con saldo de promoción</small>}</td><td>{line.garrafones}</td><td>{money(line.salesCents)}</td><td>{line.percent}%</td><td>{money(line.shareCents)}</td></tr>)
            : <tr><td colSpan={5} className="st-muted">Sin ventas en este mes.</td></tr>}</tbody></table>
        <div className="st-sheet-totals">
          <div><span>Venta total del mes</span><strong>{money(totals.salesCents)}</strong></div>
          <div><span>Garrafones</span><strong>{totals.garrafones}</strong></div>
          <div><span>Porcentaje aplicado</span><strong>{totals.percent != null ? `${totals.percent}%` : 'Por máquina'}</strong></div>
          <div><span>Subtotal (participación del socio)</span><strong>{money(totals.shareCents)}</strong></div>
          <div><span>IVA</span><strong>{money(totals.ivaCents)}</strong></div>
          <div className="st-total"><span>Total a facturar</span><strong>{money(totals.payableCents)}</strong></div>
          <div><span>Cortes diarios ({data.machines[0]?.rule?.percent ?? 20}%)</span><strong>{money(totals.dailyPayableCents)}</strong></div>
          <div><span>Diferencia por escala</span><strong>{money(totals.diffCents)}</strong></div>
          {totals.reimbursementCents > 0 && <div><span>Reembolso de agua y luz</span><strong>{money(totals.reimbursementCents)}</strong></div>}
          {totals.rentCents > 0 && <div><span>Renta del mes</span><strong>-{money(totals.rentCents)}</strong></div>}
          {(data.courtesies?.partner?.dispenses > 0 || data.courtesies?.partner?.credits > 0) && <div><span>Cortesías del socio{data.courtesies.partner.pendingRate ? ' (costo por litro pendiente)' : ''}</span><strong>-{money(totals.courtesyCents)}</strong></div>}
          <div><span>Transferido</span><strong>{money(totals.paidCents)}</strong></div>
          <div className={totals.pendingCents ? 'st-diff' : ''}><span>Pendiente por transferir</span><strong>{money(totals.pendingCents)}</strong></div>
        </div>
        {data.meterReadings?.some((item) => !item.isInitial) ? <><h2>Reembolso de agua y luz</h2><table className="st-sheet-table st-meter-table"><thead><tr><th>Medidor</th><th>Anterior</th><th>Nueva</th><th>Consumo</th><th>Tarifa</th><th>Monto</th><th className="st-no-print">Foto</th></tr></thead>
          <tbody>{data.meterReadings.filter((item) => !item.isInitial).map((item) => <tr key={item.id}><td>{METER_LABELS[item.meter]?.concept || item.meter}<small>{new Date(item.readAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}</small></td><td>{num(item.previousReading)}</td><td>{num(item.reading)}</td><td>{num(item.consumption)} {item.unit}</td><td>{money(item.rateCents)}/{item.unit}</td><td>{money(item.amountCents)}</td>
            <td className="st-no-print"><button type="button" className="m-button st-link" onClick={() => openMeterPhoto(request, item.id).catch((failure) => setError(failure.message))}>Ver foto</button></td></tr>)}
            {(data.reimbursements || []).filter((item) => item.source !== 'METER' && !data.meterReadings.some((reading) => METER_LABELS[reading.meter]?.concept === item.concept)).map((item) => <tr key={`m-${item.concept}`}><td>{item.concept}</td><td>—</td><td>—</td><td>{item.quantity != null ? `${item.quantity} ${item.unit || ''}` : '—'}</td><td>—</td><td>{money(item.amountCents)}</td><td className="st-no-print" /></tr>)}</tbody></table>
          <p className="st-sheet-note">Fotos de los medidores disponibles en la app de Agua/24.</p></>
          : data.reimbursements?.length > 0 && <><h2>Reembolso de agua y luz</h2><table className="st-sheet-table"><thead><tr><th>Concepto</th><th>Cantidad</th><th>Monto</th></tr></thead>
          <tbody>{data.reimbursements.map((item) => <tr key={item.concept}><td>{item.concept}</td><td>{item.quantity != null ? `${item.quantity} ${item.unit || ''}` : '—'}</td><td>{money(item.amountCents)}</td></tr>)}</tbody></table></>}
        {data.courtesies?.items?.length > 0 && <><h2>Cortesías del mes</h2>
          <table className="st-sheet-table"><thead><tr><th>Fecha</th><th>Cortesía</th><th>Motivo</th><th>Quién paga</th><th>Descuento</th></tr></thead>
            <tbody>{data.courtesies.items.map((item) => {
              const partnerPays = item.costBearer === 'PARTNER';
              const amount = item.type === 'CREDIT' ? item.amountCents : item.costPerLiterCents != null ? Math.round(item.litersDispensed * item.costPerLiterCents) : null;
              return <tr key={item.id}><td>{new Date(item.createdAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}<small>{item.machineId}</small></td>
                <td>{item.type === 'CREDIT' ? `Abono de saldo ${money(item.amountCents)}` : `Despacho ${num(item.litersDispensed, 2)} L`}{item.customerName ? <small>{item.customerName}</small> : null}</td>
                <td>{item.reason}<small>Autorizó {item.grantedByName || (item.grantedByRole === 'ADMIN' ? 'Administrador' : 'Socio')}</small></td>
                <td>{partnerPays ? 'Socio' : 'Agua/24'}</td>
                <td>{!partnerPays ? '—' : amount == null ? 'Costo por litro pendiente' : `-${money(amount)}`}</td></tr>;
            })}</tbody></table>
          <p className="st-sheet-note">Las cortesías no cuentan como venta. Las que da el socio se descuentan a su costo (litros × costo por litro + abonos de saldo); las del administrador las absorbe Agua/24.</p></>}
        <h2>Detalle de cortes</h2>
        <table className="st-sheet-table st-sheet-days"><thead><tr><th>Corte</th><th>Garrafones</th><th>Venta</th><th>A pagar</th><th>Estado</th></tr></thead>
          <tbody>{data.settlements.map((row) => <tr key={row.id}><td>{settlementTitle(row)}{data.machines.length > 1 ? <small>{row.machineId}</small> : null}</td><td>{row.kind === 'DAILY' ? garrafones(row.countedLiters ?? row.liters) : row.detail?.garrafones ?? '—'}</td><td>{row.kind === 'DAILY' ? money(row.salesCents) : '—'}</td><td>{money(row.payableCents)}</td><td>{row.status === 'PAID' ? `Pagado${row.reference ? ` · ${row.reference}` : ''}` : `Pendiente · límite ${dayLabel(row.dueDay)}`}</td></tr>)}</tbody></table>
        <p className="st-sheet-foot">Para facturar la participación: subtotal {money(totals.shareCents)}, IVA {money(totals.ivaCents)}, total {money(totals.payableCents)}. Generado por la app de Agua/24.</p>
      </>}
    </article>
    {isAdmin && totals && <MeterReadingsEditor key={`${data.partner?.id}:${month}`} data={data} request={request} onSaved={() => setVersion((value) => value + 1)} />}
  </div>;
}

const DEFAULT_TIERS = [{ upTo: 300, pct: 20 }, { upTo: 400, pct: 22 }, { upTo: '', pct: 25 }];
function RulesEditor({ request }) {
  const [items, setItems] = useState(null), [drafts, setDrafts] = useState({}), [message, setMessage] = useState(''), [busy, setBusy] = useState('');
  const load = useCallback(() => request('/api/settlements/rules').then((data) => setItems((data.items || []).filter((item) => item.machine.partnerId))).catch((failure) => setMessage(failure.message)), [request]);
  useEffect(() => { load(); }, [load]);
  if (!items?.length) return null;
  const draftFor = (item) => drafts[item.machine.id] || {
    percent: item.rule?.percent ?? 20, ivaPercent: item.rule?.ivaPercent ?? 16, startDay: item.rule?.startDay || '',
    active: item.rule ? item.rule.active : false, excludePromotionFunded: item.rule ? item.rule.excludePromotionFunded !== false : true,
    tiers: (item.rule?.tiers || DEFAULT_TIERS).map((tier) => ({ upTo: tier.upTo ?? '', pct: tier.pct })),
    kwhRate: pesosFromCents(item.rule?.kwhRateCents), waterRate: pesosFromCents(item.rule?.waterRateCents),
    courtesyCost: pesosFromCents(item.rule?.courtesyCostPerLiterCents),
  };
  const set = (id, patch) => setDrafts((current) => ({ ...current, [id]: { ...draftFor(items.find((item) => item.machine.id === id)), ...current[id], ...patch } }));
  const setTier = (id, index, key, value) => { const draft = draftFor(items.find((item) => item.machine.id === id)); const tiers = draft.tiers.map((tier, i) => (i === index ? { ...tier, [key]: value } : tier)); set(id, { tiers }); };
  const save = async (item) => {
    const draft = draftFor(item); setBusy(item.machine.id); setMessage('');
    try {
      const tiers = draft.tiers.map((tier) => ({ ...(tier.upTo === '' || tier.upTo == null ? {} : { upTo: Number(tier.upTo) }), pct: Number(tier.pct) }));
      await request(`/api/settlements/rules/${encodeURIComponent(item.machine.id)}`, { method: 'PUT', body: JSON.stringify({ type: 'TIERED_MONTHLY', percent: Number(draft.percent), ivaPercent: Number(draft.ivaPercent), tiers, payDays: 2, monthlyDiffDays: 5, excludePromotionFunded: draft.excludePromotionFunded, startDay: draft.startDay || undefined, active: draft.active,
        kwhRateCents: centsFromPesos(draft.kwhRate), waterRateCents: centsFromPesos(draft.waterRate),
        courtesyCostPerLiterCents: centsFromPesos(draft.courtesyCost) }) });
      setMessage(`Regla guardada para ${item.machine.name || item.machine.id}.`); load();
    } catch (failure) { setMessage(failure.message); } finally { setBusy(''); }
  };
  return <details className="m-surface st-rules"><summary><Icon name="Percent" size={18} />Reglas de reparto por máquina</summary>
    {items.map((item) => { const draft = draftFor(item); return <div key={item.machine.id} className="st-rule">
      <div className="st-rule-head"><div><strong>{item.machine.name || item.machine.id}</strong><small>{item.machine.partner?.name || item.machine.partner?.email}</small></div>
        <label className="st-check"><input type="checkbox" checked={draft.active} onChange={(event) => set(item.machine.id, { active: event.target.checked })} />Generar cortes</label></div>
      <div className="st-rule-grid">
        <label className="m-field"><span>% diario</span><input className="m-input" type="number" min="0" max="100" step="0.5" value={draft.percent} onChange={(event) => set(item.machine.id, { percent: event.target.value })} /></label>
        <label className="m-field"><span>IVA %</span><input className="m-input" type="number" min="0" max="100" value={draft.ivaPercent} onChange={(event) => set(item.machine.id, { ivaPercent: event.target.value })} /></label>
        <label className="m-field"><span>Desde</span><input className="m-input" type="date" value={draft.startDay} onChange={(event) => set(item.machine.id, { startDay: event.target.value })} /></label>
      </div>
      <p className="st-rule-label">Escala mensual (garrafones del mes → % sobre todas las ventas)</p>
      <div className="st-tiers">{draft.tiers.map((tier, index) => <div key={index} className="st-tier">
        <label className="m-field"><span>{index === draft.tiers.length - 1 ? 'Más de' : 'Hasta'}</span>{index === draft.tiers.length - 1
          ? <input className="m-input" value={draft.tiers[index - 1]?.upTo ?? ''} disabled aria-label="Último rango" />
          : <input className="m-input" type="number" min="1" value={tier.upTo} onChange={(event) => setTier(item.machine.id, index, 'upTo', event.target.value)} />}</label>
        <label className="m-field"><span>%</span><input className="m-input" type="number" min="0" max="100" step="0.5" value={tier.pct} onChange={(event) => setTier(item.machine.id, index, 'pct', event.target.value)} /></label></div>)}</div>
      <p className="st-rule-label">Tarifas para el reembolso de agua y luz (de los recibos del socio)</p>
      <div className="st-meter-rule">
        <label className="m-field"><span>Tarifa luz ($/kWh)</span><input className="m-input" type="number" min="0" step="0.01" value={draft.kwhRate} onChange={(event) => set(item.machine.id, { kwhRate: event.target.value })} placeholder="Falta configurar" /></label>
        <label className="m-field"><span>Tarifa agua ($/m³)</span><input className="m-input" type="number" min="0" step="0.01" value={draft.waterRate} onChange={(event) => set(item.machine.id, { waterRate: event.target.value })} placeholder="Falta configurar" /></label>
      </div>
      <small className="st-muted">Puedes dejarlas vacías: mientras falte una tarifa no se genera corte de reembolso de ese medidor. La lectura inicial con foto se registra en el resumen mensual.</small>
      <p className="st-rule-label">Cortesías del socio</p>
      <div className="st-meter-rule">
        <label className="m-field"><span>Costo por litro ($/L)</span><input className="m-input" type="number" min="0" step="0.01" value={draft.courtesyCost} onChange={(event) => set(item.machine.id, { courtesyCost: event.target.value })} placeholder="Pendiente" /></label>
      </div>
      <small className="st-muted">Agua + luz + insumos por litro. Se le descuenta al socio por cada litro que regale en un despacho de cortesía. Vacío: los litros se muestran pero no se descuentan.</small>
      <label className="st-check"><input type="checkbox" checked={draft.excludePromotionFunded} onChange={(event) => set(item.machine.id, { excludePromotionFunded: event.target.checked })} />No contar garrafones regalados ni lo pagado con saldo de promoción</label>
      <div><button type="button" className="m-button" disabled={busy === item.machine.id} onClick={() => save(item)}>Guardar regla</button></div>
    </div>; })}
    {message && <p className="st-muted">{message}</p>}
  </details>;
}

export default function PartnerSettlements({ isAdmin, request, partners = [], initialMonth }) {
  const [data, setData] = useState(null), [error, setError] = useState(''), [filter, setFilter] = useState('PENDING');
  const [paying, setPaying] = useState(null), [summaryOpen, setSummaryOpen] = useState(Boolean(initialMonth)), [busyId, setBusyId] = useState('');
  const load = useCallback(async () => {
    try { setData(await request('/api/settlements')); setError(''); } catch (failure) { setError(failure.message); }
  }, [request]);
  useEffect(() => { load(); }, [load]);
  const items = useMemo(() => (data?.items || []).filter((item) => filter === 'ALL' || item.status === filter), [data, filter]);
  const paidThisMonth = useMemo(() => (data?.items || []).filter((item) => item.status === 'PAID' && item.paidAt && new Date(item.paidAt).toISOString().slice(0, 7) === currentMonth()).reduce((sum, item) => sum + item.payableCents, 0), [data]);
  const partnerOptions = useMemo(() => {
    const map = new Map(partners.map((partner) => [partner.id, partner]));
    (data?.items || []).forEach((item) => item.partner && map.set(item.partner.id, item.partner));
    return [...map.values()];
  }, [partners, data]);
  const openReceipt = async (item) => {
    setBusyId(item.id);
    try { const result = await request(`/api/settlements/${encodeURIComponent(item.id)}/receipt`); openDataUrl(result.receipt.dataUrl); }
    catch (failure) { setError(failure.message); } finally { setBusyId(''); }
  };
  const unpay = async (item) => {
    setBusyId(item.id);
    try { await request(`/api/settlements/${encodeURIComponent(item.id)}/unpay`, { method: 'POST', body: '{}' }); await load(); }
    catch (failure) { setError(failure.message); } finally { setBusyId(''); }
  };

  if (summaryOpen) return <MonthlySummary isAdmin={isAdmin} request={request} partners={partnerOptions} initialMonth={initialMonth} onClose={() => setSummaryOpen(false)} />;
  return <div className="st-page">
    <section className="st-heading"><div><p className="m-kicker">{isAdmin ? 'PAGOS A SOCIOS' : 'TUS CORTES'}</p><h1>Cortes</h1>
      <p>{isAdmin ? 'Cada día cerrado se calcula la parte del socio al 20% + IVA; al cierre del mes se paga la diferencia por escala. Transfiere a tiempo y sube el comprobante.' : 'Lo que te corresponde de cada día de venta y el comprobante de cada transferencia.'}</p></div>
      <button type="button" className="m-button m-primary" onClick={() => setSummaryOpen(true)} disabled={isAdmin && !partnerOptions.length}><Icon name="FileText" size={16} />Resumen mensual</button></section>
    <div className="st-counters">
      <div className={data?.overdueCount ? 'st-alert' : ''}><span>{isAdmin ? 'Por pagar' : 'Por recibir'}</span><strong>{money(data?.pendingCents)}</strong><small>{data?.pendingCount || 0} corte(s){data?.overdueCount ? ` · ${data.overdueCount} vencido(s)` : ''}</small></div>
      <div><span>{isAdmin ? 'Pagado este mes' : 'Recibido este mes'}</span><strong>{money(paidThisMonth)}</strong><small>{monthLabel(currentMonth())}</small></div>
    </div>
    {error && <p role="alert" className="m-notice m-error">{error} <button onClick={load}>Reintentar</button></p>}
    <div className="st-filter" role="tablist" aria-label="Filtrar cortes">{[['PENDING', 'Pendientes'], ['PAID', 'Pagados'], ['ALL', 'Todos']].map(([key, label]) => <button key={key} role="tab" aria-selected={filter === key} className={filter === key ? 'is-current' : ''} onClick={() => setFilter(key)}>{label}</button>)}</div>
    {!data && !error && <div className="m-surface st-muted">Cargando cortes…</div>}
    {data && !items.length && <div className="m-empty"><Icon name="ReceiptText" size={36} /><h2>{filter === 'PENDING' ? 'Sin cortes pendientes' : 'Aún no hay cortes'}</h2><p>Los cortes se generan solos cada día cerrado con ventas en máquinas que tienen regla de reparto.</p></div>}
    <div className="st-list">{items.map((item) => <article key={item.id} className={`st-row ${item.overdue ? 'is-overdue' : ''}`}>
      <div className="st-row-main"><strong>{settlementTitle(item)}</strong><span>{item.machine?.name || item.machineId}{isAdmin && item.partner ? ` · ${item.partner.name || item.partner.email}` : ''}</span>
        {item.kind === 'DAILY' && item.promoExcludedCents > 0 && <small>Sin {money(item.promoExcludedCents)} de promoción</small>}</div>
      {item.kind === 'REIMBURSEMENT'
        ? <div className="st-row-figures st-row-figures-wide">{(item.detail?.reimbursements || []).map((line) => <div key={line.concept}><span>{line.concept}{line.quantity != null ? ` · ${line.quantity} ${line.unit || ''}` : ''}</span><b>{money(line.amountCents)}</b></div>)}<div className="st-pay-col"><span>A pagar</span><b>{money(item.payableCents)}</b></div></div>
        : <div className="st-row-figures">
          <div><span>Garrafones</span><b>{item.kind === 'MONTHLY_DIFF' ? item.detail?.garrafones : garrafones(item.countedLiters ?? item.liters)}</b></div>
          <div><span>{item.kind === 'MONTHLY_DIFF' ? 'Venta del mes' : 'Venta'}</span><b>{money(item.salesCents)}</b></div>
          <div><span>{item.kind === 'MONTHLY_DIFF' ? `Dif. ${item.detail?.percent}% vs ${item.rule?.percent ?? 20}%` : item.rule?.type === 'EVA_FEE' ? 'Al dueño' : `${item.rule?.percent ?? 20}%`}</span><b>{money(item.shareCents)}</b></div>
          <div><span>IVA</span><b>{money(item.ivaCents)}</b></div>
          <div className="st-pay-col"><span>A pagar</span><b>{money(item.payableCents)}</b></div>
        </div>}
      <div className="st-row-status">
        {item.status === 'PAID'
          ? <span className="m-badge m-green"><Icon name="CheckCircle2" size={13} />Pagado {item.paidAt ? new Date(item.paidAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) : ''}</span>
          : <span className={`m-badge ${item.overdue ? 'm-danger-badge' : 'm-amber'}`}><Icon name="Clock3" size={13} />{item.overdue ? 'Vencido' : 'Límite'} {dayLabel(item.dueDay)}</span>}
        <div className="st-row-actions">
          {item.status === 'PAID' && <button type="button" className="m-button" disabled={busyId === item.id} onClick={() => openReceipt(item)}><Icon name="Paperclip" size={15} />Comprobante</button>}
          {isAdmin && item.status === 'PENDING' && <button type="button" className="m-button m-primary" onClick={() => setPaying(item)}><Icon name="Upload" size={15} />Marcar pagado</button>}
          {isAdmin && item.status === 'PAID' && <button type="button" className="m-button st-link" disabled={busyId === item.id} onClick={() => unpay(item)}>Deshacer</button>}
        </div>
      </div>
    </article>)}</div>
    {isAdmin && <RulesEditor request={request} />}
    {paying && <PayDialog item={paying} request={request} onClose={() => setPaying(null)} onPaid={() => { setPaying(null); load(); }} />}
  </div>;
}
