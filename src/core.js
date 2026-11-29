// Core parsing logic for Accept-Language headers.
//
// RFC 9110 section 12.5.4 defines Accept-Language as a weighted list:
//
//     Accept-Language = #( language-range [ weight ] )
//     weight          = OWS ";" OWS qvalue
//     qvalue          = ( "0" [ "." 0*3DIGIT ] ) / ( "1" [ "." 0*3( "0" ) ] )
//
// The grammar is small but the real-world input is not: servers see values
// with missing whitespace, duplicated tags, wildcards, and qvalues that are
// syntactically invalid. This module picks one clear interpretation:
//
//   * A malformed entry is skipped rather than guessed at. Guessing turns a
//     bad header into a silently wrong locale list, which is worse than
//     dropping the entry.
//   * A missing qvalue means 1.0.
//   * A wildcard `*` is kept as a literal tag so the caller can decide what
//     "any language" means for their application; it is not expanded here.
//   * Duplicate tags are collapsed, and the highest weight wins. This matches
//     how HTTP header fields are meant to be combined (RFC 9110 5.3).
//   * Ordering is by weight descending, then by original position ascending.
//     The position tie-break is stable and deterministic, which matters when
//     a caller uses the list to pick a default.

const QVALUE_RE = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/;

// A language-range is `language [ "-" subtag ]*` or `*`.
// We accept the RFC 4647 basic language range shape, which is permissive
// enough for the tags servers actually receive while still rejecting junk
// like `en_US` (underscore) or a bare `-`.
const LANGUAGE_RANGE_RE = /^(?:\*|[A-Za-z]{1,8}(?:-[A-Za-z0-9]{1,8})*)$/;

/**
 * Normalize a locale tag to the casing used throughout the library.
 *
 * BCP 47 says language subtags are case-insensitive, but the conventional
 * display form is lowercase language, title-case script, uppercase region.
 * We do not attempt full script/region detection here; we lowercase the
 * whole tag so that `en-US` and `EN-us` collapse to the same key during
 * de-duplication. Callers that need display casing can reformat.
 *
 * @param {string} tag
 * @returns {string}
 */
export function formatLocale(tag) {
  return tag.toLowerCase();
}

/**
 * Parse an Accept-Language header into a sorted, weight-normalized list.
 *
 * @param {string} header - raw header value; may be empty or nullish.
 * @returns {Array<{tag: string, weight: number}>} entries sorted by weight
 *   descending, then by original position ascending. Weights are in [0, 1].
 */
export function parseAcceptLanguage(header) {
  if (header === undefined || header === null) {
    return [];
  }
  if (typeof header !== "string") {
    throw new TypeError("header must be a string");
  }

  const entries = header.split(",");
  const byTag = new Map();

  for (let i = 0; i < entries.length; i++) {
    const parsed = parseEntry(entries[i]);
    if (parsed === null) {
      continue;
    }
    const key = formatLocale(parsed.tag);
    const existing = byTag.get(key);
    if (existing === undefined) {
      byTag.set(key, { tag: key, weight: parsed.weight, position: i });
    } else if (parsed.weight > existing.weight) {
      // Keep the earliest position for ties so the ordering stays stable
      // even when the same tag appears twice with different weights.
      existing.weight = parsed.weight;
    }
  }

  const result = Array.from(byTag.values());
  result.sort((a, b) => {
    if (b.weight !== a.weight) {
      return b.weight - a.weight;
    }
    return a.position - b.position;
  });

  return result.map(({ tag, weight }) => ({ tag, weight }));
}

/**
 * Parse one comma-separated entry into `{tag, weight}` or null when the
 * entry is not a valid language-range with an optional qvalue.
 *
 * @param {string} raw
 * @returns {{tag: string, weight: number} | null}
 */
function parseEntry(raw) {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return null;
  }

  const semi = trimmed.indexOf(";");
  let range;
  let weight = 1;

  if (semi === -1) {
    range = trimmed;
  } else {
    range = trimmed.slice(0, semi).trim();
    const params = trimmed.slice(semi + 1).trim();
    if (params === "") {
      // A trailing `;` with no qvalue is not valid grammar, but treating it
      // as an absent weight is friendlier than dropping the entry entirely.
      weight = 1;
    } else {
      const parsedWeight = parseQvalue(params);
      if (parsedWeight === null) {
        return null;
      }
      weight = parsedWeight;
    }
  }

  if (!LANGUAGE_RANGE_RE.test(range)) {
    return null;
  }

  return { tag: range, weight };
}

/**
 * Parse a qvalue parameter. Only the `q` parameter is recognised; any other
 * parameter makes the entry invalid, because the grammar does not allow it
 * and silently ignoring it would hide a malformed header.
 *
 * @param {string} params
 * @returns {number | null}
 */
function parseQvalue(params) {
  const eq = params.indexOf("=");
  if (eq === -1) {
    return null;
  }
  const name = params.slice(0, eq).trim().toLowerCase();
  const value = params.slice(eq + 1).trim();
  if (name !== "q") {
    return null;
  }
  if (!QVALUE_RE.test(value)) {
    return null;
  }
  return Number(value);
}
