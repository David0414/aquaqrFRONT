import React from 'react';
import Icon from '../../../components/AppIcon';

const MachineInfoCard = ({
  machineId,
  location,
  connectionStatus,
  pricePerGarrafon = 35,
  garrafonLiters = 20,
  className = '',
}) => {
  const pricePerLiter = pricePerGarrafon / garrafonLiters;

  const money = (n) =>
    new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2,
    }).format(n);

  const getStatusConfig = (status) => {
    switch (status) {
      case 'connected':
        return {
          color: 'text-success',
          bgColor: 'bg-success/10',
          borderColor: 'border-success/20',
          icon: 'Wifi',
          text: 'Conectado',
        };
      case 'connecting':
        return {
          color: 'text-warning',
          bgColor: 'bg-warning/10',
          borderColor: 'border-warning/20',
          icon: 'Loader',
          text: 'Conectando',
        };
      default:
        return {
          color: 'text-error',
          bgColor: 'bg-error/10',
          borderColor: 'border-error/20',
          icon: 'WifiOff',
          text: 'Sin conexión',
        };
    }
  };

  const status = getStatusConfig(connectionStatus);

  return (
    <div className={`rounded-xl border border-border bg-card px-4 py-3 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-text-primary">Máquina #{machineId}</h3>
          <div className="flex items-center gap-1 text-text-secondary">
            <Icon name="MapPin" size={14} />
            <span className="truncate text-xs">{location}</span>
          </div>
        </div>
        <div className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 ${status.bgColor} ${status.borderColor}`}>
          <Icon
            name={status.icon}
            size={14}
            className={`${status.color} ${connectionStatus === 'connecting' ? 'animate-spin' : ''}`}
          />
          <span className={`text-xs font-medium ${status.color}`}>{status.text}</span>
        </div>
      </div>
      <div className="mt-2 flex items-baseline justify-between border-t border-border pt-2 text-sm">
        <span className="text-text-secondary">Garrafón {garrafonLiters} L <strong className="text-primary tabular-nums">{money(pricePerGarrafon)}</strong></span>
        <span className="text-text-secondary tabular-nums">{money(pricePerLiter)}/L</span>
      </div>
    </div>
  );
};

export default MachineInfoCard;
