import { test } from "node:test";
import assert from "node:assert/strict";

import { parseAcceptLanguage, formatLocale } from "../src/index.js";

test("empty and nullish headers produce an empty list", () => {
  assert.deepEqual(parseAcceptLanguage(""), []);
  assert.deepEqual(parseAcceptLanguage("   "), []);
  assert.deepEqual(parseAcceptLanguage(null), []);
  assert.deepEqual(parseAcceptLanguage(undefined), []);
});

test("single tag with no weight defaults to 1.0", () => {
  assert.deepEqual(parseAcceptLanguage("en"), [{ tag: "en", weight: 1 }]);
});

test("weights are parsed and sorted descending", () => {
  const got = parseAcceptLanguage("en;q=0.8, fr;q=0.9, de;q=0.7");
  assert.deepEqual(got, [
    { tag: "fr", weight: 0.9 },
    { tag: "en", weight: 0.8 },
    { tag: "de", weight: 0.7 },
  ]);
});

test("equal weights keep original order", () => {
  const got = parseAcceptLanguage("fr;q=0.5, en;q=0.5, de;q=0.5");
  assert.deepEqual(got, [
    { tag: "fr", weight: 0.5 },
    { tag: "en", weight: 0.5 },
    { tag: "de", weight: 0.5 },
  ]);
});

test("whitespace around tags and parameters is ignored", () => {
  const got = parseAcceptLanguage("  en ; q=0.5 ,fr");
  assert.deepEqual(got, [
    { tag: "fr", weight: 1 },
    { tag: "en", weight: 0.5 },
  ]);
});

test("tags are lowercased and de-duplicated, highest weight wins", () => {
  const got = parseAcceptLanguage("EN;q=0.3, en-US;q=0.4, en;q=0.9");
  assert.deepEqual(got, [
    { tag: "en", weight: 0.9 },
    { tag: "en-us", weight: 0.4 },
  ]);
});

test("wildcard is preserved as a literal tag", () => {
  const got = parseAcceptLanguage("*;q=0.1, en;q=0.9");
  assert.deepEqual(got, [
    { tag: "en", weight: 0.9 },
    { tag: "*", weight: 0.1 },
  ]);
});

test("malformed entries are skipped, not guessed at", () => {
  const got = parseAcceptLanguage("en_US, en;q=abc, , fr;q=0.5, en");
  assert.deepEqual(got, [
    { tag: "en", weight: 1 },
    { tag: "fr", weight: 0.5 },
  ]);
});

test("qvalue bounds are enforced", () => {
  assert.deepEqual(parseAcceptLanguage("en;q=1.0"), [{ tag: "en", weight: 1 }]);
  assert.deepEqual(parseAcceptLanguage("en;q=0"), [{ tag: "en", weight: 0 }]);
  assert.deepEqual(parseAcceptLanguage("en;q=1.5"), []);
  assert.deepEqual(parseAcceptLanguage("en;q=-0.1"), []);
});

test("unknown parameters invalidate the entry", () => {
  assert.deepEqual(parseAcceptLanguage("en;level=1"), []);
  assert.deepEqual(parseAcceptLanguage("en;q=0.5;level=1"), []);
});

test("non-string input throws", () => {
  assert.throws(() => parseAcceptLanguage(42), TypeError);
  assert.throws(() => parseAcceptLanguage({}), TypeError);
});

test("formatLocale lowercases a tag", () => {
  assert.equal(formatLocale("EN-US"), "en-us");
  assert.equal(formatLocale("de"), "de");
});
