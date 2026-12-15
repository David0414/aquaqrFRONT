import React, { useMemo } from 'react';
import Icon from '../../../components/AppIcon';

const BottleSizeSelector = ({
  selectedLiters,
  onChange,
  allowedLiters = [5, 10, 20],
  garrafonLiters = 20,
  pricePerLiter = 0,
  pricesByLiters = null,
  className = '',
}) => {
  const sizes = useMemo(() => {
    const quarter = garrafonLiters / 4;
    const half = garrafonLiters / 2;

    const isSame = (a, b) => Math.abs(a - b) < 1e-6;
    const formatPrice = (liters) => {
      const fixed = pricesByLiters?.[liters] ?? pricesByLiters?.[String(liters)];
      const amount = Number.isFinite(Number(fixed)) && Number(fixed) > 0 ? Number(fixed) / 100 : Number(liters || 0) * Number(pricePerLiter || 0);
      return `$${amount.toFixed(2)}`;
    };

    const labelFor = (liters) => {
      if (isSame(liters, quarter)) return `Cuarto`;
      if (isSame(liters, half)) return `Medio garrafón`;
      if (isSame(liters, garrafonLiters)) return `Garrafón completo`;
      return `${liters} litros`;
    };

    return allowedLiters.map((liters) => ({
      liters,
      label: labelFor(liters),
      subtitle: `${liters} litros`,
      priceLabel: formatPrice(liters),
    }));
  }, [allowedLiters, garrafonLiters, pricePerLiter, pricesByLiters]);

  return (
    <div className={`bg-card border border-border rounded-xl p-3 ${className}`}>
      <h3 className="mb-2 text-base font-semibold text-text-primary">Tamaño de garrafón</h3>
      <div className={`grid gap-2 ${sizes.length >= 3 ? 'grid-cols-3' : sizes.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {sizes.map((size) => {
          const active = Number(selectedLiters) === Number(size.liters);
          return (
            <button
              key={size.liters}
              onClick={() => onChange?.(size.liters)}
              type="button"
              aria-pressed={active}
              className={`flex flex-col items-center rounded-lg border-2 px-1 py-2 text-center transition-all duration-200 active:scale-95 ${active
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border bg-surface text-text-primary hover:border-primary/30'}`}
            >
              <Icon name="Droplets" size={18} className={active ? 'text-primary' : 'text-text-secondary'} />
              <span className="mt-1 text-lg font-black leading-none">{size.liters} L</span>
              <span className="mt-1 text-[11px] leading-tight text-text-secondary">{size.label}</span>
              <span className={`mt-1 text-sm font-semibold tabular-nums ${active ? 'text-primary' : 'text-text-primary'}`}>{size.priceLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default BottleSizeSelector;
