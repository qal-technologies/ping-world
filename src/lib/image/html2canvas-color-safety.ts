const MODERN_COLOR_FUNCTIONS = /\\b(?:oklch|oklab|lab|lch|color-mix|color)\\s*\\(/gi;

function matchingParenEnd(value: string, openIndex: number): number {
  let depth = 0;
  for (let index = openIndex; index < value.length; index += 1) {
    if (value[index] === "(") depth += 1;
    else if (value[index] === ")" && --depth === 0) return index;
  }
  return -1;
}

function resolveColorFunction(
  value: string,
  context: CanvasRenderingContext2D,
  document: Document,
): string {
  const previous = context.fillStyle;
  context.fillStyle = "#010203";
  context.fillStyle = value;
  const canvasColor = context.fillStyle;
  if (canvasColor !== "#010203") return canvasColor;

  const view = document.defaultView;
  if (view?.getComputedStyle && document.body) {
    const probe = document.createElement("span");
    probe.style.color = value;
    if (probe.style.color) {
      document.body.appendChild(probe);
      const computed = view.getComputedStyle(probe).color;
      probe.remove();
      if (computed && !MODERN_COLOR_FUNCTIONS.test(computed)) {
        MODERN_COLOR_FUNCTIONS.lastIndex = 0;
        return computed;
      }
      MODERN_COLOR_FUNCTIONS.lastIndex = 0;
    }
  }

  context.fillStyle = previous;
  return "rgb(128, 128, 128)";
}

/**
 * Converts CSS Color 4 functions to browser-resolved sRGB values before
 * html2canvas parses the cloned document. Handles nested functions such as
 * color-mix(in oklch, ...), not just simple oklch(...) declarations.
 */
function normalizeModernColors(
  value: string,
  context: CanvasRenderingContext2D,
  document: Document,
): string {
  let output = "";
  let cursor = 0;
  MODERN_COLOR_FUNCTIONS.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = MODERN_COLOR_FUNCTIONS.exec(value))) {
    const openIndex = value.indexOf("(", match.index);
    const endIndex = matchingParenEnd(value, openIndex);
    if (endIndex < 0) break;

    output += value.slice(cursor, match.index);
    const functionValue = value.slice(match.index, endIndex + 1);
    output += resolveColorFunction(functionValue, context, document);
    cursor = endIndex + 1;
    MODERN_COLOR_FUNCTIONS.lastIndex = cursor;
  }

  output += value.slice(cursor);
  MODERN_COLOR_FUNCTIONS.lastIndex = 0;
  return output;
}

function sanitizeClonedStylesheets(
  cloneDocument: Document,
  context: CanvasRenderingContext2D,
) {
  const normalize = (css: string) =>
    normalizeModernColors(css, context, cloneDocument);

  cloneDocument.querySelectorAll("style").forEach((style) => {
    if (style.textContent) style.textContent = normalize(style.textContent);
  });

  // Next.js may emit same-origin CSS as linked stylesheets. Materialize those
  // rules into the clone so unsupported color functions can be normalized too.
  for (const sheet of Array.from(cloneDocument.styleSheets)) {
    const owner = sheet.ownerNode;
    const view = cloneDocument.defaultView;
    if (!owner || !view || !(owner instanceof view.HTMLLinkElement)) continue;
    try {
      const cssText = Array.from(sheet.cssRules, (rule) => rule.cssText).join("\\n");
      const replacement = cloneDocument.createElement("style");
      replacement.textContent = normalize(cssText);
      owner.parentNode?.replaceChild(replacement, owner);
    } catch {
      // Cross-origin stylesheets cannot be inspected; computed inline styles
      // below still preserve the appearance of the captured elements.
    }
  }

  cloneDocument.querySelectorAll<HTMLElement>("[style]").forEach((element) => {
    const inlineStyle = element.getAttribute("style");
    if (inlineStyle) element.setAttribute("style", normalize(inlineStyle));
  });
}

/** html2canvas 1.x cannot parse CSS Color 4 functions used by modern themes. */
export function makeHtml2CanvasCloneColorSafe(
  source: HTMLElement,
  cloneDocument: Document,
): void {
  if (!source.dataset.captureRoot) {
    source.dataset.captureRoot =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `capture-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  const clone = cloneDocument.querySelector<HTMLElement>(
    `[data-capture-root="${source.dataset.captureRoot}"]`,
  );
  if (!clone) return;

  const context = cloneDocument.createElement("canvas").getContext("2d");
  if (!context) return;

  sanitizeClonedStylesheets(cloneDocument, context);

  const view = source.ownerDocument.defaultView;
  if (!view) return;

  const properties = [
    "color",
    "background-color",
    "background-image",
    "border-top-color",
    "border-right-color",
    "border-bottom-color",
    "border-left-color",
    "outline-color",
    "text-decoration-color",
    "text-emphasis-color",
    "fill",
    "stroke",
    "box-shadow",
    "text-shadow",
  ];

  const originals = [source, ...Array.from(source.querySelectorAll<HTMLElement>("*"))];
  const clones = [clone, ...Array.from(clone.querySelectorAll<HTMLElement>("*"))];

  originals.forEach((element, index) => {
    const target = clones[index];
    if (!target) return;
    const computed = view.getComputedStyle(element);
    for (const property of properties) {
      const value = computed.getPropertyValue(property);
      if (value) {
        target.style.setProperty(
          property,
          normalizeModernColors(value, context, cloneDocument),
        );
      }
    }
  });
}
