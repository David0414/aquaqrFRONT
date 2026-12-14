import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell, ComposedChart, Line } from 'recharts';
import Icon from '../../components/AppIcon';
import './partnerDashboard.css';

// Panel del socio: 4 indicadores del mes con comparativo, una gráfica grande y miniaturas que se intercambian.
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const COLORS = { blue: '#1f7fc2', teal: '#12806a', aqua: '#19b394', amber: '#f2a600', coral: '#f47230', violet: '#6a4ce2', grid: '#e3eaf0', ink: '#526377' };
const money = (cents) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(cents || 0) / 100);
const moneyShort = (cents) => `$${Math.round(Number(cents || 0) / 100).toLocaleString('es-MX')}`;
const num = (value, digits = 1) => Number(value || 0).toLocaleString('es-MX', { maximumFractionDigits: digits });
const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const monthName = (month) => { const [year, m] = String(month).split('-').map(Number); return `${MONTHS[m - 1]} ${year}`; };
const shortMonth = (month) => MONTHS[Number(month.slice(5)) - 1].slice(0, 3);

function currentMonth() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
}
function lastMonths(count = 12) {
  const [year, month] = currentMonth().split('-').map(Number);
  return Array.from({ length: count }, (_, index) => new Date(Date.UTC(year, month - 1 - index, 1)).toISOString().slice(0, 7));
}

function Change({ value, previousLabel }) {
  if (value == null) return <small className="pd-change">Sin datos para comparar</small>;
  const up = value > 0, flat = value === 0;
  return <small className={`pd-change ${flat ? '' : up ? 'is-up' : 'is-down'}`}><Icon name={flat ? 'Minus' : up ? 'TrendingUp' : 'TrendingDown'} size={13} />{flat ? 'Igual' : `${up ? '+' : ''}${num(value)}%`} vs {previousLabel}</small>;
}

// Avance al siguiente nivel, dibujado en SVG para poder descargarlo como imagen.
function ProgressChart({ data, mini }) {
  const p = data.progress;
  if (!p) return <div className="pd-empty-chart">Sin regla de reparto configurada</div>;
  const tiers = p.tiers.length ? p.tiers : [{ upTo: null, pct: p.percent }];
  const max = Math.max(...tiers.map((tier) => tier.upTo || 0), p.projected, p.garrafones, 1) * (tiers.some((t) => t.upTo == null) ? 1.15 : 1.05);
  const W = 640, H = mini ? 70 : 220, x = (value) => 20 + Math.min(1, value / max) * (W - 40), barY = mini ? 26 : 92, barH = mini ? 18 : 34;
  let start = 0;
  const bands = tiers.map((tier, index) => { const from = start, to = tier.upTo ?? max; start = to; return { from, to, pct: tier.pct, index }; });
  const shades = ['#d7eef8', '#c3e7dc', '#ffe6b3', '#ffd2bd'];
  return <svg viewBox={`0 0 ${W} ${H}`} className="pd-progress" role="img" aria-label={`Avance: ${p.garrafones} garrafones este mes`}>
    {bands.map((band) => <rect key={band.index} x={x(band.from)} y={barY} width={Math.max(0, x(band.to) - x(band.from))} height={barH} fill={shades[band.index % shades.length]} />)}
    <rect x={x(0)} y={barY} width={Math.max(2, x(p.garrafones) - x(0))} height={barH} rx="4" fill={COLORS.teal} />
    {p.projected > p.garrafones && <rect x={x(p.garrafones)} y={barY + barH / 2 - 2} width={Math.max(0, x(p.projected) - x(p.garrafones))} height="4" fill={COLORS.teal} opacity="0.45" />}
    {!mini && bands.map((band) => <g key={`l${band.index}`}>
      {band.index > 0 && <line x1={x(band.from)} x2={x(band.from)} y1={barY - 10} y2={barY + barH + 10} stroke="#7b8a99" strokeDasharray="5 4" />}
      <text x={(x(band.from) + x(band.to)) / 2} y={barY + barH + 30} textAnchor="middle" fontSize="13" fill={COLORS.ink}>{band.pct}%{band.to < max ? ` · hasta ${band.to}` : ''}</text></g>)}
    {!mini && <>
      <text x={x(p.garrafones)} y={barY - 16} textAnchor={p.garrafones / max > 0.8 ? 'end' : 'middle'} fontSize="15" fontWeight="700" fill="#182b40">{p.garrafones} garrafones</text>
      {p.projected > p.garrafones && <text x={x(p.projected)} y={barY - 16} textAnchor={p.projected / max > 0.85 ? 'end' : 'middle'} fontSize="12" fill={COLORS.ink}>proyección {p.projected}</text>}
      <text x="20" y={H - 22} fontSize="14" fill="#182b40">{p.next ? `Te faltan ${p.next.missing} garrafones para subir al ${p.next.percent}%.` : p.percent != null ? `Estás en el ${p.percent}%, el nivel más alto de tu escala.` : 'Garrafones vendidos en el mes.'}</text>
      {data.inProgress && <text x="20" y={H - 4} fontSize="12" fill={COLORS.ink}>{`A este ritmo cierras con ~${p.projected} garrafones${p.projectedPercent ? ` (${p.projectedPercent}%)` : ''}.`}</text>}
    </>}
  </svg>;
}

const axis = { tick: { fontSize: 11, fill: COLORS.ink }, axisLine: false, tickLine: false };

function chartFor(key, data, mini) {
  const tooltip = mini ? null : <Tooltip cursor={{ fill: '#00000008' }} contentStyle={{ borderRadius: 10, fontSize: 12 }} />;
  const height = '100%';
  if (key === 'daily') {
    const rows = data.daily.map((day) => ({ dia: Number(day.day.slice(8)), Garrafones: day.future ? null : day.garrafones, Ventas: day.salesCents / 100 }));
    return <ResponsiveContainer width="100%" height={height}><BarChart data={rows} margin={mini ? { top: 4, bottom: 0, left: 0, right: 0 } : { top: 8, right: 8, left: -18, bottom: 0 }}>
      {!mini && <CartesianGrid vertical={false} stroke={COLORS.grid} />}{!mini && <XAxis dataKey="dia" {...axis} interval="preserveStartEnd" />}{!mini && <YAxis {...axis} allowDecimals={false} />}{tooltip}
      <Bar dataKey="Garrafones" fill={COLORS.blue} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} /></BarChart></ResponsiveContainer>;
  }
  if (key === 'progress') return <ProgressChart data={data} mini={mini} />;
  if (key === 'hours') {
    const active = data.hours.filter((hour) => hour.purchases > 0);
    const from = Math.min(8, ...active.map((h) => h.hour)), to = Math.max(21, ...active.map((h) => h.hour));
    const rows = data.hours.filter((h) => h.hour >= from && h.hour <= to);
    const peak = Math.max(...rows.map((h) => h.garrafones), 0);
    return <ResponsiveContainer width="100%" height={height}><BarChart data={rows.map((h) => ({ hora: `${h.hour} h`, Garrafones: h.garrafones }))} margin={mini ? { top: 4, bottom: 0, left: 0, right: 0 } : { top: 8, right: 8, left: -18, bottom: 0 }}>
      {!mini && <CartesianGrid vertical={false} stroke={COLORS.grid} />}{!mini && <XAxis dataKey="hora" {...axis} interval={0} />}{!mini && <YAxis {...axis} />}{tooltip}
      <Bar dataKey="Garrafones" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false}>{rows.map((h) => <Cell key={h.hour} fill={peak && h.garrafones >= peak * 0.8 ? COLORS.coral : COLORS.blue} />)}</Bar></BarChart></ResponsiveContainer>;
  }
  if (key === 'sizes') {
    const palette = { 20: COLORS.blue, 10: COLORS.amber, 5: COLORS.aqua };
    const rows = data.sizes.filter((s) => s.purchases > 0).map((s) => ({ name: s.liters ? `${s.liters} L` : 'Otro', value: s.purchases, color: palette[s.liters] || COLORS.violet }));
    if (!rows.length) return <div className="pd-empty-chart">Sin ventas en el mes</div>;
    const total = rows.reduce((sum, r) => sum + r.value, 0);
    return <div className="pd-donut"><ResponsiveContainer width="100%" height={height}><PieChart><Pie data={rows} dataKey="value" nameKey="name" innerRadius={mini ? '45%' : '55%'} outerRadius="85%" stroke="#fff" strokeWidth={2} isAnimationActive={false}>
      {rows.map((r) => <Cell key={r.name} fill={r.color} />)}</Pie>{tooltip}</PieChart></ResponsiveContainer>
      {!mini && <ul className="pd-legend">{rows.map((r) => <li key={r.name}><i style={{ background: r.color }} />{r.name}<b>{Math.round(r.value / total * 100)}%</b><small>{r.value} compras</small></li>)}</ul>}</div>;
  }
  if (key === 'customers') {
    const rows = data.weeks.map((w) => ({ semana: `Días ${w.label}`, Recurrentes: w.future ? null : w.recurring, Nuevos: w.future ? null : w.newCustomers }));
    return <ResponsiveContainer width="100%" height={height}><BarChart data={rows} margin={mini ? { top: 4, bottom: 0, left: 0, right: 0 } : { top: 8, right: 8, left: -18, bottom: 0 }}>
      {!mini && <CartesianGrid vertical={false} stroke={COLORS.grid} />}{!mini && <XAxis dataKey="semana" {...axis} />}{!mini && <YAxis {...axis} allowDecimals={false} />}{tooltip}
      <Bar dataKey="Recurrentes" stackId="c" fill={COLORS.teal} maxBarSize={34} isAnimationActive={false} />
      <Bar dataKey="Nuevos" stackId="c" fill={COLORS.amber} radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} /></BarChart></ResponsiveContainer>;
  }
  const rows = data.history.map((h) => ({ mes: cap(shortMonth(h.month)), Garrafones: h.garrafones, Ganancia: h.shareCents == null ? null : h.shareCents / 100 }));
  return <ResponsiveContainer width="100%" height={height}><ComposedChart data={rows} margin={mini ? { top: 4, bottom: 0, left: 0, right: 0 } : { top: 8, right: 8, left: -18, bottom: 0 }}>
    {!mini && <CartesianGrid vertical={false} stroke={COLORS.grid} />}{!mini && <XAxis dataKey="mes" {...axis} interval={0} />}{!mini && <YAxis {...axis} />}{tooltip}
    <Bar dataKey="Garrafones" fill={COLORS.violet} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
    {!mini && <Line type="monotone" dataKey="Garrafones" stroke={COLORS.coral} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} legendType="none" />}</ComposedChart></ResponsiveContainer>;
}

const VIEWS = [
  { key: 'daily', title: 'Ventas por día', sub: 'Garrafones vendidos cada día' },
  { key: 'progress', title: 'Avance al siguiente nivel', sub: 'Garrafones del mes contra tu escala' },
  { key: 'hours', title: 'Horas pico', sub: 'Garrafones por hora del día (naranja = más venta)' },
  { key: 'sizes', title: 'Tamaños vendidos', sub: 'Compras de 5, 10 y 20 L' },
  { key: 'customers', title: 'Clientes', sub: 'Recurrentes y nuevos por semana' },
  { key: 'history', title: 'Histórico 12 meses', sub: 'Garrafones por mes' },
];

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Convierte el SVG de la gráfica grande en PNG.
async function svgToPng(svg, title) {
  const box = svg.getBoundingClientRect();
  const width = Math.max(600, Math.round(box.width)), height = Math.max(300, Math.round(box.height));
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); clone.setAttribute('width', width); clone.setAttribute('height', height);
  const xml = new XMLSerializer().serializeToString(clone);
  const image = new Image();
  await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`; });
  const scale = 2, pad = 24, head = 44;
  const canvas = document.createElement('canvas');
  canvas.width = (width + pad * 2) * scale; canvas.height = (height + pad * 2 + head) * scale;
  const ctx = canvas.getContext('2d'); ctx.scale(scale, scale);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#182b40'; ctx.font = '700 17px Inter, system-ui, sans-serif'; ctx.fillText(title, pad, pad + 16);
  ctx.drawImage(image, pad, pad + head - 8, width, height);
  ctx.fillStyle = '#9aa8b5'; ctx.font = '11px Inter, system-ui, sans-serif'; ctx.fillText('AGUA/24', width + pad - 50, height + pad * 2 + head - 10);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export default function PartnerDashboard({ machineId, machineName, request, path }) {
  const [month, setMonth] = useState(currentMonth()), [data, setData] = useState(null), [error, setError] = useState(''), [loading, setLoading] = useState(false);
  const [view, setView] = useState('daily'), [note, setNote] = useState('');
  const bigRef = useRef(null);
  useEffect(() => {
    let cancelled = false; setLoading(true);
    request(`${path}/dashboard?month=${month}`)
      .then((result) => { if (!cancelled) { setData(result); setError(''); } })
      .catch((failure) => { if (!cancelled) setError(failure.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [request, path, month]);
  const label = data ? `${cap(monthName(data.month))} · ${data.inProgress ? `al día ${data.dayOfMonth}` : 'mes completo'}` : cap(monthName(month));
  const previousLabel = data ? `${shortMonth(data.previousMonth)}${data.inProgress ? ` al día ${data.dayOfMonth}` : ''}` : '';
  const current = VIEWS.find((item) => item.key === view);
  const cur = data?.current;
  const kpis = useMemo(() => (!cur ? [] : [
    { key: 'earn', icon: 'Wallet', color: 'teal', label: 'Tu ganancia', value: cur.earnings ? money(cur.earnings.shareCents) : '—',
      sub: cur.earnings ? (cur.earnings.percent != null ? `Al ${cur.earnings.percent}% · más IVA ${money(cur.earnings.ivaCents)}` : 'Venta menos cuota por garrafón') : 'Falta la regla de reparto', change: data.changes.earnings },
    { key: 'garr', icon: 'Package', color: 'blue', label: 'Garrafones', value: num(cur.garrafones), sub: `${cur.purchases} compras`, change: data.changes.garrafones },
    { key: 'sales', icon: 'ShoppingBag', color: 'amber', label: 'Ventas', value: money(cur.salesCents), sub: `${num(cur.liters, 0)} litros`, change: data.changes.salesCents },
    { key: 'clients', icon: 'Users', color: 'violet', label: 'Clientes del mes', value: cur.customers, sub: `${cur.recurring} recurrentes · ${cur.newCustomers} nuevos`, change: data.changes.customers },
  ]), [cur, data]);

  const downloadPng = async () => {
    setNote('');
    const svg = bigRef.current?.querySelector('svg.recharts-surface, svg.pd-progress');
    if (!svg) { setNote('Esta gráfica no tiene datos para descargar.'); return; }
    try { downloadBlob(await svgToPng(svg, `${current.title} · ${label}`), `Agua24_${current.key}_${data.month}.png`); }
    catch { setNote('No se pudo generar la imagen.'); }
  };
  const downloadCsv = () => {
    const rows = [['Fecha', 'Garrafones', 'Compras', 'Ventas (MXN)'], ...data.daily.filter((d) => !d.future).map((d) => [d.day, d.garrafones, d.purchases, (d.salesCents / 100).toFixed(2)]),
      [], ['Total', cur.garrafones, cur.purchases, (cur.salesCents / 100).toFixed(2)], ['Tu ganancia (sin IVA)', cur.earnings ? (cur.earnings.shareCents / 100).toFixed(2) : '']];
    const csv = '﻿' + rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `Agua24_ventas_${machineId}_${data.month}.csv`);
  };
  const printPanel = () => {
    document.body.classList.add('pd-printing');
    const done = () => { document.body.classList.remove('pd-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
    setTimeout(done, 1500);
  };

  return <section className="pd-dashboard" aria-label="Panel del socio">
    <header className="pd-head">
      <div><p className="m-kicker">TU NEGOCIO · {machineName || machineId}</p><h2>{label}</h2></div>
      <div className="pd-tools">
        <select className="m-input" value={month} onChange={(event) => setMonth(event.target.value)} aria-label="Mes">{lastMonths().map((value) => <option key={value} value={value}>{cap(monthName(value))}{value === currentMonth() ? ' (en curso)' : ''}</option>)}</select>
        <button type="button" className="m-button" onClick={downloadPng} disabled={!data}><Icon name="ImageDown" size={15} />Gráfica</button>
        <button type="button" className="m-button" onClick={downloadCsv} disabled={!data}><Icon name="FileSpreadsheet" size={15} />Excel</button>
        <button type="button" className="m-button" onClick={printPanel} disabled={!data}><Icon name="Printer" size={15} />PDF</button>
      </div>
    </header>
    {error && <p role="alert" className="m-notice m-error">{error}</p>}
    {note && <p className="m-notice">{note}</p>}
    {!data && !error && <div className="m-empty" role="status">{loading ? 'Cargando tu panel…' : ''}</div>}
    {data && <>
      <div className="pd-kpis">{kpis.map((kpi) => <div key={kpi.key} className={`pd-kpi pd-${kpi.color}`}>
        <span className="pd-kpi-label"><Icon name={kpi.icon} size={15} />{kpi.label}</span><strong>{kpi.value}</strong><small>{kpi.sub}</small><Change value={kpi.change} previousLabel={previousLabel} /></div>)}</div>
      <div className="pd-big" ref={bigRef}>
        <div className="pd-big-head"><h3>{current.title}</h3><span>{current.sub}</span></div>
        <div className={`pd-big-chart pd-chart-${current.key}`}>{chartFor(current.key, data, false)}</div>
      </div>
      <div className="pd-thumbs">{VIEWS.map((item) => <button key={item.key} type="button" className={`pd-thumb ${view === item.key ? 'is-current' : ''}`} aria-pressed={view === item.key} onClick={() => setView(item.key)}>
        <span>{item.title}</span><div className="pd-thumb-chart">{chartFor(item.key, data, true)}</div></button>)}</div>
      <p className="pd-foot">Ventas registradas en la app EVA para {machineName || machineId}. {data.rule?.excludePromotionFunded ? 'Tu ganancia no cuenta los garrafones regalados ni lo pagado con saldo de promoción, como dice tu contrato.' : ''}</p>
    </>}
  </section>;
}
