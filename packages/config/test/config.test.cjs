const test = require("node:test");
const assert = require("node:assert/strict");
const config = require("../../../.pw-config-tests/src/index.js");

test("shared configuration exposes separate product domains through one entry point", () => {
  assert.equal(config.PRODUCT.name, "Ping World");
  assert.ok(config.PLATFORM_IDENTITY.desktop.identifier);
  assert.ok(config.BILLING.tiers.pro);
  assert.equal(config.PRO_APPEARANCE.minimumTier, "pro");

  assert.equal("billing" in config.PRODUCT, false);
  assert.equal("platformIdentity" in config.PRODUCT, false);
  assert.equal("proExperience" in config.BILLING, false);
  assert.equal("featureBenefits" in config.BILLING, true);
});

test("billing and appearance retain canonical identifiers", () => {
  assert.deepEqual(config.BILLING.tierOrder, ["free", "flexible", "standard", "pro"]);
  assert.deepEqual(
    config.BILLING.flexibleFeatures.map((feature) => feature.id),
    ["composer", "quiz", "pdf", "anonlink", "text-editor", "images"],
  );
  assert.deepEqual(
    config.PRO_APPEARANCE.navigationStyles.map((style) => style.id),
    ["standard", "pill", "bottom", "sidebar"],
  );
  assert.deepEqual(
    config.PRO_APPEARANCE.effectStyles.map((style) => style.id),
    ["none", "shadow", "glow", "glitter"],
  );
});

test("shared pricing benefit copy covers every flexible feature exactly once", () => {
  const featureIds = config.BILLING.flexibleFeatures.map((feature) => feature.id);
  const benefitIds = config.BILLING.featureBenefits.map((benefit) => benefit.id);
  assert.deepEqual([...benefitIds].sort(), [...featureIds].sort());
  assert.equal(new Set(benefitIds).size, benefitIds.length);
  for (const benefit of config.BILLING.featureBenefits) {
    assert.ok(benefit.title);
    assert.ok(benefit.free);
    assert.ok(benefit.premium);
  }
});
