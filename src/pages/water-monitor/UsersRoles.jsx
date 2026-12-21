import React, { useCallback, useEffect, useState } from 'react';
import Icon from '../../components/AppIcon';
import ManagementDialog from './ManagementDialog';
import './settlements.css';

// Usuarios y permisos (solo administrador): buscar por correo y cambiar el rol entre Cliente, Socio y Administrador.
const ROLE_LABELS = { CUSTOMER: 'Cliente', PARTNER: 'Socio', ADMIN: 'Administrador' };
const ROLE_BADGE = { CUSTOMER: '', PARTNER: 'm-green', ADMIN: 'm-gold' };
const ROLES = ['CUSTOMER', 'PARTNER', 'ADMIN'];
const when = (value) => (value ? new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—');
const who = (user) => user.name || user.email || user.id;

function RoleRow({ user, onAsk }) {
  const [role, setRole] = useState(user.role || 'CUSTOMER');
  useEffect(() => { setRole(user.role || 'CUSTOMER'); }, [user.role]);
  return <li className="ur-row">
    <div className="ur-who"><strong>{who(user)}</strong><span>{user.email}</span>
      {user.machines?.length > 0 && <small>Máquinas: {user.machines.join(', ')}</small>}
      {user.fromClerk && <small>Registrado, aún sin actividad en la app</small>}</div>
    <span className={`m-badge ${ROLE_BADGE[user.role] || ''}`}>{ROLE_LABELS[user.role] || 'Cliente'}{user.role === 'PARTNER' ? ` · ${user.partnerType === 'OWNER' ? 'Dueño' : 'Anfitrión'}` : ''}</span>
    <div className="ur-change">
      <select className="m-input" value={role} onChange={(event) => setRole(event.target.value)} aria-label={`Nuevo rol para ${who(user)}`}>
        {ROLES.map((value) => <option key={value} value={value}>{ROLE_LABELS[value]}</option>)}</select>
      <button type="button" className="m-button m-primary" disabled={role === (user.role || 'CUSTOMER')} onClick={() => onAsk(user, role)}>
        <Icon name="UserCog" size={16} />Cambiar</button>
    </div>
  </li>;
}

export default function UsersRoles({ request, onChanged }) {
  const [query, setQuery] = useState(''), [results, setResults] = useState(null), [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState(null), [pending, setPending] = useState(null), [busy, setBusy] = useState(false), [dialogError, setDialogError] = useState('');
  const [log, setLog] = useState(null), [logError, setLogError] = useState('');
  const loadLog = useCallback(async () => {
    try { setLog((await request('/api/management/users/role-log')).items || []); setLogError(''); } catch (error) { setLogError(error.message); }
  }, [request]);
  useEffect(() => { loadLog(); }, [loadLog]);
  const search = async (event) => {
    event?.preventDefault(); const q = query.trim();
    if (q.length < 3) { setNotice({ error: true, text: 'Escribe al menos 3 letras del correo.' }); return; }
    setSearching(true); setNotice(null);
    try { setResults((await request(`/api/management/users?q=${encodeURIComponent(q)}`)).items || []); }
    catch (error) { setNotice({ error: true, text: error.message }); }
    finally { setSearching(false); }
  };
  const confirm = async () => {
    if (!pending || busy) return;
    setBusy(true); setDialogError('');
    try {
      const data = await request(`/api/management/users/${encodeURIComponent(pending.user.id)}/role`, { method: 'PUT', body: JSON.stringify({ role: pending.role }) });
      setResults((items) => (items || []).map((item) => (item.id === pending.user.id ? { ...item, ...data.user, fromClerk: false } : item)));
      setNotice({ text: `${who(pending.user)} ahora es ${ROLE_LABELS[pending.role]}.` });
      setPending(null); loadLog(); onChanged?.();
    } catch (error) { setDialogError(error.message); }
    finally { setBusy(false); }
  };
  return <div className="st-page">
    <section className="st-heading"><div><p className="m-kicker">ADMINISTRACIÓN DE ACCESOS</p><h1>Usuarios y permisos</h1>
      <p>Busca a una persona por su correo y cámbiale el rol: Cliente, Socio o Administrador. Cada cambio queda registrado.</p></div></section>
    <section className="m-surface">
      <form className="ur-search" onSubmit={search}><label className="m-search"><Icon name="Search" size={18} />
        <input aria-label="Buscar por correo" placeholder="Correo o parte del correo" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <button className="m-button m-primary" disabled={searching}><Icon name="Search" size={16} />{searching ? 'Buscando…' : 'Buscar'}</button></form>
      <p className="st-muted">Candados: nadie puede quitarse su propio rol de administrador, siempre debe quedar al menos un administrador y un socio con máquinas no puede pasar a cliente hasta quitárselas.</p>
      {notice && <p className={`m-notice ${notice.error ? 'm-error' : 'm-success'}`} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      {results && !results.length && <p className="st-muted">No encontramos cuentas con ese correo. Si es un correo completo, la persona debe registrarse primero en la app.</p>}
      {results && results.length > 0 && <ul className="ur-list">{results.map((user) => <RoleRow key={user.id} user={user} onAsk={(u, role) => { setDialogError(''); setPending({ user: u, role }); }} />)}</ul>}
    </section>
    <section className="m-surface"><div className="m-section-title"><span className="m-feature-icon"><Icon name="History" size={20} /></span><div><h2>Historial de cambios</h2><p>Los últimos 50 cambios de rol.</p></div></div>
      {logError && <p role="alert" className="m-notice m-error">{logError} <button onClick={loadLog}>Reintentar</button></p>}
      {!log && !logError && <p className="st-muted">Cargando…</p>}
      {log && !log.length && <p className="st-muted">Aún no hay cambios de rol.</p>}
      {log && log.length > 0 && <div className="ct-table-wrap"><table className="st-sheet-table ct-table"><thead><tr><th>Fecha</th><th>Cuenta</th><th>Antes</th><th>Ahora</th><th>Lo cambió</th></tr></thead>
        <tbody>{log.map((row) => <tr key={row.id}><td>{when(row.createdAt)}</td><td>{row.email || row.userId}</td><td>{ROLE_LABELS[row.fromRole] || row.fromRole}</td><td><b>{ROLE_LABELS[row.toRole] || row.toRole}</b></td><td>{row.changedByName || '—'}</td></tr>)}</tbody></table></div>}
    </section>
    {pending && <ManagementDialog title={`¿Cambiar a ${who(pending.user)} de ${ROLE_LABELS[pending.user.role] || 'Cliente'} a ${ROLE_LABELS[pending.role]}?`}
      description={pending.role === 'ADMIN' ? 'Podrá ver y cambiar todas las máquinas, socios, cortes y permisos.' : pending.role === 'PARTNER' ? 'Tendrá acceso al panel de socio. Después asígnale sus máquinas.' : 'Perderá el acceso al panel. Su saldo y su historial como cliente se conservan.'}
      busy={busy} onClose={() => !busy && setPending(null)}>
      <div className="st-pay">
        {dialogError && <p role="alert" className="m-notice m-error">{dialogError}</p>}
        <div className="m-dialog-actions"><button type="button" className="m-button" onClick={() => setPending(null)} disabled={busy}>Cancelar</button>
          <button type="button" className="m-button m-primary" onClick={confirm} disabled={busy}><Icon name="CheckCircle2" size={16} />{busy ? 'Un momento…' : 'Sí, cambiar'}</button></div>
      </div>
    </ManagementDialog>}
  </div>;
}
