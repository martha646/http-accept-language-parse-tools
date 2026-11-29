// Public entry point for http-accept-language-parse-tools.
//
// The whole library is a single pure function plus a couple of small helpers,
// so re-exporting from core.js keeps the import surface honest: consumers
// import from the package name and never need to know which file holds what.

export { parseAcceptLanguage, formatLocale } from "./core.js";
