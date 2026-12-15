// Mensaje para el cliente al cancelar un llenado. Si la máquina alcanzó a despachar agua,
// el servidor cobra solo lo despachado (partial) y lo indica en la respuesta.
function pesos(cents) {
  return `$${(Number(cents || 0) / 100).toFixed(2)}`;
}

function litros(value) {
  const n = Number(value || 0);
  return `${Number.isInteger(n) ? n : n.toFixed(2)} L`;
}

export function cancelMessage(data) {
  if (data?.partial) {
    const dispensed = litros(data.dispensedLiters);
    const requested = litros(data.requestedLiters);
    const charged = pesos(data.chargedCents);
    const refunded = Number(data.refundedCents || 0);
    const rest = refunded > 0
      ? `te devolvimos ${pesos(refunded)} a tu saldo`
      : `no se te cobró el resto (${pesos(data.notChargedCents)})`;
    return `Se despacharon ${dispensed} de ${requested}. Se cobró ${charged} y ${rest}.`;
  }
  const refunded = Number(data?.refundedCents || 0);
  return refunded > 0
    ? `Llenado cancelado. Te devolvimos ${pesos(refunded)} a tu saldo.`
    : 'Llenado cancelado. No se te cobró nada.';
}
