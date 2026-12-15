import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../../components/AppIcon';
import { apiBlob, apiFetch } from '../../lib/api';
import SanitizationForm from '../../components/maintenance/SanitizationForm';
import LogbookDownload from '../../components/maintenance/LogbookDownload';
import { lateText } from '../../lib/maintenanceMedia';
import '../../components/maintenance/maintenance.css';

// Pantalla del encargado: sus máquinas por sanitizar y el registro semanal.
export default function MaintenanceTask() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState(null), [error, setError] = useState(''), [selected, setSelected] = useState(null);
  const load = () => apiFetch('/api/maintenance/my-tasks').then((data) => {
    setTasks(data.tasks || []);
    if ((data.tasks || []).length === 1) setSelected(data.tasks[0].machineId);
  }).catch((failure) => setError(failure.message));
  useEffect(() => { load(); }, []);

  const submit = (machineId) => (payload) => apiFetch(`/api/maintenance/machines/${encodeURIComponent(machineId)}/sanitization`, {
    method: 'POST', body: JSON.stringify(payload),
  });

  return <div className="mt-task-page">
    <button type="button" className="flex items-center gap-2 text-sm font-semibold" onClick={() => navigate('/home-dashboard')}><Icon name="ArrowLeft" size={18} />Volver</button>
    <h1 className="text-2xl font-bold">Sanitización semanal</h1>
    {error && <p className="mt-error" role="alert">{error}</p>}
    {!tasks && !error && <p className="mt-hint">Cargando…</p>}
    {tasks && !tasks.length && <p className="mt-hint">No tienes máquinas asignadas. <Link to="/home-dashboard" className="underline">Ir al inicio</Link></p>}
    {tasks && tasks.map((task) => <section key={task.machineId} className="mt-task-card">
      <button type="button" className="flex items-center justify-between text-left" onClick={() => setSelected(selected === task.machineId ? null : task.machineId)}>
        <div><strong className="block text-lg">{task.name || task.machineId}</strong><span className="mt-hint">{task.location || ''}{task.location ? ' · ' : ''}{task.sanitization?.lastAt ? lateText(task.sanitization.daysLate) : 'Sin registros'}</span></div>
        <Icon name="ChevronRight" size={20} />
      </button>
      {selected === task.machineId && <SanitizationForm compact onSubmit={async (payload) => { await submit(task.machineId)(payload); load(); }} />}
      <LogbookDownload compact machine={{ id: task.machineId, name: task.name }} fetchBlob={apiBlob} />
    </section>)}
  </div>;
}

// Aviso en el inicio cuando toca o se atrasó la sanitización.
export function SanitizationTaskBanner() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/maintenance/my-tasks').then((data) => { if (!cancelled) setTasks(data.tasks || []); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const pending = tasks.filter((task) => ['DUE', 'LATE', 'CRITICAL'].includes(task.sanitization?.level) || !task.sanitization?.lastAt);
  if (!pending.length) return null;
  const critical = pending.some((task) => ['LATE', 'CRITICAL'].includes(task.sanitization?.level));
  return <button type="button" className={`mt-task-banner w-full ${critical ? 'is-critical' : ''}`} onClick={() => navigate('/maintenance-task')}>
    <Icon name="SprayCan" size={18} />
    <span className="flex-1 text-left">{critical ? 'Sanitización atrasada' : 'Toca sanitizar'}: {pending.map((task) => task.name || task.machineId).join(', ')}</span>
    <Icon name="ChevronRight" size={18} />
  </button>;
}
