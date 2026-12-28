
/**
 * Evaluate a basic arithmetic expression without dynamic code execution.
 * Supports decimals, unary signs, parentheses and +, -, *, / operators.
 */
export function evaluateArithmeticExpression(expression: string): number {
  if (typeof expression !== "string" || expression.length === 0 || expression.length > 256) {
    throw new RangeError("Enter an arithmetic expression containing at most 256 characters.");
  }

  let cursor = 0;
  const source = expression;

  const skipWhitespace = (): void => {
    while (cursor < source.length && /\\s/.test(source[cursor]!)) cursor += 1;
  };

  const parsePrimary = (): number => {
    skipWhitespace();
    const character = source[cursor];

    if (character === "+" || character === "-") {
      cursor += 1;
      const value = parsePrimary();
      return character === "-" ? -value : value;
    }

    if (character === "(") {
      cursor += 1;
      const value = parseExpression();
      skipWhitespace();
      if (source[cursor] !== ")") throw new SyntaxError("A closing parenthesis is missing.");
      cursor += 1;
      return value;
    }

    const match = /^(?:\\d+(?:\\.\\d*)?|\\.\\d+)/.exec(source.slice(cursor));
    if (!match) throw new SyntaxError("Enter a valid arithmetic expression.");
    cursor += match[0].length;
    const value = Number(match[0]);
    if (!Number.isFinite(value)) throw new RangeError("The number is outside the supported range.");
    return value;
  };

  const parseMultiplication = (): number => {
    let value = parsePrimary();
    while (true) {
      skipWhitespace();
      const operator = source[cursor];
      if (operator !== "*" && operator !== "/") return value;
      cursor += 1;
      const right = parsePrimary();
      if (operator === "/" && right === 0) throw new RangeError("Cannot divide by zero.");
      value = operator === "*" ? value * right : value / right;
      if (!Number.isFinite(value)) throw new RangeError("The result is outside the supported number range.");
    }
  };

  const parseExpression = (): number => {
    let value = parseMultiplication();
    while (true) {
      skipWhitespace();
      const operator = source[cursor];
      if (operator !== "+" && operator !== "-") return value;
      cursor += 1;
      const right = parseMultiplication();
      value = operator === "+" ? value + right : value - right;
      if (!Number.isFinite(value)) throw new RangeError("The result is outside the supported number range.");
    }
  };

  const result = parseExpression();
  skipWhitespace();
  if (cursor !== source.length) throw new SyntaxError("The expression contains an unsupported character or operator.");
  return result;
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
