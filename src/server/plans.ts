// Un solo plan: $20.000 al mes, con todo incluido. Por ahora no se bloquea nada por falta de pago.
// El precio se puede cambiar sin tocar código con PLAN_PRO_PRICE.
export function planPrice() {
  const value = Number(process.env.PLAN_PRO_PRICE ?? 20000);
  return Number.isInteger(value) && value > 0 ? value : 20000;
}

export const planOptions = [{ months: 1, label: "1 mes", discount: 0 }] as const;

export function planTotal(months: number) {
  const option = planOptions.find((item) => item.months === months);
  if (!option) return null;
  return Math.round((planPrice() * months * (100 - option.discount)) / 100);
}
