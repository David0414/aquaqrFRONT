import React, { useState } from 'react';
import { calibrationFromFillTest } from '../../lib/calibration.mjs';
import Icon from '../../components/AppIcon';
import { getTelemetryStepInfo, pulsesToLiters } from '../water-dispensing-control/telemetry';

const components = [
  { title: 'Bomba de agua', description: 'Impulsa el agua de la máquina.', icon: 'Power', state: 'pumpOn',
    on: 'bomba_on', off: 'bomba_off', onLabel: 'Encender', offLabel: 'Apagar', activeLabel: 'Encendida', inactiveLabel: 'Apagada' },
  { title: 'Válvula de llenado', description: 'Controla la salida de agua al garrafón.', icon: 'Droplets', state: 'fillValveOn',
    on: 'valvula_llenado_on', off: 'valvula_llenado_off', onLabel: 'Abrir', offLabel: 'Cerrar', activeLabel: 'Abierta', inactiveLabel: 'Cerrada' },
  { title: 'Válvula de enjuague', description: 'Controla el agua para enjuagar.', icon: 'Waves', state: 'rinseValveOn',
    on: 'valvula_enjuague_on', off: 'valvula_enjuague_off', onLabel: 'Abrir', offLabel: 'Cerrar', activeLabel: 'Abierta', inactiveLabel: 'Cerrada' },
];
const FILL_OPTIONS = [{ liters: 20, label: 'Garrafón 20 L' }, { liters: 10, label: '10 L' }, { liters: 5, label: '5 L' }];
const ml = (value) => Number(value).toLocaleString('es-MX', { maximumFractionDigits: 0 });

// Calibración por prueba de llenado: el socio solo ve mililitros, nunca pulsos.
function FillCalibration({ machine, calibration, configError, busy, disabled, isAdmin, cCalValue, setCCalValue, saveCalibration }) {
  const [liters, setLiters] = useState(20), [measured, setMeasured] = useState(''), [review, setReview] = useState(null), [error, setError] = useState('');
  const current = calibration?.pulsesPerLiter;
  const requestedMl = liters * 1000;
  const reset = () => { setReview(null); setError(''); };
  const check = (event) => {
    event.preventDefault();
    try { setReview({ next: calibrationFromFillTest(current, requestedMl, measured), measured: Number(measured), requestedMl }); setError(''); }
    catch (failure) { setReview(null); setError(failure.message); }
  };
  const confirm = async () => {
    if (!review) return;
    const ok = await saveCalibration(review.next);
    if (ok) { setMeasured(''); setReview(null); }
  };
  const diff = review ? review.measured - review.requestedMl : 0;
  return <section className="m-surface m-calibration">
    <div className="m-calibration-heading"><div className="m-section-title"><span className="m-feature-icon"><Icon name="SlidersHorizontal" size={20} /></span><div><h2>Ajuste de llenado</h2><p>{machine.name || machine.id}</p></div></div>
      <details className="m-calibration-help"><summary aria-label="Cómo hacer la prueba de llenado" title="Cómo hacer la prueba de llenado">?</summary><div><strong>Prueba de llenado</strong><p>1. Pide en la máquina un garrafón de 20 L (o 10 L / 5 L).</p><p>2. Mide con una jarra graduada cuántos mililitros salieron en realidad.</p><p>3. Escríbelo aquí: la app corrige el ajuste para que salga la cantidad exacta.</p></div></details>
    </div>
    {configError ? <p className="m-notice m-error" role="alert">{configError}</p> : !calibration ? <p role="status" className="m-notice">Cargando el ajuste de esta máquina…</p> : null}
    {calibration && <div className="m-calibration-current" role="status">
      <div><span>Ajuste actual</span><strong>{calibration.pulsesPerLiter.toLocaleString('es-MX')} pulsos/L</strong></div>
      <div><span>Último cambio</span><strong>{calibration.previousPulsesPerLiter && calibration.updatedAt
        ? <>de {Number(calibration.previousPulsesPerLiter).toLocaleString('es-MX')} a {calibration.pulsesPerLiter.toLocaleString('es-MX')} pulsos/L · {new Date(calibration.updatedAt).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}</>
        : 'Sin cambios registrados'}</strong></div>
    </div>}
    <form className="m-fill-test" onSubmit={check}>
      <div className="m-field"><span>¿Cuánto pediste?</span><div className="m-fill-options" role="radiogroup" aria-label="Cantidad pedida">
        {FILL_OPTIONS.map((option) => <button key={option.liters} type="button" role="radio" aria-checked={liters === option.liters} className={`m-chip${liters === option.liters ? ' is-on' : ''}`} disabled={disabled} onClick={() => { setLiters(option.liters); reset(); }}>{option.label}</button>)}
      </div></div>
      <label className="m-field" htmlFor="fill-measured"><span>¿Cuántos mililitros salieron en realidad?</span><div className="m-number-field"><input id="fill-measured" className="m-input" type="number" min="1" step="1" inputMode="numeric" placeholder={ml(requestedMl)} value={measured} disabled={disabled} onChange={(event) => { setMeasured(event.target.value); reset(); }} /><span>ml</span></div></label>
      {error && <p className="m-notice m-error" role="alert">{error}</p>}
      {!review && <button type="submit" className="m-button m-primary m-full" disabled={disabled || !measured}><Icon name="Calculator" size={17} />Calcular ajuste</button>}
    </form>
    {review && <div className="m-fill-review" role="status">
      <p>Pediste <strong>{ml(review.requestedMl)} ml</strong> y salieron <strong>{ml(review.measured)} ml</strong> ({diff > 0 ? '+' : ''}{ml(diff)} ml).</p>
      <p className="m-fill-result"><Icon name="CircleCheck" size={18} /><span>Con el ajuste nuevo saldrán <strong>{ml(review.requestedMl)} ml exactos</strong>.</span></p>
      <p>El ajuste pasa de <strong>{Number(current).toLocaleString('es-MX')}</strong> a <strong>{Number(review.next).toLocaleString('es-MX')} pulsos/L</strong>.</p>
      <div className="m-command-pair"><button type="button" className="m-button m-primary" disabled={Boolean(busy)} onClick={confirm}><Icon name="Save" size={17} />{busy === 'calibration' ? 'Guardando…' : 'Confirmar y guardar'}</button>
        <button type="button" className="m-button" disabled={Boolean(busy)} onClick={reset}>Cancelar</button></div>
    </div>}
    {isAdmin && <details className="m-diagnostics m-fill-tech"><summary>Detalle técnico <Icon name="ChevronDown" size={16} /></summary><div>
      <p>Ajuste actual: <code>{current ?? '—'}</code> pulsos/L{review ? <> → nuevo <code>{review.next}</code> pulsos/L</> : null}. Fórmula: nuevo = actual × ml pedidos / ml medidos.</p>
      <label className="m-field" htmlFor="machine-ccal"><span>Capturar pulsos/L manualmente</span><div className="m-number-field"><input id="machine-ccal" className="m-input" type="number" min="1" max="65535" step="1" inputMode="numeric" value={cCalValue} disabled={disabled} onChange={(event) => setCCalValue(event.target.value)} /><span>pulsos/L</span></div></label>
      <button type="button" className="m-button m-full" disabled={disabled || !cCalValue} onClick={() => saveCalibration()}><Icon name="Save" size={17} />{busy === 'calibration' ? 'Guardando…' : 'Guardar valor manual'}</button>
    </div></details>}
  </section>;
}

export default function MachineControls({ ops, isAdmin = false }) {
  const { machine, calibration, telemetry, online, configError, cCalValue, setCCalValue, busy, command, lastCommand, saveCalibration } = ops;
  const disabled = !calibration || Boolean(busy);
  const step = getTelemetryStepInfo(telemetry?.currentStageCode || '00');
  const frameBytes = String(telemetry?.rawFrame || '').split('-').map((byte) => byte.trim()).filter(Boolean);
  const hasValidFrame = frameBytes.length === 15 && frameBytes.every((byte) => /^[0-9a-f]{2}$/i.test(byte));
  return <div className="m-control-layout">
    {isAdmin && <section className="m-machine-frame" aria-live="polite" aria-label={`Lectura de 15 bytes de la máquina ${machine.id}`}>
      <div className="m-machine-frame-heading">
        <div><span className="m-frame-icon"><Icon name="Radio" size={19} /></span><div><h2>Lectura de máquina</h2><p>Trama recibida · 15 bytes · {machine.id}</p></div></div>
        <span className={`m-frame-status${online ? ' is-online' : ' is-offline'}`}><i />{online ? 'En línea' : 'OFF'}</span>
      </div>
      {hasValidFrame ? <>
        <ol className="m-frame-bytes" aria-label="Bytes de la última trama recibida">
          {frameBytes.map((byte, index) => <li className={index === 0 ? 'is-start' : index === 14 ? 'is-end' : ''} key={`${index}-${byte}`}>
            <span>BYTE {String(index + 1).padStart(2, '0')}</span><code>{byte.toUpperCase()}</code>
          </li>)}
        </ol>
        <p className="m-frame-raw"><span>Trama completa</span><code>{frameBytes.map((byte) => byte.toUpperCase()).join('-')}</code></p>
      </> : <p className="m-frame-empty">Todavía no se recibe una trama válida. La lectura aparecerá aquí cuando la máquina envíe sus 15 bytes.</p>}
    </section>}
    <FillCalibration machine={machine} calibration={calibration} configError={configError} busy={busy} disabled={disabled} isAdmin={isAdmin} cCalValue={cCalValue} setCCalValue={setCCalValue} saveCalibration={saveCalibration} />
    <section className="m-surface m-components">
      <div className="m-section-title"><span className="m-feature-icon"><Icon name="Settings2" size={20} /></span><div><h2>Controles de la máquina</h2><p>Cada botón controla un componente de {machine.id}.</p></div></div>
      {components.map((item) => <div className="m-component-row" key={item.state}>
        <div className="m-component-info"><Icon name={item.icon} size={21} /><div><h3>{item.title}</h3><p>{item.description}</p></div><span className={`m-state ${online ? telemetry?.[item.state] ? 'm-state-on' : 'm-state-off' : ''}`}>{online ? telemetry?.[item.state] ? item.activeLabel : item.inactiveLabel : 'Sin lectura'}</span></div>
        <div className="m-command-pair"><button className="m-button m-command-on" type="button" disabled={disabled} onClick={() => command(item.on, `${item.onLabel} ${item.title.toLowerCase()}`)}>{busy === item.on ? 'Enviando…' : item.onLabel}<Icon name="Play" size={14} /></button>
          <button className="m-button" type="button" disabled={disabled} onClick={() => command(item.off, `${item.offLabel} ${item.title.toLowerCase()}`)}>{busy === item.off ? 'Enviando…' : item.offLabel}<Icon name="Square" size={13} /></button></div>
      </div>)}
      <div className="m-safety"><div><Icon name="ShieldCheck" size={19} /><h3>Recuperar la máquina</h3></div><p>Apaga los componentes o regresa la máquina a espera.</p>
        <div className="m-command-pair"><button type="button" className="m-button m-danger-soft" disabled={disabled} onClick={() => command('apagar_valvulas_forzado', 'Apagar todo')}><Icon name="PowerOff" size={16} />{busy === 'apagar_valvulas_forzado' ? 'Enviando…' : 'Apagar todo'}</button>
          <button type="button" className="m-button" disabled={disabled} onClick={() => command('reiniciar_sistema', 'Reiniciar máquina')}><Icon name="RotateCcw" size={16} />{busy === 'reiniciar_sistema' ? 'Enviando…' : 'Reiniciar máquina'}</button></div>
      </div>
    </section>
    <section className="m-live-summary"><div><span className="m-live-dot" /><span>Estado de la máquina</span><strong>{online ? step.label : 'Esperando conexión'}</strong></div><div><span>Agua medida</span><strong>{online && calibration ? `${pulsesToLiters(telemetry.flowmeterPulses, calibration.pulsesPerLiter).toLocaleString('es-MX', { maximumFractionDigits: 2 })} L` : '—'}</strong></div><div><span>Última solicitud</span><strong>{lastCommand?.label || 'Todavía no has enviado comandos'}</strong></div></section>
    <details className="m-diagnostics"><summary>Ver diagnóstico técnico <Icon name="ChevronDown" size={16} /></summary><div><p>Respuesta: <code>{lastCommand?.response || telemetry?.error || 'Sin respuesta pendiente'}</code></p></div></details>
  </div>;
}
