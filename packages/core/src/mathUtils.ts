
import { evaluateCalculationExpression, type CalculationVariables } from "./calculationEngine.js";

/**
 * Backwards-compatible arithmetic helper. All calculator, quiz and evaluation
 * formulas delegate to the same bounded Ping World calculation engine.
 */
export function evaluateArithmeticExpression(
  expression: string,
  variables: CalculationVariables = {},
): number {
  return evaluateCalculationExpression(expression, variables);
}

export interface NumericSummary {
  count: number;
  sum: number;
  mean: number;
  median: number;
  minimum: number;
  maximum: number;
  range: number;
  populationStandardDeviation: number;
}

export function clamp(value: number, minimum: number, maximum: number): number {
  if (![value, minimum, maximum].every(Number.isFinite)) {
    throw new RangeError("Clamp values must be finite numbers.");
  }
  if (minimum > maximum) throw new RangeError("Minimum cannot exceed maximum.");
  return Math.min(maximum, Math.max(minimum, value));
}

export function roundTo(value: number, decimalPlaces = 0): number {
  if (!Number.isFinite(value) || !Number.isInteger(decimalPlaces) || decimalPlaces < 0 || decimalPlaces > 12) {
    throw new RangeError("Expected a finite value and decimal places between 0 and 12.");
  }
  const factor = 10 ** decimalPlaces;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function percentageOf(value: number, percentage: number): number {
  if (![value, percentage].every(Number.isFinite)) throw new RangeError("Inputs must be finite numbers.");
  return (value * percentage) / 100;
}

/** Returns null when a percentage change has no meaningful zero baseline. */
export function percentageChange(previous: number, current: number): number | null {
  if (![previous, current].every(Number.isFinite) || previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function greatestCommonDivisor(a: number, b: number): number {
  if (![a, b].every(Number.isSafeInteger)) throw new RangeError("GCD inputs must be safe integers.");
  let left = Math.abs(a);
  let right = Math.abs(b);
  while (right !== 0) [left, right] = [right, left % right];
  return left;
}

export function leastCommonMultiple(a: number, b: number): number {
  if (![a, b].every(Number.isSafeInteger)) throw new RangeError("LCM inputs must be safe integers.");
  if (a === 0 || b === 0) return 0;
  const result = Math.abs((a / greatestCommonDivisor(a, b)) * b);
  if (!Number.isSafeInteger(result)) throw new RangeError("LCM exceeds the safe integer range.");
  return result;
}

export function summarizeNumbers(values: readonly number[]): NumericSummary | null {
  if (values.length === 0 || !values.every(Number.isFinite)) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((total, value) => total + value, 0);
  const mean = sum / values.length;
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
  const variance = values.reduce((total, value) => total + (value - mean) ** 2, 0) / values.length;
  const minimum = sorted[0];
  const maximum = sorted[sorted.length - 1];
  return {
    count: values.length,
    sum,
    mean,
    median,
    minimum,
    maximum,
    range: maximum - minimum,
    populationStandardDeviation: Math.sqrt(variance),
  };
}
