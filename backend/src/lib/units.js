// Fuel quantities are thousandths of a litre (or kg), rates are paise per
// whole unit, money is paise.
export const fuelAmount = (qty, rate) => Math.round((qty * rate) / 1000);
export const fuelQty = (amount, rate) => Math.round((amount * 1000) / rate);

export const formatQty = (qty, unit = 'L') =>
  `${(qty / 1000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${unit}`;
export const formatMoney = (paise) =>
  `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
