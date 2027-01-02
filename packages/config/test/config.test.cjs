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

test("billing data has complete tier, price, limit and comparison coverage", () => {
  const tierIds = Object.keys(config.BILLING.tiers).sort();
  assert.deepEqual([...config.BILLING.tierOrder].sort(), tierIds);

  for (const tierId of tierIds) {
    const tier = config.BILLING.tiers[tierId];
    assert.ok(tier.label);
    assert.ok(tier.description);
    for (const cycle of ["monthly", "yearly"]) {
      const price = tier.price[cycle];
      assert.ok(price === null || (Number.isFinite(price) && price >= 0));
    }
    assert.ok(tier.minExpiryDays >= 0);
    assert.ok(tier.maxExpiryDays >= tier.minExpiryDays);
    assert.ok(tier.aiRequestsPerMinute >= 0);
  }

  for (const feature of config.BILLING.flexibleFeatures) {
    assert.ok(Number.isFinite(feature.monthly) && feature.monthly >= 0);
    assert.ok(Number.isFinite(feature.yearly) && feature.yearly >= 0);
  }

  for (const feature of config.BILLING.comparisonFeatures) {
    assert.ok(feature.label);
    assert.deepEqual(Object.keys(feature.values).sort(), tierIds);
  }
});

test("Pro appearance style identifiers remain covered by the shared contract", () => {
  assert.deepEqual(
    config.PRO_APPEARANCE.styles.map((style) => style.id),
    ["classic", "pink", "green", "red", "blue", "orange", "white", "black"],
  );
});

test("Worldscapes define complete semantic palettes for the whole interface", () => {
  const requiredPaletteKeys = [
    "primary", "secondary", "background", "surface", "surfaceElevated",
    "surfaceMuted", "text", "muted", "border", "accent", "accentSoft",
    "sidebar", "success", "warning", "danger", "cyan",
    "logoFilter",
  ];
  for (const style of config.PRO_APPEARANCE.styles) {
    assert.ok(style.logoFilter.includes("hue-rotate") || style.logoFilter.includes("grayscale"));
    assert.ok(style.name);
    assert.ok(style.description);
    for (const key of requiredPaletteKeys) {
      assert.equal(typeof style[key], "string", `${style.id} is missing ${key}`);
      assert.ok(style[key].length > 0, `${style.id} has an empty ${key}`);
    }
  }
});

test("Blue and red logo tints are deliberately desaturated without muting the rest of each profile", () => {
  const blue = config.PRO_APPEARANCE.styles.find((style) => style.id === "blue");
  const red = config.PRO_APPEARANCE.styles.find((style) => style.id === "red");
  assert.ok(blue && red);
  for (const style of [blue, red]) {
    assert.notEqual(style.logoPrimary.toLowerCase(), style.primary.toLowerCase());
    assert.notEqual(style.logoSecondary.toLowerCase(), style.secondary.toLowerCase());
    assert.ok(Number(style.logoOpacity) <= 0.7);
    assert.match(style.logoFilter, /grayscale\(0\.25\)/);
    assert.match(style.logoFilter, /saturate\(0\.82\)/);
  }
  const white = config.PRO_APPEARANCE.styles.find((style) => style.id === "white");
  const paper = config.PRO_APPEARANCE.styles.find((style) => style.id === "black");
  assert.match(white.logoFilter, /grayscale/);
  assert.match(paper.logoFilter, /grayscale/);
});

test("Pro colour profiles are visually distinct and do not duplicate primary accents", () => {
  const styles = config.PRO_APPEARANCE.styles;
  assert.equal(new Set(styles.map((style) => style.id)).size, styles.length);
  assert.equal(new Set(styles.map((style) => style.primary.toLowerCase())).size, styles.length);
  assert.deepEqual(styles.map((style) => style.id), [
    "classic", "pink", "green", "red", "blue", "orange", "white", "black",
  ]);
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
