# Ping World Calculation Engine

The calculation engine is a framework-independent package in `@ping-world/core`. It is intended for shared use by calculators, quizzes, evaluation rules, scoring helpers and future tools.

## Public API

```ts
import {
  calculate,
  evaluateCalculationExpression,
} from "@ping-world/core/calculation";

// Simple expression
const result = calculate("(12 + 8) / 4");

// Named values for evaluation and quiz formulas
const percentage = evaluateCalculationExpression(
  "round(score / total * 100, 1)",
  { score: 17, total: 20 },
);
```

## Supported syntax

- Numeric literals, including decimal and scientific notation.
- Parentheses and unary `+` / `-`.
- Addition, subtraction, multiplication, division and remainder.
- Right-associative exponentiation with `^`.
- Named finite numeric variables.
- Constants `PI` and `E`.
- Allowlisted functions: `abs`, `acos`, `asin`, `atan`, `atan2`, `cbrt`, `ceil`, `clamp`, `cos`, `exp`, `floor`, `log`, `log10`, `max`, `mean`, `min`, `pow`, `round`, `sign`, `sin`, `sqrt`, `sum`, `tan`, and `trunc`.

Trigonometric functions use radians. The parser rejects property access, arbitrary JavaScript, unknown identifiers, non-finite values, division by zero, oversized expressions, excessive token counts and deeply nested expressions. It does not use `eval`, `Function`, dynamic imports or user-provided function execution.

## Quiz integration

Quiz `@eval:{...}` arithmetic now delegates to this shared engine. This keeps formula behavior consistent between the standalone calculator and quiz content while preserving the existing token and conditional-expression syntax.

## Extension policy

Add operations to the explicit allowlist and test their arity, domain boundaries and non-finite behavior. Do not expose arbitrary JavaScript or permit callers to register untrusted functions. Platform-specific UI, persistence and formatting belong in adapters, not this package.
