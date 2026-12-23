// src/pages/qr-resolver/index.jsx
import React from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '@clerk/react';
import Button from '../../components/ui/Button';
import Icon from '../../components/AppIcon';
import MachineBusyAlert from '../water-dispensing-control/components/MachineBusyAlert';

const API = import.meta.env.VITE_API_URL;
const CLERK_JWT_TEMPLATE = 'aquaqr-api';
const PENDING_DISPENSE_STORAGE_KEY = 'agua24.pendingDispense';
const ACTIVE_WATER_MACHINE_KEY = 'agua24.activeWaterMachine';

function rememberActiveMachine(machine) {
  window.sessionStorage.setItem(ACTIVE_WATER_MACHINE_KEY, JSON.stringify({
    machineId: machine.machineId,
    machineLocation: machine.machineLocation,
    hardwareId: machine.hardwareId,
    at: Date.now(),
  }));
}

const QRResolver = () => {
  const nav = useNavigate();
  const loc = useLocation();
  const { getToken, isLoaded, isSignedIn } = useAuth();

  const [state, setState] = React.useState({ phase: 'checking', msg: '' });
  const [machineBusyError, setMachineBusyError] = React.useState(null);

  const sp = React.useMemo(() => new URLSearchParams(loc.search), [loc.search]);
  const m = sp.get('m');
  const ts = sp.get('ts');
  const sig = sp.get('sig');
  const error = sp.get('error');

  React.useEffect(() => {
    if (error) {
      setState({ phase: 'error', msg: 'QR invalido o expirado' });
      return;
    }
    if (!m || !sig) {
      setState({ phase: 'error', msg: 'Faltan parametros del QR' });
      return;
    }

    const qs = new URLSearchParams({ m, sig, ...(ts ? { ts } : {}) }).toString();
    fetch(`/api/qr/resolve?${qs}`)
      .then((r) => r.json())
      .then((data) => {
        if (!data?.ok) {
          setState({ phase: 'error', msg: data?.error || 'No se pudo validar el QR' });
          return;
        }
        setState({
          phase: 'validated',
          machineId: data.machineId,
          machineLocation: data.machineLocation || 'Desconocida',
          hardwareId: data.hardwareId || undefined,
        });
      })
      .catch(() => setState({ phase: 'error', msg: 'Error de red al validar QR' }));
  }, [m, sig, ts, error]);

  React.useEffect(() => {
    if (state.phase !== 'validated' || !isLoaded) return undefined;

    if (!isSignedIn) {
      window.sessionStorage.setItem(
        PENDING_DISPENSE_STORAGE_KEY,
        JSON.stringify({
          machineId: state.machineId,
          machineLocation: state.machineLocation,
          hardwareId: state.hardwareId,
          at: Date.now(),
        })
      );
      window.location.href = `/sign-in?redirect_url=${encodeURIComponent(window.location.href)}`;
      return undefined;
    }

    let cancelled = false;

    const reserveAndContinue = async () => {
      try {
        const token = await getToken({ template: CLERK_JWT_TEMPLATE });
        const res = await fetch(`${API}/api/dispense/demo/control`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'qr_inicio',
            machineId: state.machineId,
            machineLocation: state.machineLocation,
            hardwareId: state.hardwareId,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (res.status === 423 && data?.error === 'MACHINE_BUSY') {
          const err = new Error(data?.message || 'Esta maquina esta en uso por otro usuario');
          err.code = 'MACHINE_BUSY';
          err.expiresAt = data?.expiresAt;
          err.isOwnLock = data?.isOwnLock;
          setMachineBusyError(err);
          return;
        }

        if (!res.ok) {
          setState({ phase: 'error', msg: data?.detail || data?.error || 'No se pudo iniciar el flujo' });
          return;
        }

        rememberActiveMachine(state);
        nav('/water/choose', {
          state: {
            machineId: state.machineId,
            machineLocation: state.machineLocation,
            hardwareId: state.hardwareId,
            fromQR: true,
            qrInicioSent: true,
            qrInicioSentAt: Date.now(),
          },
          replace: true,
        });
      } catch {
        if (!cancelled) setState({ phase: 'error', msg: 'Error de red al iniciar el flujo' });
      }
    };

    reserveAndContinue();

    return () => {
      cancelled = true;
    };
  }, [getToken, isLoaded, isSignedIn, nav, state]);

  if (state.phase === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex items-center gap-3 text-text-secondary">
          <Icon name="Loader2" className="animate-spin" />
          <span>Validando QR...</span>
        </div>
      </div>
    );
  }

  if (state.phase === 'error') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-5 px-6">
        {(() => {
          const info = friendlyError(state.msg);
          return (
            <div className="w-full max-w-sm rounded-2xl border border-amber-300 bg-amber-50 p-6 text-center shadow-sm">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100">
                <Icon name="AlertTriangle" size={30} className="text-amber-600" />
              </div>
              <h1 className="text-xl font-bold text-slate-900">{info.title}</h1>
              <p className="mt-2 text-sm text-slate-700">{info.detail}</p>
              <p className="mt-3 text-sm text-slate-700">¿Dudas? WhatsApp <a className="font-semibold text-[#1E3F7A] underline" href="https://wa.me/524423397585">442 339 7585</a></p>
            </div>
          );
        })()}
        <div className="flex gap-2">
          <Button onClick={() => window.location.reload()}>Intentar de nuevo</Button>
          <Button variant="ghost" asChild><Link to="/home-dashboard">Ir al inicio</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="flex items-center gap-3 text-text-secondary">
        <Icon name="Loader2" className="animate-spin" />
        <span>Enrutando al dispensador...</span>
      </div>
      <MachineBusyAlert
        error={machineBusyError}
        onBackHome={() => nav('/home-dashboard', { replace: true })}
      />
    </div>
  );
};


// Convierte los mensajes técnicos del servidor en un aviso claro para el cliente.
const OFFLINE_PATTERN = /DEVICE_|RECONNECTING|not-connected|no conectado|ESP32|GSM|KNOWN_DEVICES|OFFLINE|TIMEOUT|ECONNREFUSED/i;
function friendlyError(raw) {
  const text = String(raw || '');
  if (text) console.warn('[qr-resolver]', text);
  if (OFFLINE_PATTERN.test(text)) {
    return {
      title: 'La máquina no está en funcionamiento',
      detail: 'En este momento no podemos conectarnos con la máquina. No se te cobró nada. Intenta de nuevo en unos minutos.',
    };
  }
  if (/QR invalido|expirado|Faltan parametros|validar el QR/i.test(text)) {
    return { title: 'Este código QR no es válido', detail: 'Vuelve a escanear el código que está en la máquina.' };
  }
  if (/red/i.test(text)) {
    return { title: 'Sin conexión a internet', detail: 'Revisa tu señal o tu WiFi e intenta de nuevo.' };
  }
  return { title: 'No pudimos iniciar el servicio', detail: 'Intenta de nuevo en unos minutos. No se te cobró nada.' };
}

export default QRResolver;
