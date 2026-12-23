import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@clerk/clerk-react';
import Icon from '../../components/AppIcon';
import BottomTabNavigation from '../../components/ui/BottomTabNavigation';
import { COMPLAINT_REASONS, COMPLAINT_STATUS, cleanPhone, compressPhoto, formatComplaintDate, reasonLabel } from '../../lib/complaints.mjs';

const API = import.meta.env.VITE_API_URL;
const CLERK_JWT_TEMPLATE = 'aquaqr-api';
const ACTIVE_WATER_MACHINE_KEY = 'agua24.activeWaterMachine';
const TONES = { amber: 'bg-amber-100 text-amber-800', blue: 'bg-sky-100 text-sky-800', green: 'bg-emerald-100 text-emerald-800' };

function activeMachineId() {
  try { return JSON.parse(window.sessionStorage.getItem(ACTIVE_WATER_MACHINE_KEY) || 'null')?.machineId || ''; } catch { return ''; }
}

function StatusBadge({ status }) {
  const info = COMPLAINT_STATUS[status] || { label: status, tone: 'amber' };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TONES[info.tone]}`}>{info.label}</span>;
}

function ComplaintCard({ complaint, onReply }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const send = async () => {
    if (!text.trim()) return;
    setBusy(true); setError('');
    try { await onReply(complaint.id, text.trim()); setText(''); } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  const team = complaint.messages.filter((message) => message.authorRole !== 'CUSTOMER').length;
  return <li className="rounded-2xl border border-sky-100 bg-white p-3 shadow-sm">
    <button type="button" className="flex w-full items-start justify-between gap-2 text-left" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[#1E3F7A]">{reasonLabel(complaint.reason)}</p>
        <p className="text-xs text-slate-600">Máquina {complaint.machineId} · {formatComplaintDate(complaint.createdAt)}{team ? ` · ${team} respuesta${team > 1 ? 's' : ''}` : ''}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1"><StatusBadge status={complaint.status} /><Icon name={open ? 'ChevronUp' : 'ChevronDown'} size={16} /></div>
    </button>
    {open && <div className="mt-3 space-y-2 border-t border-sky-50 pt-3">
      {complaint.description && <p className="rounded-xl bg-sky-50 p-2 text-sm text-slate-700">{complaint.description}</p>}
      {complaint.resolution && <p className="rounded-xl bg-emerald-50 p-2 text-sm text-emerald-900"><b>Solución:</b> {complaint.resolution}</p>}
      {complaint.messages.map((message) => <div key={message.id} className={`max-w-[85%] rounded-xl p-2 text-sm ${message.authorRole === 'CUSTOMER' ? 'ml-auto bg-sky-600 text-white' : 'bg-slate-100 text-slate-800'}`}>
        <p className="text-[11px] opacity-75">{message.authorRole === 'CUSTOMER' ? 'Tú' : 'Agua/24'} · {formatComplaintDate(message.createdAt)}</p>
        <p className="whitespace-pre-wrap">{message.body}</p>
      </div>)}
      {!complaint.messages.length && <p className="text-xs text-slate-500">Aún no hay respuesta. Te avisaremos aquí.</p>}
      <div className="flex gap-2">
        <input className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm" value={text} maxLength={1000} onChange={(event) => setText(event.target.value)} placeholder="Escribe un mensaje" />
        <button type="button" onClick={send} disabled={busy || !text.trim()} className="rounded-xl bg-[#1E3F7A] px-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? '…' : 'Enviar'}</button>
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>}
  </li>;
}

export default function Complaints() {
  const navigate = useNavigate(), location = useLocation();
  const { getToken } = useAuth();
  const [machines, setMachines] = useState([]), [items, setItems] = useState([]), [loading, setLoading] = useState(true);
  const [machineId, setMachineId] = useState(''), [reason, setReason] = useState(''), [description, setDescription] = useState('');
  const [photo, setPhoto] = useState(''), [phone, setPhone] = useState(''), [consent, setConsent] = useState(true);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false);

  const call = useCallback(async (path, options = {}) => {
    const token = await getToken({ template: CLERK_JWT_TEMPLATE });
    const res = await fetch(`${API}${path}`, { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(options.headers || {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'No se pudo completar');
    return data;
  }, [getToken]);

  const loadMine = useCallback(async () => {
    try { const data = await call('/api/complaints/mine'); setItems(data.items || []); } catch (failure) { setError(failure.message); } finally { setLoading(false); }
  }, [call]);

  useEffect(() => {
    loadMine();
    // Máquinas que el cliente ha usado (historial) + la del QR actual.
    const fromUrl = new URLSearchParams(location.search).get('machineId') || '';
    const active = fromUrl || activeMachineId();
    call('/api/history?limit=50').then((data) => {
      const ids = [...new Set([active, ...(data.items || []).map((item) => item.machineId)].filter(Boolean))];
      setMachines(ids); setMachineId((current) => current || ids[0] || '');
    }).catch(() => { if (active) { setMachines([active]); setMachineId(active); } });
  }, [call, loadMine, location.search]);

  const pickPhoto = async (event) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    try { setPhoto(await compressPhoto(file)); } catch (failure) { setError(failure.message); }
  };

  const submit = async (event) => {
    event.preventDefault(); setError('');
    if (!machineId.trim()) { setError('Indica la máquina (viene en la etiqueta o en tu historial)'); return; }
    if (!reason) { setError('Elige qué pasó'); return; }
    if (reason === 'OTHER' && !description.trim()) { setError('Cuéntanos qué pasó'); return; }
    if (phone && !cleanPhone(phone)) { setError('El teléfono debe tener 10 dígitos'); return; }
    setBusy(true);
    try {
      await call('/api/complaints', { method: 'POST', body: JSON.stringify({ machineId: machineId.trim(), reason, description: description.trim() || undefined,
        photo: photo || undefined, contactPhone: phone ? cleanPhone(phone) : undefined, whatsappConsent: Boolean(phone) && consent }) });
      setSent(true); setReason(''); setDescription(''); setPhoto(''); await loadMine();
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };

  const reply = async (id, body) => {
    await call(`/api/complaints/${encodeURIComponent(id)}/messages`, { method: 'POST', body: JSON.stringify({ body }) });
    await loadMine();
  };

  return <div className="min-h-screen bg-background pb-28">
    <header className="sticky top-0 z-30 border-b border-border bg-card">
      <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4">
        <button type="button" onClick={() => navigate(-1)} className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted" aria-label="Regresar"><Icon name="ArrowLeft" size={20} /></button>
        <div><p className="text-sm font-semibold text-text-primary">Quejas</p><p className="text-xs text-text-secondary">Cuéntanos qué pasó y lo resolvemos</p></div>
      </div>
    </header>

    <main className="mx-auto max-w-3xl space-y-4 px-4 py-4">
      {sent ? <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
        <p className="font-semibold">Recibimos tu queja.</p>
        <p className="mt-1 text-sm">Te responderemos aquí en “Mis quejas”{consent && phone ? ' o por WhatsApp' : ''}. Si se te cobró sin recibir agua, te devolvemos el saldo.</p>
        <button type="button" onClick={() => setSent(false)} className="mt-3 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-emerald-800">Levantar otra queja</button>
      </section> : <form onSubmit={submit} className="space-y-4 rounded-2xl border border-sky-100 bg-white p-4 shadow-sm">
        <div>
          <p className="mb-2 text-sm font-semibold text-[#1E3F7A]">¿Qué pasó?</p>
          <div className="grid gap-2 sm:grid-cols-2">{COMPLAINT_REASONS.map((item) => <button key={item.key} type="button" onClick={() => setReason(item.key)} aria-pressed={reason === item.key}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm ${reason === item.key ? 'border-[#1E3F7A] bg-sky-50 font-semibold text-[#1E3F7A]' : 'border-slate-200 text-slate-700'}`}>
            <Icon name={item.icon} size={16} />{item.label}</button>)}</div>
        </div>

        <label className="block text-sm"><span className="mb-1 block font-semibold text-[#1E3F7A]">Máquina</span>
          {machines.length > 0
            ? <select className="w-full rounded-xl border border-slate-200 px-3 py-2" value={machineId} onChange={(event) => setMachineId(event.target.value)}>{machines.map((id) => <option key={id} value={id}>{id}</option>)}</select>
            : <input className="w-full rounded-xl border border-slate-200 px-3 py-2" value={machineId} onChange={(event) => setMachineId(event.target.value)} placeholder="Código de la etiqueta, ej. AQ-003" />}
        </label>

        <label className="block text-sm"><span className="mb-1 block font-semibold text-[#1E3F7A]">Cuéntanos {reason === 'OTHER' ? '(obligatorio)' : '(opcional)'}</span>
          <textarea className="w-full rounded-xl border border-slate-200 px-3 py-2" rows={3} maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Ej. Pagué 20 litros y solo salió la mitad" /></label>

        <div className="text-sm"><span className="mb-1 block font-semibold text-[#1E3F7A]">Foto (opcional)</span>
          {photo ? <div className="flex items-center gap-3"><img src={photo} alt="Foto de la queja" className="h-20 w-20 rounded-xl object-cover" />
            <button type="button" onClick={() => setPhoto('')} className="text-sm font-semibold text-red-600">Quitar</button></div>
            : <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-muted px-3 py-2 font-semibold"><Icon name="Camera" size={16} />Tomar o elegir foto
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={pickPhoto} /></label>}
        </div>

        <label className="block text-sm"><span className="mb-1 block font-semibold text-[#1E3F7A]">Tu WhatsApp (opcional)</span>
          <input className="w-full rounded-xl border border-slate-200 px-3 py-2" inputMode="tel" maxLength={14} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="10 dígitos" /></label>
        {phone && <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={consent} onChange={(event) => setConsent(event.target.checked)} />Acepto que Agua/24 me escriba por WhatsApp sobre esta queja.</label>}

        {error && <p role="alert" className="rounded-xl bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#1E3F7A] py-3 font-semibold text-white disabled:opacity-60">{busy ? 'Enviando…' : 'Enviar queja'}</button>
      </form>}

      <section>
        <h2 className="mb-2 text-sm font-bold text-[#1E3F7A]">Mis quejas</h2>
        {loading ? <p className="text-sm text-slate-500">Cargando…</p>
          : !items.length ? <p className="text-sm text-slate-500">No has levantado quejas.</p>
          : <ul className="space-y-2">{items.map((complaint) => <ComplaintCard key={complaint.id} complaint={complaint} onReply={reply} />)}</ul>}
      </section>
    </main>
    <BottomTabNavigation />
  </div>;
}
