import React, { useEffect, useState } from 'react';
import Icon from '../../../components/AppIcon';
import { apiFetch } from '../../../lib/api';
import { openDataUrl } from '../../../lib/maintenanceMedia';
import { showErrorToast } from '../../../components/ui/NotificationToast';
import '../../../components/maintenance/maintenance.css';

// Sello "Agua verificada": solo aparece si la máquina tiene análisis apto vigente y sanitización al día.
export default function WaterQualityBadge({ machineId }) {
  const [verified, setVerified] = useState(false), [opening, setOpening] = useState(false);
  useEffect(() => {
    if (!machineId) return undefined;
    let cancelled = false;
    apiFetch(`/api/maintenance/machines/${encodeURIComponent(machineId)}/public`)
      .then((data) => { if (!cancelled) setVerified(Boolean(data?.verified)); })
      .catch(() => { if (!cancelled) setVerified(false); });
    return () => { cancelled = true; };
  }, [machineId]);
  if (!verified) return null;
  const openReport = async () => {
    if (opening) return;
    setOpening(true);
    try {
      const data = await apiFetch(`/api/maintenance/machines/${encodeURIComponent(machineId)}/lab-report`);
      if (data?.report) openDataUrl(data.report);
      else showErrorToast('El reporte aún no está disponible');
    } catch { showErrorToast('No se pudo abrir el análisis'); }
    finally { setOpening(false); }
  };
  return <div className="mt-quality" role="status">
    <Icon name="ShieldCheck" size={26} />
    <div><strong>Agua verificada</strong><span>Analizada por laboratorio certificado</span></div>
    <button type="button" onClick={openReport} disabled={opening}>{opening ? 'Abriendo…' : 'Ver último análisis'}</button>
  </div>;
}
