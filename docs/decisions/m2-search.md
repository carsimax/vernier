# Decision: memory search (M2.2)

> **Superseded 2026-12-08 ([M5.1](./m5-memory.md)).** Claude Code's native auto memory beat Vernier's memory in a four-arm comparison, so the `mem_*` tools, the store, the `memory-protocol` skill and the core's Memory section were removed. This record is kept as history.

Status: accepted (2026-12-07). Measured on Claude Code 2.1.339 (macOS arm64, a build without JIT, so the slow case).

## Question

How does `mem_search` find observations? Engram uses SQLite FTS5. Vernier has no SQLite and no packages, so the tokenizer, the inverted index and the ranking are mod JavaScript. The roadmap target is a search over 10,000 observations in under 300 ms.

## Measured first

A probe plugin loaded 10,000 synthetic observations into the M2.1 store: mixed Spanish and English, 6-word titles, 120-word contents, 50,000 distinct terms, 11 MB in 4 shards. One `tool.run` call:

| Step | Wall time |
|---|---|
| Read and parse the shards | 35 ms |
| Tokenize everything and build the index | **810 ms** |
| One BM25 query on the built index | 10 ms |
| Parse the same index serialized as JSON (5 MB) | 10 ms |

Building the index at query time misses the target by almost three times. Parsing a saved index costs about as much as the query. So the index is persisted, and tokenizing happens when data is written to shards, not when it is read.

## Tokenizer

`tokenize(text)` in `hooks/lib/memory/search.js`:

1. **Accents.** NFD, then combining marks dropped: `Migración` and `migracion` are one term.
2. **Words.** Runs of letters and digits; punctuation, `_` and `-` split. `topic_key` gives `topic` and `key`.
3. **Identifiers.** A camelCase word gives the whole word and its parts: `authMiddleware` gives `authmiddleware`, `auth` and `middleware`, so either query finds it.
4. **Case.** Lowercased.
5. **Stopwords.** A short list of Spanish and English function words (`de`, `la`, `que`, `the`, `of`, …). Negations (`no`, `not`, `sin`, `without`) stay, because they change what a technical note means.
6. **One-letter words** are dropped, except digits.
7. **Plurals.** `-ies` becomes `-y`; then a final `-s` goes (not after `ss`, `us`, `is`); then a final `-e` goes. Only words longer than 4 letters change. The same rule runs on documents and queries, so `decisiones`/`decisión`, `errores`/`error`, `files`/`file`, `classes`/`class` and `dependencies`/`dependency` each meet on one term, while `status`, `process` and `analysis` are left alone.

This is a plural fold, not a stemmer. Verb forms (`retry`/`retrying`, `reintentar`/`reintento`) do not meet, and there is no translation: an English query does not find a Spanish note unless they share a word. FTS5's default tokenizer (`unicode61`) does no stemming either; whether Engram turns on FTS5's English-only `porter` tokenizer is unverified. A real stemmer would be a larger, language-specific rule set; it can be added later behind the same `tokenize`.

## Ranking

BM25 with `k1 = 1.2`, `b = 0.75`, and `idf = ln(1 + (N − df + 0.5) / (df + 0.5))`, which never goes negative. A term in the title, `topic_key` or `type` counts as 3 content terms, so a note titled with the query outranks one that mentions it in passing. An observation with at least one query term matches. FTS5 by default requires every term; OR suits short notes better, since a query word the note lacks should lower its rank, not hide it. Ties go to the most recently updated, then to id, so results are stable. Filters (`type`, `scope`, `session_id`, …) are field equality applied after scoring. Only observations are indexed; sessions are not.

## Index layout: one segment per shard

```
projects/<key>/
  shards/g<gen>-<run>-<n>.jsonl
  index/g<gen>-<run>-<n>.json   # { format, docs: [[id, opId, len]], postings: [[term, [doc, tf, …]]] }
```

- **Written by compaction.** For each shard it writes, compaction builds the segment from the same operations and writes it beside, tmp + rename, before the manifest's compare-and-set. A losing compaction removes its segments with its shards. Cleanup removes old-generation segments by the same rule as shards.
- **A doc stands for an operation, not an entity.** Each doc carries the `opId` it was built from. At query time a doc counts only while that operation is still the winner for its id and is not superseded through `topic_key`. An update, a delete or a superseding save that sits in the log therefore hides the stale doc at once, without rewriting the segment.
- **Exact statistics.** `N`, `df` and the average length are computed over live docs only, at query time, while the postings of the query terms are read anyway. Scores equal those of an index built from scratch, which a test checks.
- **The rest is indexed in memory.** Live observations no segment covers, that is the log (at most about 64 operations between compactions) and any shard whose segment is missing, unreadable or was not written, are tokenized at query time.
- **Size.** A segment is about half the size of its shard (1.5 MB for a 3 MiB shard here). A segment over the 3 MiB limit is not written; that shard is then indexed in memory on each search, slower but correct.

"Rebuilt incrementally" in the roadmap thus means: segments change only when compaction rewrites the shards, and everything written since is indexed on the fly. Compaction rewrites every shard and segment of the project. Reusing unchanged segments across generations is possible later if compaction cost matters; at 10,000 observations it does not.

## Crash safety

A segment is a cache of its shard. A crash between writing a shard and its segment, or a segment lost to a concurrent cleanup, only makes that shard fall back to in-memory indexing. The fold in M2.1 is untouched, and results never depend on whether a segment exists.

## Measured with the real code

The same probe, now calling `store.compact` and `store.search` from `store.js` and `search.js` as committed, over the 10,000 observations plus one observation in the log:

| Operation | Wall | Hook CPU (`next.budget`) |
|---|---|---|
| Compaction (4 shards and 4 segments written) | 1,012 ms | 853 ms |
| Search, 5-word Spanish query | 67 ms | 48 ms |
| Search, one rare term (found the log entry) | 48 ms | 33 ms |
| Search, camelCase and accented query | 61 ms | 44 ms |

Search sits at about a fifth of the 300 ms target. Compaction costs under 1 s of CPU, well inside the 10 s budget, so it can still run at `session.start`. The top results equal those of the in-memory index built in the first probe.

## Code and tests

- `hooks/lib/memory/search.js`: `stem`, `tokenize`, `docTerms`, `segment`, `serializeSegment`, `parseSegment`, `rank`.
- `hooks/lib/memory/store.js`: compaction writes segments (`groupShards` keeps each shard's operations); `MemoryStore.search(query, { limit, filter })`.
- `tests/fake-fs.ts`: the in-memory `$.fs`, now shared by both memory test files.
- `tests/memory-search.test.ts`:
  - the tokenizer: accents, plurals in both languages, words left alone, stopwords and negations, identifiers, numbers;
  - ranking: accent-blind matching, title weight, rare terms, filters and limit, no match, sessions not indexed, scores split over segments equal to one segment, stale docs out of results and statistics, a doc in two segments counted once, tie order, serialization;
  - the store: one segment per shard; compacted and logged observations found alike; an update, a delete and a topic supersede after compaction show at once; results with and without segments equal; a missing or corrupt segment; an oversized segment not written; old segments removed; the losing compaction's segments removed; a crash before each of the 24 mutations a compaction makes leaves search correct.
- **Mutations.** Ten were seeded. Nine fail a test: `df` counting stale docs, no dedupe across segments, no recency tie-break, the plural guard dropped, title weight 1 (caught after a test was added for it), liveness ignored when marking segments as covered, the losing compaction keeping its segments, no segment cleanup, and no size limit. The tenth, indexing superseded observations from the log, is equivalent: `resolve` already drops them, so only work is wasted.
