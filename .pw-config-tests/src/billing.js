"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BILLING = void 0;
const billing_json_1 = __importDefault(require("../data/billing.json"));
/** Canonical tiers, pricing, limits and flexible feature entitlements. */
exports.BILLING = billing_json_1.default;
