const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../../../.pw-core-tests/core/src/calculationEngine.js");

test("calculation engine evaluates arithmetic, precedence and exponentiation", () => {
  assert.equal(engine.calculate("2 + 3 * 4"), 14);
  assert.equal(engine.calculate("(2 + 3) * 4"), 20);
  assert.equal(engine.calculate("2 ^ 3 ^ 2"), 512);
  assert.equal(engine.calculate("-2^2"), -4);
  assert.equal(engine.calculate("5 % 2"), 1);
  assert.equal(engine.calculate("1.5e2 / 3"), 50);
});

test("calculation engine supports named variables and allowlisted functions", () => {
  assert.equal(engine.evaluateCalculationExpression("score / total * 100", { score: 8, total: 10 }), 80);
  assert.equal(engine.evaluateCalculationExpression("round(mean(a, b, c), 2)", { a: 4, b: 5, c: 6 }), 5);
  assert.equal(engine.calculate("clamp(12, 0, 10)"), 10);
  assert.equal(engine.calculate("sqrt(81) + abs(-2)"), 11);
  assert.equal(engine.calculate("PI"), Math.PI);
});

test("calculation engine rejects unsafe syntax, unknown variables and non-finite results", () => {
  assert.throws(() => engine.calculate("globalThis.process.exit()"), /unsupported|function/i);
  assert.throws(() => engine.calculate("Math.random()"), /unsupported|function/i);
  assert.throws(() => engine.calculate("value + 1"), /unknown calculation variable/i);
  assert.throws(() => engine.calculate("1 / 0"), /divide by zero/i);
  assert.throws(() => engine.calculate("sqrt(-1)"), /non-finite/i);
  assert.throws(() => engine.calculate("1 ** 2"), /expected|unsupported|unexpected/i);
  assert.throws(() => engine.evaluateCalculationExpression("x", { x: Number.NaN }), /finite number/i);
  assert.throws(() => engine.calculate("1".repeat(513)), /512 characters/i);
});

test("calculation engine enforces expression complexity limits", () => {
  assert.throws(() => engine.calculate("(".repeat(34) + "1" + ")".repeat(34)), /nested too deeply/i);
  assert.throws(() => engine.calculate(Array(140).fill("1").join("+")), /too many tokens|too complex/i);
});
