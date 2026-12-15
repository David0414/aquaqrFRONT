import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Icon from '../../../components/AppIcon';
import Button from '../../../components/ui/Button';
import MachineInfoCard from '../components/MachineInfoCard';
import BottleSizeSelector from '../components/BottleSizeSelector';
import PricingCalculator from '../components/PricingCalculator';
import TelemetryStatusCard from '../components/TelemetryStatusCard';
import MachineBusyAlert from '../components/MachineBusyAlert';
import WaterQualityBadge from '../components/WaterQualityBadge';
import { showErrorToast, showInfoToast, showSuccessToast } from '../../../components/ui/NotificationToast';
import { useDispenseFlow } from '../FlowProvider';
import { useWaterFlowNavigation } from '../WaterFlowLayout';
import { clearActiveCourtesy, getActiveCourtesy } from '../../../lib/courtesy';

const TELEMETRY_FRESH_MS = 20000;

export default function SelectAmount() {
  const nav = useNavigate();
  const location = useLocation();
  const { requestNavigation, shouldGuardExit } = useWaterFlowNavigation();
  const {
    machine,
    connectionStatus,
    allowedLiters,
    selectedLiters,
    setSelectedLiters,
    pricePerLiter,
    pricePerLiterCents,
    pricesByLiters,
    fetchConfig,
    fetchWallet,
    balanceCents,
    hasPendingQrStart,
    telemetry,
    guidedTelemetry,
    setTelemetryEnabled,
    sendStageCommand,
    pollInputs,
  } = useDispenseFlow();
  const [continuing, setContinuing] = useState(false);
  const [machineBusyError, setMachineBusyError] = useState(null);
  const rinseChoiceOpen = new URLSearchParams(location.search).get('rinse') === '1';
  const [rinseChoiceSending, setRinseChoiceSending] = useState('');
  // Despacho de cortesía: litros fijos, sin cobro.
  const [courtesy, setCourtesy] = useState(() => getActiveCourtesy(machine.id));
  useEffect(() => {
    if (courtesy && selectedLiters !== courtesy.liters) setSelectedLiters(courtesy.liters);
  }, [courtesy, selectedLiters, setSelectedLiters]);
  const dropCourtesy = () => { clearActiveCourtesy(); setCourtesy(null); };

  useEffect(() => {
    fetchConfig();
    fetchWallet();
    setTelemetryEnabled(true);
    return () => setTelemetryEnabled(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const displayTelemetry = guidedTelemetry || telemetry;
  const currentStageCode = displayTelemetry.currentStageCode || '00';
  const telemetryFresh = Boolean(
    displayTelemetry.machineOnline
    && displayTelemetry.lastSeenAt
    && Date.now() - displayTelemetry.lastSeenAt < TELEMETRY_FRESH_MS
  );
  const checkingConnection = !displayTelemetry.lastSeenAt && displayTelemetry.status === 'idle';
  const canStartFlow = currentStageCode === '00';
  const canChooseBottle = currentStageCode === '01' || currentStageCode === '02';
  const canGoToRinse = currentStageCode === '03' || currentStageCode === '04';
  const canUsePrimaryAction = telemetryFresh && (canStartFlow || canChooseBottle || canGoToRinse);
  const nextRouteState = {
    machineId: machine.id,
    machineLocation: machine.location,
    hardwareId: machine.hardwareId,
    selectedLiters,
    fromQR: true,
  };

  const continueAfterBottleSelection = () => {
    nav('/water/choose?rinse=1', { state: { ...location.state, rinseChoiceReturn: true } });
  };

  const closeRinseChoice = () => {
    if (rinseChoiceSending) return;
    if (location.state?.rinseChoiceReturn) nav(-1);
    else nav('/water/choose', { replace: true, state: nextRouteState });
  };

  useEffect(() => {
    if (!rinseChoiceOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closeRinseChoice();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rinseChoiceOpen, rinseChoiceSending, location.state]);

  const handlePrimaryAction = async () => {
    const litersActionMap = {
      5: 'litros_5',
      10: 'litros_10',
      20: 'litros_20',
    };

    try {
      setContinuing(true);
      setMachineBusyError(null);

      if (!telemetryFresh) {
        showErrorToast('Maquina sin conexion.');
        return;
      }

      if (canStartFlow) {
        if (hasPendingQrStart) {
          const nextTelemetry = await pollInputs({ force: true }).catch(() => null);
          const nextStageCode = nextTelemetry?.currentStageCode || currentStageCode;
          if (nextStageCode === '01' || nextStageCode === '02') {
            showSuccessToast('Inicio confirmado.');
            return;
          }
          if (nextStageCode === '03' || nextStageCode === '04') {
            nav('/water/position-down', { state: nextRouteState });
            return;
          }
          if (nextStageCode === '05' || nextStageCode === '06') {
            nav('/water/position-up', { state: nextRouteState });
            return;
          }
          showInfoToast('Inicio pendiente.');
          return;
        }
        await sendStageCommand('qr_inicio');
        await pollInputs({ force: true }).catch(() => {});
        showSuccessToast('Inicio enviado.');
        return;
      }

      if (!canChooseBottle && !canGoToRinse) {
        showErrorToast('La máquina aún no está lista. Espera un momento e intenta de nuevo.');
        return;
      }

      const action = litersActionMap[selectedLiters];
      if (action && currentStageCode !== '04') {
        await sendStageCommand(action);
      }
      await pollInputs({ force: true }).catch(() => {});
      continueAfterBottleSelection();
    } catch (err) {
      if (err?.code === 'MACHINE_BUSY') {
        setMachineBusyError(err);
        return;
      }
      showErrorToast(err?.message || 'No se pudo avanzar al siguiente paso');
    } finally {
      setContinuing(false);
    }
  };

  const primaryActionLabel = canStartFlow
    ? 'Iniciar dispensado'
    : canGoToRinse
      ? 'Ir a enjuague'
      : 'Continuar';
  const hasStartedFlow = Boolean(shouldGuardExit);

  const handleCancel = () => {
    const targetPath = '/home-dashboard';
    if (requestNavigation(targetPath)) nav(targetPath);
  };

  const handleRinseChoice = async (wantsRinse) => {
    const action = wantsRinse ? 'enjuague_si' : 'enjuague_no';
    const nextPath = wantsRinse ? '/water/position-down' : '/water/position-up';

    try {
      setRinseChoiceSending(wantsRinse ? 'yes' : 'no');
      await sendStageCommand(action);
      await pollInputs({ force: true }).catch(() => {});
      nav(nextPath, { replace: true, state: nextRouteState });
    } catch (err) {
      if (err?.code === 'MACHINE_BUSY') {
        setMachineBusyError(err);
        return;
      }
      showErrorToast(err?.message || 'No se pudo enviar la decision de enjuague');
    } finally {
      setRinseChoiceSending('');
    }
  };

  return (
    <div className="space-y-3">
      {!telemetryFresh ? (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-[2rem] border border-amber-200 bg-white p-6 shadow-[0_30px_80px_rgba(15,23,42,0.28)]">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Icon name={checkingConnection ? 'Loader2' : 'AlertTriangle'} size={28} className={checkingConnection ? 'animate-spin' : ''} />
            </div>
            <div className="mt-5 text-center">
              <h2 className="text-2xl font-black text-slate-900">{checkingConnection ? 'Conectando con la máquina…' : 'Máquina sin conexión'}</h2>
            </div>
            <div className="mt-6">
              <Button
                variant="default"
                size="lg"
                fullWidth
                onClick={() => nav('/home-dashboard')}
              >
                Volver a home
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <MachineInfoCard
        machineId={machine.id}
        location={machine.location}
        connectionStatus={connectionStatus}
        pricePerGarrafon={(Number(pricesByLiters?.[20] ?? pricesByLiters?.['20']) > 0 ? Number(pricesByLiters?.[20] ?? pricesByLiters?.['20']) : pricePerLiterCents * 20) / 100}
        garrafonLiters={20}
      />

      <WaterQualityBadge machineId={machine.id} />

      {courtesy ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
          <div className="flex items-start gap-3">
            <Icon name="Gift" size={22} className="mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="font-black">Despacho de cortesía · {courtesy.liters} L sin cobro</p>
              <p className="mt-1 text-sm">{courtesy.customerName ? `Para ${courtesy.customerName}. ` : ''}Motivo: {courtesy.reason}</p>
              <p className="mt-1 text-xs">No se cobra a tu saldo. Queda registrado en Cortesías.</p>
            </div>
            <button type="button" className="text-xs font-semibold underline" onClick={dropCourtesy}>Quitar</button>
          </div>
        </div>
      ) : null}

      <BottleSizeSelector
        allowedLiters={courtesy ? [courtesy.liters] : allowedLiters}
        selectedLiters={selectedLiters}
        onChange={setSelectedLiters}
        garrafonLiters={20}
        pricePerLiter={pricePerLiter}
        pricesByLiters={pricesByLiters}
      />

      {!courtesy && <PricingCalculator
        selectedLiters={selectedLiters}
        pricePerLiter={pricePerLiter}
        currentBalance={(balanceCents ?? 0) / 100}
      />}

      <TelemetryStatusCard telemetry={displayTelemetry} title="Estado" compact />

      <MachineBusyAlert
        error={machineBusyError}
        onBackHome={() => nav('/home-dashboard', { replace: true })}
      />

      <div className="sticky bottom-14 z-20 -mx-4 flex gap-3 border-t border-border bg-background px-4 py-3 md:bottom-16">
        <Button
          variant={hasStartedFlow ? 'destructive' : 'secondary'}
          className="flex-1"
          onClick={handleCancel}
        >
          <Icon name={hasStartedFlow ? 'RotateCcw' : 'X'} size={18} />
          {hasStartedFlow ? 'Cancelar llenado' : 'Cancelar'}
        </Button>
        <Button
          className="flex-1"
          onClick={handlePrimaryAction}
          loading={continuing}
          disabled={!canUsePrimaryAction || continuing}
        >
          {primaryActionLabel} <Icon name="ArrowRight" size={18} />
        </Button>
      </div>

      {rinseChoiceOpen ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="rinse-choice-title" className="w-full max-w-md rounded-2xl border border-sky-200 bg-white p-5 shadow-[0_28px_70px_rgba(15,23,42,0.22)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-100 text-primary">
              <Icon name="Waves" size={26} />
            </div>
            <div className="mt-4 text-center">
              <h2 id="rinse-choice-title" className="text-xl font-black text-text-primary">¿Quieres enjuagar?</h2>
              <p className="mt-2 text-sm text-text-secondary">
                Puedes enjuagar antes de llenar o continuar directo al dispensado.
              </p>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Button
                variant="outline"
                onClick={() => handleRinseChoice(false)}
                loading={rinseChoiceSending === 'no'}
                disabled={Boolean(rinseChoiceSending)}
              >
                No
              </Button>
              <Button
                onClick={() => handleRinseChoice(true)}
                loading={rinseChoiceSending === 'yes'}
                disabled={Boolean(rinseChoiceSending)}
              >
                Si
              </Button>
            </div>
            <Button
              variant="ghost"
              fullWidth
              onClick={closeRinseChoice}
              disabled={Boolean(rinseChoiceSending)}
              className="mt-3"
              iconName="ArrowLeft"
            >
              Volver a Dispensar
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
