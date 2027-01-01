"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PLATFORM_IDENTITY = void 0;
const identity_json_1 = __importDefault(require("../data/identity.json"));
/** Stable desktop/mobile identifiers and local storage namespaces. */
exports.PLATFORM_IDENTITY = identity_json_1.default;
