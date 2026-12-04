# Changelog

All notable changes to `@courtmesh/mcp-server` are documented here.

## 0.8.5

### Fixed

- Compact screen rows (single and batch) keep `lastListedOn`. Supreme Court order rows give the day the matter
  was last listed only there, and a pending case whose hearing day had already passed when the court was read
  now carries that day there instead of `nextHearingDate`. Before, those rows showed no date at all.

### Changed

- The screen description says what `lastListedOn` means and that `statusOutdated` also reads it; the `detail`
  description lists it among the kept fields.

## 0.8.4

### Fixed

- While an answer for a screen still shows court reads waiting (queued or running), the same screen sent again
  reaches the API and shows what came back; it is replayed from the cache only once an answer shows nothing
  waiting. Before, a repeat after a free follow-up, or after reads that were already running, replayed the old
  answer.

### Changed

- The description says the repeat is free while the reads are under way and once more after they finish.

## 0.8.3

### Changed

- The screen description: the follow-up screen after a court read is free once within 24 hours (was one hour).

## 0.8.2

### Fixed

- A repeat of one person's screen is replayed from the stored answer unless that same request started court
  reads and was charged. Before, court reads started by any screen in the session changed the key of every
  other repeat, so a repeat could be sent again and charged.

### Changed

- The screen description: the list is narrowed when more than 20 cases name the person as written; cases from
  the address district come first; `nameSplitRows` are not matches; court reads can take a while.

## 0.8.1

### Changed

- One screen now carries the best answer by default. Cases found only under another spelling come back in full
  (`leads` defaults to `full`; a screen that returns one is charged as a match). A list of more than 20 cases is
  narrowed to the address district, else state (`scope` defaults to `auto`; `all` lists every case). The court is
  asked for up to 10 of the district cases on every screen (`courtCheck` defaults to true, included in the price).
- The screen description says so, and tells an assistant to report how many cases were found elsewhere.

## 0.8.0

### Added

- `leads` on `screen_party_litigation`: `full` returns cases found only under another spelling as full rows
  (title, status, dates, link). They stay leads and are never confirmed. A screen that shows full lead rows is
  charged as a match; the default (`brief`) is unchanged.
- `scope` on `screen_party_litigation`: `district` or `state` lists only the cases from the place given, and the
  answer's `scope` block counts the cases found elsewhere.

### Changed

- Court reads started with `courtCheck` are included in the price of the screen. The same screen sent again within
  an hour is free once (`meta.followUp` is `free`), so a refreshed status no longer costs two screens.
- The screen description explains the three points above.

## 0.7.3

### Fixed

- After a court read is started in a session (a screen with `courtCheck`, or `refresh_cases_batch`), the next
  screen with the same arguments is sent to the API again. Before, it replayed the answer stored before the
  court was read, so the updated status never showed.

## 0.7.2

Update to this version to see everything a screen returns. Earlier versions drop the fields below from the
default (compact) output, so an assistant reads an old status as current and a lead without the name it found.

### Added

- Compact screen matches keep `statusOutdated` (a pending case whose next hearing date has passed), `matchedName`
  (the name as the record spells it, on a case found under another spelling) and `compact` (a short row).
- `courtCheck` on `screen_party_litigation`: asks the court for its own case page of up to 10 district matches not
  yet read, or whose pending status is outdated. 1 credit per read started.
- `view` on `screen_party_litigation`: `compact` keeps full rows for the cases in the person's place and short rows
  for the rest. Every case is still listed, in the same order, at the same price.

### Changed

- The screen description explains `statusOutdated`, `summary.outdatedStatusCount` and `statusNote`, the `people`
  groups on a common-name list, and the `summary.note` that says a list is not complete.

## 0.7.1

### Added

- Compact screen matches keep the case fields a background check needs: filed number, registration date, stage,
  next hearing date, district, establishment, the court link and `statusAsOf` (the day the status was read).
- Compact screen matches keep `matchedBy` and `spellingNote`, so a case found only under another spelling of the
  name reads as a lead to check, not as a confirmed match.
- Every API call sends `User-Agent: courtmesh-mcp/<version>`, so an account's access audit can show a call as
  made through the MCP connector. It is a display hint only; access is decided by the key.
- `fatherName` and `address.district` on `screen_party_litigation`, `bulk_screen_party_litigation` items and
  `build_party_profile`. For a person, every match carries `identity.verdict` (confirmed, likely, possible) with
  `identity.checks` quoting the court record. A case is confirmed when the court record names the person,
  states that father, and the case is in that district and state (a High Court case, that state). Cases the record shows
  belong to someone else are listed in `excluded`; `toVerify` lists district CNRs a court refresh could settle.
- `detail` on `screen_party_litigation` and `screen_party_litigation_batch`: `compact` (default) keeps each match's
  case, court, status, identity, acts, FIR and link and leaves out the per match scoring evidence; `full` returns the
  API response unchanged.

### Changed

- The screen tool descriptions no longer say a screen covers every record. They explain `exhaustive`,
  `otherSpellingsChecked` and `searchesSkipped`, and what an empty result means when they are false.
- The screen, batch and profile descriptions start with how to read a person screen: the identity verdicts,
  `excluded` with its reason, `extraMiddle`, `toVerify`, `identityInputs`, `addressCourts`, `summary.note` and
  `warnings`. `limit` is described as the number of candidates retrieved, not a cap on matches.
- Calling `screen_party_litigation_batch` again after some items did not finish now sends only those items again
  and merges them into the result, instead of replaying the failure.

## 0.7.0

### Added

- `list_cases_by_fir` (`GET /firs/{key}/cases`): every case, in any court, that cites one FIR, from a
  `courtRecordFir[].firKey` on a case or a party profile. `purpose` is required (bgv, kyc or due_diligence);
  1 credit per page. The key is checked against the API's own pattern before any request, so a guessed or
  reformatted key fails at once. An empty list is reported as not proof that no other case cites the FIR.
  46 tools in total.
- `purpose` on `get_case`: bgv, kyc or due_diligence show FIR details on criminal cases and `linkedCases`.

### Changed

- A 402 `API_KEY_CREDIT_LIMIT_REACHED` (the key's own credit limit set by the account owner) is reported as
  such. It used to read as "Insufficient credits, buy a credit pack", which does not lift a key's limit.
- `build_party_profile` and `get_party_profile` describe full mode as the API now runs it: court refreshes,
  with retries, take at most 3 minutes (was "up to 25 minutes"); a disposed case is not read again
  (`courtRefresh.status: "not_needed"`, no charge); each case states what it got in `courtRefresh.status`
  and `analysis.status`.

## 0.6.0

### Added

- Nine tools for the Acts and sections API: `search_acts`, `resolve_act`, `get_act`, `get_act_history`,
  `list_act_sections`, `get_section`, `search_sections`, `lookup_section` and
  `list_section_citing_cases`. They need an API key with the `legislation` scope and
  each costs 1 credit when something is returned.
- Act and section slugs are checked against `^[a-z0-9][a-z0-9-]*$` before any request is sent, so a
  malformed id fails at once.
- Error guidance for `ACT_NOT_FOUND`, `SECTION_NOT_FOUND`, `UPSTREAM_UNAVAILABLE` and `UPSTREAM_TIMEOUT`.
- Results state when nothing was returned and nothing was charged. An empty citing judgments list is
  returned with a note that it does not mean no judgment applied the provision. A citing page can be short
  or empty while more pages remain; the result then says to follow the cursor.
- Search, resolve, lookup and citing list tools mention their lower per minute limit (429 above it).
- Five tools: `list_case_orders`, `get_order_text`, `refresh_case_by_cnr`, `get_case_refresh_state` and
  `refresh_cases_batch`. `get_order_text` returns long documents in parts, and marks
  the result as third party content.
- `include` on `get_case` and `lookup_case_by_cnr`: hearing history and advocates, at no extra charge.
- Four cause list tools: `list_cause_listings`, `list_matter_cause_listings`, `get_court_cause_list` and `check_cause_list_for_cnrs`. They need the `causelist` API key scope and an account with cause lists enabled.
- `check_cause_list_for_cnrs` checks 1 to 100 watched CNRs against stored lists for at most 7 days: 1 credit per CNR with status `listed` or `no_entry_found`, free for `list_not_read`, `cannot_check` and `not_watched`. The description and results state that `no_entry_found` does not prove a case is not listed. It sends an `Idempotency-Key` that includes a 5 minute time bucket and the default dates resolved in India time, so a retry inside the bucket replays and a later call reads the lists again; a replayed result states the dates it covers and that it may be out of date, and `fresh` reads again. The result gives `from` and `to`, the `reason` values and the District Court `list_not_read` note are documented, an invalid CNR and a check over 100 CNRs or over 300 CNRs times dates are rejected before any request, and the late 402 and the 503 `SETTLEMENT_UNCONFIRMED` (charge outcome unknown, do not retry, check the balance) are documented; the pair limit counts distinct CNRs.
- Matter ids, court keys, dates and CNR counts are validated before any request is sent.
- Results from the cause list tools carry `_meta.provenance.untrusted_content`; the tools are annotated read only and not idempotent (each call is charged); a court list page served from the session reports `creditsCharged` 0 and `servedFromSession`; a response body that stalls hits the deadline; a cancelled call also stops a 429 back-off wait; a cancelled call aborts the request to the API; oversized results are paged by rows or compacted with counts rather than cut silently.
- Error guidance for `UPSTREAM_UNAVAILABLE`, `CAUSE_LISTS_NOT_ENABLED`, `MATTER_NOT_FOUND` and `COURT_LIST_NOT_FOUND`.
- Two party profile tools: `build_party_profile` (`POST /party/profile`) and `get_party_profile`
  (`GET /party/profile/{requestId}`), 45 tools in total. `mode` is required on `build_party_profile`, and its
  description states the cost as the API documents it: every profile costs at least 100 credits, even when no case
  is found; a quick profile never costs more than 304 credits; a full profile is charged as each stage finishes, up
  to `maxCredits` (100 to 5000, default 1000). It sends a session scoped `Idempotency-Key` like
  `screen_party_litigation`, so an identical retry replays without a new charge (and in full mode returns the same
  `requestId`), and `fresh` forces a new request. Names are normalised to NFKC and control characters are refused;
  a malformed `requestId`, `maxCredits` with quick mode, a repeated `include` value and an impossible date are
  rejected before any request. Profiles are marked `_meta.provenance.untrusted_content`; an oversized profile is
  compacted with counts and ids instead of being cut. The completion webhook is not exposed.
- `DELETE /audit` is deliberately not a tool; it is available in the SDKs only (see the README).
- New API 1.8.0 response fields are passed through: `bench`, `courtRecordActs`, `courtRecordFir`, `sameMatter`,
  `withheld`, `unavailableReason`, `ordersTextWithheld` and `withheldReason` already reach the model inside `data`,
  and tool descriptions now name them; top level fields other than `data`, `meta` and `pagination` (such as
  `cnrLookup` on a CNR search) are no longer dropped.
- Error guidance for `PARTY_PROFILE_FULL_UNAVAILABLE`, `PARTY_PROFILE_TOO_MANY_ACTIVE`,
  `DISTINCT_NAMES_LIMIT_REACHED`, `PARTY_SCREEN_SEARCH_DEGRADED`, `ACCOUNT_STANDING_UNAVAILABLE`,
  `ENTITLEMENT_UNAVAILABLE`, `API_NOT_AVAILABLE_ON_TRIAL`, `API_ENTERPRISE_ONLY`, `IDEMPOTENCY_IN_PROGRESS` and
  `IDEMPOTENCY_KEY_REUSED`. A 429 now shows its `code`, as the 403 and 404 results already did.

## 0.5.0

### Added

- Seven tools for CNR lookup and case monitoring: `lookup_case_by_cnr`, `create_watchlist`,
  `list_watchlists`, `add_cases_to_watchlist`, `remove_case_from_watchlist`, `list_watchlist_cases`
  and `get_case_changes` (25 tools in total). CNRs are tidied client side (case, spaces, hyphens,
  a leading `CNR:` label) before they are sent.
- `DELETE` and `PATCH` support in the HTTP client.
- Error guidance for `INVALID_CNR`, `WATCHLIST_NOT_FOUND`, `WATCH_CAP_EXCEEDED` and
  `WATCHLIST_LIMIT_REACHED`.

### Changed

- `lookup_case_by_cnr` with `fetch: true`: the starting call returns `pending` and is free, the call that returns the record is the one 1 credit charge; `requestId` is opaque and is not used with `get_case_timeline`.
- Tool descriptions state the daily limit on adding unknown CNRs, that a Supreme Court CNR we do not hold is not found at once, and `ITEM_NOT_FOUND`.
- `request_case_timeline` with `refresh: true` is documented at 1 credit (it was 20).
- A 400 whose body has a `code` but no `error` text is no longer reported as a page size problem
  unless the code is `PAGE_LIMIT_EXCEEDED` or `PAGINATION_DEPTH_EXCEEDED`.
- Webhook management is intentionally not exposed as tools (see the README).
- Tool descriptions cover the final server behaviour: the `unavailable` item status (taken down cases, case fields null, no events), the daily add allowance per account (Free 50, Pay As You Go 5,000, Scale 50,000, Enterprise 500,000) alongside the daily limit on unknown CNRs, the 24 hour cooldown after the court has nothing for a CNR (`fetch: true` then answers 404 straight away), `case.tracking_started` arriving after the first fresh check, the newest-20 and 7 day burst rules, opaque cursors and `YYYY-MM-DD` dates.
- `list_watchlist_cases` accepts `status: "unavailable"`.
- A 404 `CASE_NOT_FOUND` from a CNR lookup now tells the model not to keep retrying `fetch`.

## 0.4.4

### Fixed

- Single record lookups by id (`get_case`, `get_case_analysis`, `find_related_cases`,
  `get_case_pdf_url`) now time out after 30 seconds (`COURTMESH_LOOKUP_TIMEOUT_MS`) instead of 120,
  so an unknown id no longer leaves the chat apparently frozen for two minutes. The underlying
  API now answers 404 for an unknown id.

## 0.4.2

### Fixed

- **Idempotency keys are now scoped per session.** `computeIdempotencyKey`
  (`src/tools.ts`) used to derive the `Idempotency-Key` header from the tool
  name and arguments alone, so two unrelated callers who happened to send
  byte identical arguments within the server's 24 hour idempotency window
  would silently replay each other's cached result, with no signal beyond
  the ordinary "Replayed: ..." note. A `sessionSalt` is now mixed into every
  key: over stdio it is a random value generated once per process
  (`runStdio` in `src/index.ts`); over Streamable HTTP it is the
  `Mcp-Session-Id` assigned to that session at initialize, generated up
  front so it can double as the salt and threaded through the per session
  `McpServer` via `ToolServerOptions.sessionSalt`. Retries within one
  session still replay, which is the point.
- Added an optional `fresh` boolean argument to the five POST-backed tools
  (`analyze_case`, `analyze_consolidated_case`, `request_case_timeline`,
  `screen_party_litigation`, `screen_party_litigation_batch`). Setting it
  true mixes a random nonce into the Idempotency-Key so that call is always
  treated as new and charged accordingly, bypassing the replay cache for
  that one call; the flag itself is never sent to the CourtMesh API. Each
  tool's description now also states plainly that a repeat with the same
  arguments in the same session replays without a second charge.
- **CORS on the hosted HTTP transport.** `/mcp` and `/health` used to answer
  an `OPTIONS` preflight with the catch-all JSON-RPC 404 and no CORS
  headers, so a browser based MCP client could never complete its preflight.
  `src/index.ts` now answers `OPTIONS` on both routes directly with 204, and
  every response on both routes carries `Access-Control-Allow-Origin: *`,
  `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers` (including
  `Authorization`, `Content-Type`, `Mcp-Session-Id`, `Mcp-Protocol-Version`)
  and `Access-Control-Expose-Headers: Mcp-Session-Id`. Origin `*` is fine
  here because authentication is a bearer API key, never a cookie or other
  ambient browser credential.
- `test/e2e/openapi.json` regenerated from the live
  `https://research.courtmesh.ai/api/v1/prod/openapi.json` (spec `1.1.0` / 14
  paths -> `1.2.0` / 20 paths: adds `/audit`, `/me`, `/party/screen/batch`,
  `/reference/case-types`, `/reference/courts`, `/usage`). This file is a
  reference artifact for keeping `test/e2e/mock-api.mjs` in sync with the
  real API shape; it is not loaded by the test suite, so the e2e suite
  passes unchanged (77 tests).
- `test/e2e/dump-openapi.mjs` takes the source module path and the
  output path as CLI arguments, the output defaulting to
  `test/e2e/openapi.json`.
- README's hosted HTTP mode section no longer hedges
  `https://mcp.courtmesh.ai` as "once this server is deployed": it is live,
  and the section now shows both the `Authorization: Bearer` header form
  (preferred) and the `?token=` query parameter form.
- `package.json`'s `repository` and newly added `bugs` fields now point at
  the real GitHub org, `thinkscoop-technologies`, not `courtmesh`; `homepage`
  now points at that same repository.

### Added

- `.github/workflows/publish.yml`: on a pushed `v*` tag, runs `npm ci`, the
  unit and e2e test suites, `npm run build`, then `npm publish --access
  public --provenance` using the `NPM_TOKEN` secret. Not run as part of this
  change; see `release.md` for the manual steps to cut a release.
- `release.md`: the exact human steps for a release (`npm login` once,
  `npm version patch`, `git push --follow-tags`).

## 0.4.1

Three fixes, all in the shared client/tool plumbing rather than any single
endpoint.

### Fixed

- `client.ts`'s `describeGenericError` (the 500/502/503/408 error path) used
  to surface only `body.error`, dropping `body.code` and `body.message` even
  when the API sent them; unlike `describeForbiddenError` and
  `describeNotFoundError`, which already surfaced `code`. A `get_court_coverage`
  503 with `code: "COVERAGE_NOT_READY"` now reads `CourtMesh API returned
  status 503. Code: COVERAGE_NOT_READY. Error: ...`, and any other 5xx/408
  carrying a machine readable `code` is handled the same way.
- `analyze_case`, `analyze_consolidated_case`, `request_case_timeline`,
  `screen_party_litigation` and `screen_party_litigation_batch` now surface an
  explicit replay signal. `client.ts`'s `request()` reads the
  `Idempotency-Replayed` response header and sets `replayed: true/false` on
  the parsed body; when true, the tool result text now starts with the line
  `Replayed: identical request served from the 24 hour idempotency cache, no
  credits charged.`, before this the only (undocumented) tell was
  `screen_party_litigation`'s `query.name`/`query.aliases` coming back as
  redaction placeholders instead of their literal values.
- `search_indian_court_cases`: the live `/search/cases` response returns
  `mongoId` on each hit, not `id`, even though every other tool here
  (`get_case`, `find_related_cases`, `get_case_pdf_url`, and especially
  `request_case_timeline`) documents passing in "the id field from search
  results". Hits missing `id` now get it backfilled from `mongoId`
  (`backfillSearchHitIds` in `src/tools.ts`); `mongoId` is left in place
  alongside it, and a hit that already has its own `id` is untouched, so this
  keeps working once the server starts adding `id` itself.
- `test/e2e/mock-api.mjs`: `scenario503Body` now carries `code:
  "COVERAGE_NOT_READY"` (matching the real API body), `/search/cases` hits now carry `mongoId` instead of `id`
  (matching the real response), and a new `Idempotency-Key` replay simulation
  (an in-memory `idempotencyStore` plus a `captureResponse` helper) replays
  the first stored 2xx response with `Idempotency-Replayed: true` for a
  repeated key, so the replay path is actually exercised end to end.

## 0.4.0

Adds 4 new tools (18 total) for the API's account-introspection,
public reference and party-screen-batch endpoints, plus the `Idempotency-Key`
contract being rolled out across the job/charge-triggering POST endpoints.

### Added

- `get_api_usage`: `GET /usage`, this key's tier, wallet balance, per period
  limits and per endpoint call volume for the current Asia/Kolkata calendar
  month. No arguments. Unmetered.
- `list_reference_courts`: `GET /reference/courts`, the court taxonomy
  accepted by `court` filters elsewhere in this API. No arguments, no API
  key required.
- `list_reference_case_types`: `GET /reference/case-types`, every `caseType`
  value accepted elsewhere in this API. No arguments, no API key required.
- `screen_party_litigation_batch`: `POST /party/screen/batch`, screens 1 to
  25 names in one call, the same DPDP-guided litigation check as
  `screen_party_litigation` run once per item; each item independently
  priced and independently able to fail (`ok`/`error` per result entry)
  without failing the rest of the batch. Not available on the Free tier. No
  `adjudicate` option in this batch form.
- `analyze_case`, `analyze_consolidated_case`, `request_case_timeline`,
  `screen_party_litigation` and `screen_party_litigation_batch` now send an
  `Idempotency-Key` header automatically: a SHA-256 hash of the tool name
  plus its exact arguments (`computeIdempotencyKey` in `src/tools.ts`, with
  a stable, recursively key-sorted JSON serialization so argument order
  never changes the hash). A model that retries one of these calls with
  identical arguments is recognised server side as a replay and gets the
  stored response back instead of a second charge or a second job run.
  Documented in each affected tool's description; no new argument or
  configuration needed.
- Every error message now falls back to the `X-Request-Id` response header
  when the error body itself carries no `requestId` field, so a caller
  reporting a problem to CourtMesh support always has a request id to
  quote.
- `test/e2e/mock-api.mjs`: added `GET /usage`, `GET /reference/courts`,
  `GET /reference/case-types` and `POST /party/screen/batch` routes; the two
  reference routes need no API key, matching the real API.

## 0.3.0

Aligned the server with the current CourtMesh public API contract and closed several
stale or incomplete tool descriptions.

### Added

- `search_indian_court_cases`: new `cursor` input, the opaque signed pagination cursor. Documented
  it as the current mechanism, with the raw `searchAfter` array kept as a legacy
  option. `limit` now documents the Free tier's 20 result page
  size cap and the `PAGE_LIMIT_EXCEEDED` / `PAGINATION_DEPTH_EXCEEDED` 400 codes.
- `semantic_search_cases`: exposed the real top level filters the API accepts (`court`, `year`,
  `caseType`, `judgeName` and its aliases `judges`/`judge` as a single value, `caseNumber` as
  digits only, `fromDate`, `toDate`), mapped onto the AI search's filter keys and echoed back in
  `meta.appliedFilters`, alongside the existing nested `filters` object.
- `request_case_timeline`: new `refresh` boolean input. Default false is a stored read (1 credit,
  `meta.liveFetch: false`); `refresh: true` forces a live court fetch (20 credits, PAYG tier or
  above, HTTP 403 `LIVE_FETCH_NOT_ALLOWED` on Free, HTTP 429 `LIVE_FETCH_LIMIT_REACHED` once the
  tier's daily cap is exhausted). Timeout raised to 240 seconds for the live path.
- `analyze_case`: new `allowRemoteFetch` boolean input. Required before the server will fetch a
  case's source document from a remote court host; without it, a case needing a remote fetch
  returns HTTP 403 `REMOTE_FETCH_NOT_ALLOWED`. Adds a 20 credit surcharge on top of the base 100
  when a remote fetch actually happens.
- `get_case_pdf_url`: documented the two distinct 404s, `CASE_NOT_FOUND` (no such case) versus
  `PDF_NOT_STORED` (case exists, no stored document, with a `hint` pointing at
  `request_case_timeline` with `refresh: true`).
- `client.ts`: a single bounded retry for idempotent GET calls that fail with a `RATE_LIMITED` 429,
  honouring the response's `Retry-After` header (or the body's `retryAfter`), capped at 60 seconds.
  POST is never retried. Error messages now surface `requestId` from an error body when present.
  Per code guidance text added for `REMOTE_FETCH_NOT_ALLOWED`, `LIVE_FETCH_NOT_ALLOWED`,
  `SEMANTIC_NOT_ALLOWED`, `DISTINCT_CASES_LIMIT_REACHED`, `TOO_MANY_KEYS_FROM_IP`,
  `CURSOR_INVALID`, `PAGE_LIMIT_EXCEEDED` and `PAGINATION_DEPTH_EXCEEDED`.

### Changed

- `screen_party_litigation`: `limit` now caps at 100 (`.max(100)`), `displayThreshold` is bounded
  to `.min(0).max(1)`, `knownPersons` caps at 10 entries, and `court` accepts a single court name
  string or a one element array (a second court is rejected with a 400 instead of silently used).
  Description rewritten to state that Free tier `adjudicate: true` is a hard HTTP 403
  `API_TIER_NOT_ALLOWED` block, not a silent no-op; that the response's top level `notice` field
  (there is no `coverage.note`) carries the case removal policy text; the full verdict rules
  (`since` always forces `inconclusive`; a withheld record with nothing else surviving forces
  `inconclusive`; `matchCount` can read 0 while `verdict` still reads `matches_found` when
  `displayThreshold` hides everything); and that the 80 credit adjudicate surcharge is billed only
  when `adjudicationsRun > 0`. Also notes the Free tier has no `semantic_search_cases` access
  (403 `SEMANTIC_NOT_ALLOWED`) and no live timeline fetches.
- `client.ts`: `LONG_TIMEOUT_MS` default raised from 600s to 630s, so the client's own timeout does
  not race the server's. Fixed `CURSOR_INVALID` (a 400 body
  with no `error` field) being misreported as the unrelated tier page size cap shape.

### Removed

- Deleted stale caveats that no longer match the server: `semantic_search_cases` no longer claims
  its top level filter fields are silently ignored (they are now real filters, see Added above),
  and the README no longer describes `POST /search/cases/semantic` as flushing an HTTP 200 before
  finishing work (that early-flush behaviour was removed server side; a failure now arrives with
  its real status code).

## 0.2.0 and earlier

See git history.
