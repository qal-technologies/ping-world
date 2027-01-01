/**
 * Safe, deterministic expression evaluator for Ping World tools.
 *
 * The engine parses a deliberately small mathematical language. It never
 * evaluates JavaScript, resolves object properties, or invokes user-provided
 * functions. Callers may supply finite numeric variables for quiz formulas,
 * score rules, evaluations and other tool workflows.
 */

export type CalculationVariables = Readonly<Record<string, number>>;

type Token =
  | { type: "number"; value: number }
  | { type: "identifier"; value: string }
  | { type: "operator"; value: "+" | "-" | "*" | "/" | "%" | "^" }
  | { type: "left-paren" | "right-paren" | "comma"; value: string }
  | { type: "eof"; value: "" };

const MAX_EXPRESSION_LENGTH = 512;
const MAX_TOKENS = 256;
const MAX_OPERATIONS = 256;
const MAX_NESTING = 32;

type MathFunction = (...values: number[]) => number;

const FUNCTIONS: Readonly<Record<string, { min: number; max: number; run: MathFunction }>> = {
  abs: { min: 1, max: 1, run: Math.abs },
  acos: { min: 1, max: 1, run: Math.acos },
  asin: { min: 1, max: 1, run: Math.asin },
  atan: { min: 1, max: 1, run: Math.atan },
  atan2: { min: 2, max: 2, run: Math.atan2 },
  ceil: { min: 1, max: 1, run: Math.ceil },
  clamp: { min: 3, max: 3, run: (value, min, max) => {
    if (min > max) throw new RangeError("clamp minimum cannot exceed maximum.");
    return Math.min(max, Math.max(min, value));
  } },
  cos: { min: 1, max: 1, run: Math.cos },
  cbrt: { min: 1, max: 1, run: Math.cbrt },
  exp: { min: 1, max: 1, run: Math.exp },
  floor: { min: 1, max: 1, run: Math.floor },
  log: { min: 1, max: 1, run: Math.log },
  log10: { min: 1, max: 1, run: Math.log10 },
  max: { min: 1, max: 32, run: Math.max },
  mean: { min: 1, max: 32, run: (...values) => values.reduce((sum, value) => sum + value, 0) / values.length },
  min: { min: 1, max: 32, run: Math.min },
  pow: { min: 2, max: 2, run: Math.pow },
  round: { min: 1, max: 2, run: (value, places = 0) => {
    if (!Number.isInteger(places) || places < 0 || places > 12) {
      throw new RangeError("round decimal places must be an integer from 0 to 12.");
    }
    const factor = 10 ** places;
    return Math.round((value + Number.EPSILON) * factor) / factor;
  } },
  sign: { min: 1, max: 1, run: Math.sign },
  sin: { min: 1, max: 1, run: Math.sin },
  sqrt: { min: 1, max: 1, run: Math.sqrt },
  sum: { min: 1, max: 32, run: (...values) => values.reduce((total, value) => total + value, 0) },
  tan: { min: 1, max: 1, run: Math.tan },
  trunc: { min: 1, max: 1, run: Math.trunc },
};

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    const character = source[cursor]!;
    if (/\s/.test(character)) {
      cursor += 1;
      continue;
    }
    const rest = source.slice(cursor);
    const number = /^(?:(?:\d+(?:\.\d*)?)|(?:\.\d+))(?:[eE][+-]?\d+)?/.exec(rest);
    if (number) {
      const value = Number(number[0]);
      if (!Number.isFinite(value)) throw new RangeError("A numeric literal is outside the supported range.");
      tokens.push({ type: "number", value });
      cursor += number[0].length;
    } else {
      const identifier = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
      if (identifier) {
        tokens.push({ type: "identifier", value: identifier[0] });
        cursor += identifier[0].length;
      } else if ("+-*/%^".includes(character)) {
        tokens.push({ type: "operator", value: character as "+" | "-" | "*" | "/" | "%" | "^" });
        cursor += 1;
      } else if (character === "(") {
        tokens.push({ type: "left-paren", value: character });
        cursor += 1;
      } else if (character === ")") {
        tokens.push({ type: "right-paren", value: character });
        cursor += 1;
      } else if (character === ",") {
        tokens.push({ type: "comma", value: character });
        cursor += 1;
      } else {
        throw new SyntaxError(`Unsupported character "${character}" in calculation.`);
      }
    }
    if (tokens.length > MAX_TOKENS) throw new RangeError("The calculation contains too many tokens.");
  }
  tokens.push({ type: "eof", value: "" });
  return tokens;
}

const PRECEDENCE: Readonly<Record<string, number>> = {
  "+": 1,
  "-": 1,
  "*": 2,
  "/": 2,
  "%": 2,
  "^": 4,
};

/**
 * Evaluate a mathematical expression with optional named numeric variables.
 *
 * Examples:
 * - evaluateCalculationExpression("score / total * 100", { score: 8, total: 10 })
 * - evaluateCalculationExpression("round(mean(a, b, c), 2)", { a: 4, b: 5, c: 6 })
 *
 * Exponentiation is right-associative; angles for trigonometric functions use
 * radians. Unknown variables/functions and non-finite results are rejected.
 */
export function evaluateCalculationExpression(
  expression: string,
  variables: CalculationVariables = {},
): number {
  if (typeof expression !== "string" || expression.trim().length === 0) {
    throw new TypeError("Enter a calculation expression.");
  }
  if (expression.length > MAX_EXPRESSION_LENGTH) {
    throw new RangeError(`Calculations are limited to ${MAX_EXPRESSION_LENGTH} characters.`);
  }
  if (!variables || typeof variables !== "object" || Array.isArray(variables)) {
    throw new TypeError("Calculation variables must be a plain numeric record.");
  }

  const tokens = tokenize(expression);
  let cursor = 0;
  let operations = 0;
  let nesting = 0;
  const peek = () => tokens[cursor]!;
  const consume = () => tokens[cursor++]!;
  const countOperation = () => {
    operations += 1;
    if (operations > MAX_OPERATIONS) throw new RangeError("The calculation is too complex.");
  };
  const finite = (value: number): number => {
    if (!Number.isFinite(value)) throw new RangeError("The calculation produced a non-finite result.");
    return value;
  };

  const parseExpression = (minimumPrecedence = 0): number => {
    let left = parsePrefix();
    while (peek().type === "operator") {
      const operator = peek().value;
      const precedence = PRECEDENCE[operator] ?? -1;
      if (precedence < minimumPrecedence) break;
      consume();
      countOperation();
      // Exponentiation is right-associative; other operators are left-associative.
      const right = parseExpression(operator === "^" ? precedence : precedence + 1);
      switch (operator) {
        case "+": left = finite(left + right); break;
        case "-": left = finite(left - right); break;
        case "*": left = finite(left * right); break;
        case "/":
          if (right === 0) throw new RangeError("Cannot divide by zero.");
          left = finite(left / right);
          break;
        case "%":
          if (right === 0) throw new RangeError("Cannot take a remainder by zero.");
          left = finite(left % right);
          break;
        case "^": left = finite(left ** right); break;
      }
    }
    return left;
  };

  const parsePrefix = (): number => {
    const token = consume();
    if (token.type === "number") return token.value;
    if (token.type === "operator" && (token.value === "+" || token.value === "-")) {
      countOperation();
      const value = parseExpression(4);
      return token.value === "-" ? -value : value;
    }
    if (token.type === "left-paren") {
      nesting += 1;
      if (nesting > MAX_NESTING) throw new RangeError("The calculation is nested too deeply.");
      const value = parseExpression();
      if (consume().type !== "right-paren") throw new SyntaxError("A closing parenthesis is missing.");
      nesting -= 1;
      return value;
    }
    if (token.type === "identifier") {
      if (peek().type === "left-paren") {
        const name = token.value.toLowerCase();
        const definition = FUNCTIONS[name];
        if (!definition) throw new SyntaxError(`Function "${token.value}" is not supported.`);
        consume();
        nesting += 1;
        if (nesting > MAX_NESTING) throw new RangeError("The calculation is nested too deeply.");
        const args: number[] = [];
        if (peek().type !== "right-paren") {
          while (true) {
            args.push(parseExpression());
            if (peek().type !== "comma") break;
            consume();
            if (args.length >= definition.max) throw new RangeError(`Function "${name}" received too many arguments.`);
          }
        }
        if (consume().type !== "right-paren") throw new SyntaxError("A function call is missing its closing parenthesis.");
        nesting -= 1;
        if (args.length < definition.min || args.length > definition.max) {
          throw new RangeError(`Function "${name}" expects ${definition.min === definition.max ? definition.min : `${definition.min}–${definition.max}`} argument(s).`);
        }
        countOperation();
        return finite(definition.run(...args));
      }
      const constant = token.value.toUpperCase();
      if (constant === "PI") return Math.PI;
      if (constant === "E") return Math.E;
      if (!Object.prototype.hasOwnProperty.call(variables, token.value)) {
        throw new ReferenceError(`Unknown calculation variable "${token.value}".`);
      }
      const descriptor = Object.getOwnPropertyDescriptor(variables, token.value);
      if (!descriptor || !("value" in descriptor)) {
        throw new TypeError(`Calculation variable "${token.value}" must be a plain data value.`);
      }
      const value = descriptor.value;
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new TypeError(`Calculation variable "${token.value}" must be a finite number.`);
      }
      return value;
    }
    throw new SyntaxError("Expected a number, variable, function or parenthesized expression.");
  };

  const result = parseExpression();
  if (peek().type !== "eof") throw new SyntaxError("The calculation contains an unexpected token.");
  return finite(result);
}

/** Evaluate a formula without variables; a concise alias for simple tools. */
export function calculate(expression: string): number {
  return evaluateCalculationExpression(expression);
}
