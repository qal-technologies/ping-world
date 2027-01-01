import productConfig from "../data/product.json" with { type: "json" };

/** Product identity, descriptions, support, legal and web metadata. */
export const PRODUCT = productConfig;
export type ProductConfig = typeof PRODUCT;
