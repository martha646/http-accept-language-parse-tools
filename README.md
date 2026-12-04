# http-accept-language-parse-tools

Parses `Accept-Language` headers into a sorted, weight-normalized list of locale tags.

```js
import { parseAcceptLanguage } from "http-accept-language-parse-tools";

parseAcceptLanguage("en-US,en;q=0.9,fr;q=0.8");
// => [
//   { tag: "en-us", weight: 1 },
//   { tag: "en", weight: 0.9 },
//   { tag: "fr", weight: 0.8 },
// ]
```

The package exports two names: `parseAcceptLanguage(header)` and `formatLocale(tag)`.

## Why this exists

Most `Accept-Language` helpers either return raw strings or throw on the first
malformed entry. Real headers are messy: they contain stray whitespace, duplicated
tags, invalid qvalues, and parameters the grammar does not allow. This library
makes one decision and sticks to it: an entry that does not match the grammar is
dropped, and the remaining entries are normalized and sorted deterministically.
That means a caller always gets a usable list rather than an exception, at the cost
of silently ignoring garbage instead of reporting it.

## The awkward edge

A wildcard `*` is kept as a literal tag with its weight, not expanded. If your
application treats `*` as "any language", you must handle that entry yourself.
The library does not guess which locale you meant.

Duplicate tags are collapsed and the highest weight wins, matching how HTTP
header fields are combined. Sorting is by weight descending, then by original
position ascending, so equal-weight entries keep the order they appeared in.

## Performance

The window keeps a bounded buffer, so `push` is constant time and memory does not
grow with the length of the stream. `peak` and `trough` are linear in the window
size, which is the trade that keeps `push` cheap.

