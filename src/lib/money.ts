import Decimal from 'decimal.js';

// Configure Decimal.js for deterministic financial arithmetic (no binary float errors)
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export { Decimal };

/**
 * Round monetary XAF / FCFA amounts to nearest integer franc (standard Cameroon retail XAF).
 */
export function roundXAF(value: Decimal.Value): Decimal {
  return new Decimal(value).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
}

/**
 * Round unit cost (CMP) to 4 decimal places for inventory valuation accuracy.
 */
export function roundCost(value: Decimal.Value): Decimal {
  return new Decimal(value).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
}

/**
 * Round stock quantities to 3 decimal places.
 */
export function roundQty(value: Decimal.Value): Decimal {
  return new Decimal(value).toDecimalPlaces(3, Decimal.ROUND_HALF_UP);
}

export function toNumericString(value: Decimal.Value, decimals = 2): string {
  return new Decimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toFixed(decimals);
}

export function formatXAF(value: Decimal.Value | null | undefined): string {
  const num = value === null || value === undefined || value === '' ? new Decimal(0) : new Decimal(value);
  const rounded = roundXAF(num).toNumber();
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(rounded)} FCFA`;
}

export function formatQty(value: Decimal.Value | null | undefined): string {
  const num = value === null || value === undefined || value === '' ? new Decimal(0) : new Decimal(value);
  const dec = roundQty(num);
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(dec.toNumber());
}
