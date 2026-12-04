/**
 * Tests for the party screen output shaping (src/party-screen.ts) and the batch rerun of items whose
 * search did not finish. A real McpServer and SDK Client over an in-memory transport, pointed at a
 * recording loopback API. Nothing leaves loopback.
 *
 * Run: npm test   (build first, this drives dist/)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { registerCourtMeshTools } from '../dist/tools.js';
const SALT = 'test-session';

async function startApi(respond) {
  const calls = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', async () => {
      const call = { method: req.method, url: req.url, headers: req.headers, body: raw ? JSON.parse(raw) : undefined, closed: false };
      res.on('close', () => { if (!res.writableEnded) call.closed = true; });
      calls.push(call);
      const { status, body, delayMs, headers = {} } = await respond(call);
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      if (res.destroyed) return;
      res.writeHead(status, { 'content-type': 'application/json', ...headers });
      res.end(body === undefined ? '' : JSON.stringify(body));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { calls, baseUrl: `http://127.0.0.1:${port}/api/v1/prod/`, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }) };
}

async function connect(baseUrl) {
  const server = new McpServer({ name: 'test', version: '0.0.0' });
  registerCourtMeshTools(server, { baseUrl, apiKey: 'cm-' + 'a'.repeat(32) + '-abcd', sessionSalt: SALT });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return { client, close: () => client.close() };
}

async function withApi(respond, fn) {
  const api = await startApi(respond);
  const { client, close } = await connect(api.baseUrl);
  try {
    await fn({ api, client });
  } finally {
    await close();
    await api.close();
  }
}

const text = (result) => result.content[0].text;
const json = (result) => JSON.parse(text(result).slice(text(result).indexOf('{')));
const ok = (data, extra = {}) => ({ status: 200, body: { success: true, data, ...extra } });

const match = (n, extra = {}) => ({
  caseId: String(n).padStart(24, '0'),
  title: `STATE vs RAVI EXAMPLEKAR ${n}`,
  court: 'District Court of Example',
  cnr: 'ZZAB010000012024',
  caseType: 'Criminal Case',
  partyRole: 'respondent',
  petitioners: ['STATE'],
  respondents: ['RAVI EXAMPLEKAR'],
  summary: '',
  casePageUrl: 'https://example.invalid/case/1',
  confidence: { band: 'possible', score: 0.7, calibrated: 0.7, engine: 'rules' },
  evidence: { signals: [{ name: 'name-similarity', status: 'matched', weight: 'moderate', evidence: 'x'.repeat(200) }], strategies: ['original'] },
  rationale: 'Scored on name similarity plus the supporting evidence listed.',
  status: 'disposed',
  identity: { verdict: 'possible', checks: [{ field: 'name', status: 'matched', evidence: 'RAVI EXAMPLEKAR' }], toConfirm: 'Give the father.' },
  ...extra,
});
const screen = (matches) => ({
  query: { name: 'Ravi Examplekar', aliases: [], entityType: 'person', purpose: 'bgv', limit: 40, adjudicate: false, displayThreshold: 0.6 },
  summary: { matchCount: matches.length, byBand: { confirmed: 0, probable: 0, possible: matches.length, unlikely: 0 }, highestBand: 'possible', verdict: matches.length ? 'matches_found' : 'no_matches_found', byVerdict: { confirmed: 0, likely: 0, possible: matches.length }, excludedCount: 1 },
  matches,
  relatedButUnverified: [],
  excluded: [{ caseId: 'e1', cnr: 'ZZAB010000022024', reason: 'the record names a different father', identity: { verdict: 'not_this_person', checks: [] } }],
  toVerify: [],
  addressCourts: { district: 'Example', inRecords: true, note: 'Our records include cases from the courts of Example district.' },
  coverage: { exhaustive: true, exhaustiveWithinFilters: true, planClamped: false, anyStrategyErrored: false, strategiesRun: ['original'], someRecordsWithheld: false },
  adjudicationsRun: 0,
  notice: 'notice text',
});
const ARGS = { name: 'Ravi Examplekar', entityType: 'person', purpose: 'bgv' };

test('a screen is compact by default: scoring detail dropped, identity, status, link and the rest kept', async () => {
  await withApi(async () => ok(screen([match(1, { courtRecordActs: [{ act: 'Example Act', sections: ['1'] }] })]), { meta: { creditsCharged: 100 } }), async ({ client }) => {
    const out = json(await client.callTool({ name: 'screen_party_litigation', arguments: ARGS }));
    const m = out.data.matches[0];
    assert.equal(m.evidence, undefined);
    assert.equal(m.rationale, undefined);
    assert.equal(m.petitioners, undefined);
    assert.equal(m.band, 'possible');
    assert.equal(m.status, 'disposed');
    assert.equal(m.identity.verdict, 'possible');
    assert.equal(m.casePageUrl, 'https://example.invalid/case/1');
    assert.deepEqual(m.courtRecordActs, [{ act: 'Example Act', sections: ['1'] }]);
    assert.equal(out.data.excluded[0].reason, 'the record names a different father');
    assert.equal(out.data.addressCourts.inRecords, true);
    assert.equal(out.data.notice, 'notice text');
    assert.equal(out.meta.creditsCharged, 100);
  });
});

test('detail full returns the API response unchanged and is never sent to the API', async () => {
  await withApi(async () => ok(screen([match(1)])), async ({ api, client }) => {
    const out = json(await client.callTool({ name: 'screen_party_litigation', arguments: { ...ARGS, detail: 'full' } }));
    assert.equal(out.data.matches[0].rationale, 'Scored on name similarity plus the supporting evidence listed.');
    assert.equal(api.calls[0].body.detail, undefined);
  });
});

test('compact output is much smaller on a 40 match screen', async () => {
  const many = Array.from({ length: 40 }, (_, i) => match(i));
  await withApi(async () => ok(screen(many)), async ({ client }) => {
    const compact = text(await client.callTool({ name: 'screen_party_litigation', arguments: ARGS }));
    const full = text(await client.callTool({ name: 'screen_party_litigation', arguments: { ...ARGS, detail: 'full' } }));
    assert.ok(compact.length < full.length * 0.6, `compact ${compact.length} vs full ${full.length}`);
  });
});

const ITEMS = [
  { clientRef: 'a', name: 'Ravi Examplekar' },
  { clientRef: 'b', name: 'Asha Examplekar' },
];
const failedItem = (index, clientRef, errorId) => ({ clientRef, index, ok: false, error: { code: 'PARTY_SCREEN_ITEM_FAILED', message: 'Case search could not finish for this item, so it was not charged. Send this item again.', errorId } });
const okItem = (index, clientRef) => ({ clientRef, index, ok: true, screen: screen([match(index)]) });

test('a replayed batch with unfinished items reruns only those items and merges them in place', async () => {
  await withApi(async (call) => {
    if (call.body.items.length === 2) {
      return { ...ok({ results: [okItem(0, 'a'), failedItem(1, 'b', 'err-1')], summary: { items: 2, matchesFound: 1, noMatches: 0, inconclusive: 0, errors: 1 } }, { meta: { creditsCharged: 0, replayed: true } }), headers: { 'idempotency-replayed': 'true' } };
    }
    return ok({ results: [okItem(0, 'b')], summary: { items: 1, matchesFound: 1, noMatches: 0, inconclusive: 0, errors: 0 } }, { meta: { creditsCharged: 100 } });
  }, async ({ api, client }) => {
    const res = await client.callTool({ name: 'screen_party_litigation_batch', arguments: { items: ITEMS, purpose: 'bgv', entityType: 'person' } });
    const out = json(res);
    assert.equal(api.calls.length, 2);
    assert.deepEqual(api.calls[1].body.items, [ITEMS[1]], 'only the unfinished item is sent again');
    assert.notEqual(api.calls[1].headers['idempotency-key'], api.calls[0].headers['idempotency-key']);
    assert.equal(out.data.results[1].ok, true);
    assert.equal(out.data.results[1].index, 1, 'the original index is kept');
    assert.equal(out.data.results[1].clientRef, 'b');
    assert.equal(out.data.summary.errors, 0);
    assert.equal(out.data.summary.matchesFound, 2);
    assert.equal(out.meta.creditsCharged, 100, 'what the rerun charged');
    assert.match(text(res), /screened again now/);
    assert.equal(out.data.results[0].screen.matches[0].evidence, undefined, 'compact as usual');
  });
});

test('a fresh batch with a failed item is not rerun by the client (the server already retried once)', async () => {
  await withApi(async () => ok({ results: [okItem(0, 'a'), failedItem(1, 'b', 'err-2')], summary: { items: 2, matchesFound: 1, noMatches: 0, inconclusive: 0, errors: 1 } }, { meta: { creditsCharged: 100 } }), async ({ api, client }) => {
    const out = json(await client.callTool({ name: 'screen_party_litigation_batch', arguments: { items: ITEMS, purpose: 'bgv', entityType: 'person' } }));
    assert.equal(api.calls.length, 1);
    assert.equal(out.data.results[1].ok, false);
  });
});

test('the tool descriptions explain addressCourts, excluded reasons and the identity verdicts', async () => {
  await withApi(async () => ok({}), async ({ client }) => {
    const { tools } = await client.listTools();
    for (const name of ['screen_party_litigation', 'screen_party_litigation_batch', 'build_party_profile']) {
      const d = tools.find((t) => t.name === name).description;
      assert.match(d, /addressCourts/, name);
      assert.match(d, /excluded/, name);
    }
    const single = tools.find((t) => t.name === 'screen_party_litigation');
    assert.match(single.description, /confirmed[\s\S]*likely[\s\S]*possible/);
    assert.ok(single.inputSchema.properties.detail, 'detail is offered');
    assert.doesNotMatch(tools.map((t) => t.description).join(' '), /[–—]/, 'no em or en dashes');
  });
});

test('a rerun that comes back replayed and still failed gets one more round under a new key', async () => {
  const keys = [];
  await withApi(async (call) => {
    keys.push(call.headers['idempotency-key']);
    const replayed = { headers: { 'idempotency-replayed': 'true' } };
    if (call.body.items.length === 2) {
      return { ...ok({ results: [okItem(0, 'a'), failedItem(1, 'b', 'err-1')], summary: {} }, { meta: { creditsCharged: 0 } }), ...replayed };
    }
    if (keys.length === 2) {
      // The first rerun is itself a replay of an earlier rerun that failed again.
      return { ...ok({ results: [failedItem(0, 'b', 'err-2')], summary: {} }, { meta: { creditsCharged: 0 } }), ...replayed };
    }
    return ok({ results: [okItem(0, 'b')], summary: {} }, { meta: { creditsCharged: 100 } });
  }, async ({ api, client }) => {
    const res = await client.callTool({ name: 'screen_party_litigation_batch', arguments: { items: ITEMS, purpose: 'bgv', entityType: 'person' } });
    const out = json(res);
    assert.equal(api.calls.length, 3);
    assert.notEqual(keys[2], keys[1], 'a new failure gets a new key');
    assert.equal(out.data.results[1].ok, true);
    assert.equal(out.data.results[1].clientRef, 'b');
    assert.equal(out.meta.creditsCharged, 100);
  });
});

test('a company match keeps its evidence in compact mode; a person keeps matchedFields only', async () => {
  const company = match(1, { identity: undefined, evidence: { matchedFields: ['identifier'], signals: [{ name: 'identifier', status: 'matched' }] } });
  await withApi(async () => ok(screen([company, match(2, { evidence: { matchedFields: ['title'], disambiguatorPresent: false, signals: [] } })])), async ({ client }) => {
    const out = json(await client.callTool({ name: 'screen_party_litigation', arguments: ARGS }));
    assert.deepEqual(out.data.matches[0].evidence.signals, [{ name: 'identifier', status: 'matched' }]);
    assert.deepEqual(out.data.matches[1].evidence, { matchedFields: ['title'], disambiguatorPresent: false });
  });
});

// A background-check client read "no_matches_found" from a search described as covering "the full case
// corpus" as a clean record, on names whose record existed under another spelling (30 Nov 2026).
test('screen tools never describe a screen as covering the full corpus, and say how to read an empty person screen', async () => {
  await withApi(() => ({ status: 200, body: {} }), async ({ client }) => {
    const { tools } = await client.listTools();
    for (const name of ['screen_party_litigation', 'screen_party_litigation_batch']) {
      const tool = tools.find((t) => t.name === name);
      assert.ok(tool, name);
      assert.doesNotMatch(tool.description, /full (case )?corpus|whole corpus/i, name);
      assert.match(tool.description, /otherSpellingsChecked/, `${name}: says how to read a person screen whose other spellings were not all searched`);
      assert.match(tool.description, /searchesSkipped/, `${name}: says what a skipped search means`);
      assert.doesNotMatch(tool.description, /[–—]/, `${name}: no long dashes`);
    }
  });
});

// A background-check analyst asked for the filed number, stage, place and how old the status is
// (30 Nov 2026); the API now returns them on each match, and the compact shape keeps them.
test('compact matches keep the filed number, registration, stage, place, court link and status date', async () => {
  const extra = {
    filedNumber: 'Civil Suit/634/2018', registrationDate: '2018-09-17', caseStage: 'Evidence', nextHearingDate: '2026-06-16',
    district: 'Example', establishment: 'Civil Judge, Jr. Division, Example', statusAsOf: '2026-06-15', sourceUrl: 'https://example.invalid/court/1',
  };
  await withApi(async () => ok(screen([match(1, extra)])), async ({ client }) => {
    const m = json(await client.callTool({ name: 'screen_party_litigation', arguments: ARGS })).data.matches[0];
    for (const [k, v] of Object.entries(extra)) assert.equal(m[k], v, k);
  });
});

// Spelling-pass leads (30 Nov 2026): the compact shape must say a row was found only under another
// spelling, or an assistant would read it as a match on the name given.
test('compact matches keep matchedBy and spellingNote for leads found under another spelling', async () => {
  const lead = { caseId: '0'.repeat(23) + '9', cnr: 'ZZAB010000092018', court: 'District Court of Example', confidence: { band: 'possible' }, partyRole: 'respondent', matchedBy: 'other_spelling', spellingNote: 'Found under another spelling of the name. Check it is the same person before relying on it.' };
  await withApi(async () => ok(screen([lead])), async ({ client }) => {
    const m = json(await client.callTool({ name: 'screen_party_litigation', arguments: ARGS })).data.matches[0];
    assert.equal(m.matchedBy, 'other_spelling');
    assert.match(m.spellingNote, /another spelling/);
  });
});

// Follow-up of 1 Dec 2026: the fields a reader needs to see that a status is old, who a lead names,
// which rows are short, and how the people on a common-name list are grouped.
test('compact matches keep matchedName, statusOutdated and the short-row mark', async () => {
  const row = match(1, { status: 'pending', nextHearingDate: '2026-07-28', statusAsOf: '2026-06-15', statusOutdated: true });
  const lead = { caseId: '0'.repeat(23) + '9', cnr: 'ZZAB010000092018', court: 'District Court of Example', confidence: { band: 'possible' }, matchedBy: 'other_spelling', matchedName: 'RAVI EXAMPLEKER', spellingNote: 'Found under another spelling.' };
  const short = { caseId: '0'.repeat(23) + '8', cnr: 'ZZAB010000082018', title: 'STATE vs RAVI EXAMPLEKAR', court: 'District Court of Elsewhere', status: 'disposed', confidence: { band: 'possible' }, compact: true };
  const body = { ...screen([row, lead, short]), statusNote: '1 of the pending cases listed shows a next hearing date that has passed.', viewNote: '1 of the 3 cases listed are short rows.', people: { groups: [{ groupId: 'p1', caseCount: 2 }] } };
  body.summary = { ...body.summary, outdatedStatusCount: 1 };
  await withApi(async () => ok(body), async ({ client }) => {
    const data = json(await client.callTool({ name: 'screen_party_litigation', arguments: ARGS })).data;
    assert.equal(data.matches[0].statusOutdated, true);
    assert.equal(data.matches[1].matchedName, 'RAVI EXAMPLEKER');
    assert.equal(data.matches[2].compact, true);
    assert.equal(data.matches[2].band, 'possible');
    assert.match(data.statusNote, /has passed/);
    assert.match(data.viewNote, /short rows/);
    assert.equal(data.summary.outdatedStatusCount, 1);
    assert.equal(data.people.groups[0].groupId, 'p1');
  });
});

test('view and courtCheck are sent to the API only when given', async () => {
  await withApi(async () => ok(screen([match(1)])), async ({ api, client }) => {
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });
    assert.equal('view' in api.calls[0].body, false);
    assert.equal('courtCheck' in api.calls[0].body, false);
    await client.callTool({ name: 'screen_party_litigation', arguments: { ...ARGS, view: 'compact', courtCheck: true, fresh: true } });
    assert.equal(api.calls[1].body.view, 'compact');
    assert.equal(api.calls[1].body.courtCheck, true);
    const bad = await client.callTool({ name: 'screen_party_litigation', arguments: { ...ARGS, view: 'tiny' } });
    assert.equal(bad.isError, true);
    assert.equal(api.calls.length, 2, 'an unknown view never reaches the API');
  });
});

test('the screen description explains outdated status, the people groups, a cut list and the two new options', async () => {
  await withApi(async () => ok({}), async ({ client }) => {
    const { tools } = await client.listTools();
    const single = tools.find((t) => t.name === 'screen_party_litigation');
    for (const word of [/statusOutdated/, /statusNote/, /people/, /matchedName/, /not complete/]) assert.match(single.description, word);
    assert.ok(single.inputSchema.properties.view, 'view is offered');
    assert.ok(single.inputSchema.properties.courtCheck, 'courtCheck is offered');
    // 0.8.0: court reads are included in the price (was 1 credit per read).
    assert.match(single.inputSchema.properties.courtCheck.description, /included in the price/);
    assert.doesNotMatch(JSON.stringify(single), /[–—]/, 'no em or en dashes');
  });
});

// Second retest of 1 Dec 2026: the status note says to have cases read from the court and screen again.
// An identical screen later in the session must then reach the API, never replay the answer stored
// before the court was read.
test('after a court read is started, the same screen is sent with a new key; before that it keeps its key', async () => {
  const respond = async (call) => {
    if (call.url.includes('cases/refresh/batch')) return ok({ results: [{ cnr: 'ZZAB010000012024', status: 'queued' }], summary: { requested: 1, started: 1 } });
    const body = screen([match(1)]);
    if (call.body?.courtCheck === true) body.courtChecks = [{ cnr: 'ZZAB010000012024', status: 'queued' }];
    return ok(body);
  };
  await withApi(respond, async ({ api, client }) => {
    const key = (i) => api.calls[i].headers['idempotency-key'];
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });
    assert.equal(key(1), key(0), 'no court read yet: the repeat keeps its key and can replay');
    await client.callTool({ name: 'screen_party_litigation', arguments: { ...ARGS, courtCheck: true } });
    await client.callTool({ name: 'screen_party_litigation', arguments: { ...ARGS, courtCheck: true } });
    assert.notEqual(key(3), key(2), 'a court read was queued: the repeat is a new call');
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });
    // 0.8.2: each request follows only its own court reads. The plain screen is a different request (no
    // courtCheck), so the reads the other one started do not change its key (was: every key changed).
    assert.equal(key(4), key(0), 'another request\'s court reads leave this one\'s key alone');
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });
    assert.equal(key(5), key(4), 'and stable again until the next court read');
    await client.callTool({ name: 'refresh_cases_batch', arguments: { cnrs: ['ZZAB010000012024'] } });
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });
    assert.notEqual(key(7), key(5), 'a case refresh counts as a court read');
  });
});

// 0.8.0: leads in full, a place scope, court reads included in the price and one free follow-up screen.
test('leads and scope are sent to the API only when given, and unknown values never reach it', async () => {
  await withApi(async () => ok(screen([match(1)])), async ({ api, client }) => {
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });
    assert.equal('leads' in api.calls[0].body, false);
    assert.equal('scope' in api.calls[0].body, false);
    await client.callTool({ name: 'screen_party_litigation', arguments: { ...ARGS, leads: 'full', scope: 'district', fresh: true } });
    assert.equal(api.calls[1].body.leads, 'full');
    assert.equal(api.calls[1].body.scope, 'district');
    const bad = await client.callTool({ name: 'screen_party_litigation', arguments: { ...ARGS, scope: 'city' } });
    assert.equal(bad.isError, true);
    assert.equal(api.calls.length, 2);
  });
});

test('the screen description explains full leads, scope, included court reads and the free follow-up, with no old price', async () => {
  await withApi(async () => ok({}), async ({ client }) => {
    const { tools } = await client.listTools();
    const single = tools.find((t) => t.name === 'screen_party_litigation');
    const all = JSON.stringify(single);
    for (const word of [/leads full/, /scope district/, /followUp free/, /included/, /nameSplitRows/, /listed first/, /scope auto/, /scope all/, /courtCheckNote/]) assert.match(single.description, word);
    assert.deepEqual(single.inputSchema.properties.scope.enum, ['auto', 'district', 'state', 'all']);
    assert.match(single.inputSchema.properties.courtCheck.description, /Default true/);
    assert.ok(single.inputSchema.properties.leads && single.inputSchema.properties.scope);
    assert.doesNotMatch(all, /1 credit per read|1 credit each/, 'court reads are no longer charged per read');
    assert.doesNotMatch(all, /screen the spelling the record/, 'the second paid screen is no longer the advice');
    assert.doesNotMatch(all, /[–—]/, 'no em or en dashes');
  });
});

test('a free follow-up and the scope block reach the reader unchanged', async () => {
  const body = { ...screen([match(1)]), scope: { applied: 'district', place: 'Example', notListed: 12 }, leadsView: 'full' };
  await withApi(async () => ({ status: 200, body: { success: true, data: body, meta: { creditsCharged: 0, followUp: 'free' } } }), async ({ client }) => {
    const out = json(await client.callTool({ name: 'screen_party_litigation', arguments: ARGS }));
    assert.deepEqual(out.data.scope, { applied: 'district', place: 'Example', notListed: 12 });
    assert.equal(out.data.leadsView, 'full');
    assert.equal(out.meta.followUp, 'free');
    assert.equal(out.meta.creditsCharged, 0);
  });
});

// Fifth independent retest (2 Dec 2026): a repeat of one person's screen was charged again because another
// person's screen had started court reads in between. Each request now follows only its own reads, and a
// free follow-up never starts a new chain.
test('a repeat keeps its key unless that same request started court reads and was charged', async () => {
  const other = { ...ARGS, name: 'Someone Else' };
  const respond = async (call) => {
    const body = screen([match(1)]);
    const isOther = call.body?.name === 'Someone Else';
    // The other person's screens always queue reads; the first person's never do.
    if (isOther) body.courtChecks = [{ cnr: 'ZZAB010000012024', status: 'queued' }];
    const n = respond.calls = (respond.calls || 0) + 1;
    const free = isOther && respond.otherCalls++ === 1;
    return { status: 200, body: { success: true, data: body, meta: { creditsCharged: free ? 0 : 100, ...(free ? { followUp: 'free' } : {}) } } };
  };
  respond.otherCalls = 0;
  await withApi(respond, async ({ api, client }) => {
    const key = (i) => api.calls[i].headers['idempotency-key'];
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });      // 0: first person
    await client.callTool({ name: 'screen_party_litigation', arguments: other });     // 1: other, charged, reads queued
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });      // 2: first person again
    assert.equal(key(2), key(0), 'another person\'s court reads never change this person\'s key');
    await client.callTool({ name: 'screen_party_litigation', arguments: other });     // 3: other again: new key, reaches the API (free follow-up)
    assert.notEqual(key(3), key(1));
    await client.callTool({ name: 'screen_party_litigation', arguments: other });     // 4: other a third time
    // 0.8.4: the follow-up still showed reads waiting, so the next look reaches the API again (was: replayed).
    assert.notEqual(key(4), key(3), 'reads still waiting: the third call is a new look');
  });
});

// Sixth retest (2 Dec 2026, N4): reads already running count as waiting, and an answer with nothing waiting
// is replayed from then on.
test('a repeat reaches the API while reads are waiting, running included, and replays once nothing waits', async () => {
  let phase = 'running';
  const respond = async () => {
    const body = screen([match(1)]);
    if (phase !== 'done') body.courtChecks = [{ cnr: 'ZZAB010000012024', status: phase }];
    return ok(body);
  };
  await withApi(respond, async ({ api, client }) => {
    const key = (i) => api.calls[i].headers['idempotency-key'];
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });   // 0: reads already running
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });   // 1
    assert.notEqual(key(1), key(0), 'running counts as waiting');
    phase = 'done';
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });   // 2: still a new look (1 showed running)
    assert.notEqual(key(2), key(1));
    await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });   // 3: 2 showed nothing waiting
    assert.equal(key(3), key(2), 'nothing waiting: replayed from then on');
  });
});

// Security review: a read that stays waiting never sends every repeat to the API: after 8 new looks the last
// answer is replayed.
test('a request gets at most 8 new looks in a session while reads keep waiting', async () => {
  const respond = async () => { const body = screen([match(1)]); body.courtChecks = [{ cnr: 'ZZAB010000012024', status: 'running' }]; return ok(body); };
  await withApi(respond, async ({ api, client }) => {
    for (let i = 0; i < 11; i++) await client.callTool({ name: 'screen_party_litigation', arguments: ARGS });
    const keys = api.calls.map((c) => c.headers['idempotency-key']);
    assert.equal(new Set(keys).size, 9, 'the first call and 8 new looks');
    assert.equal(keys[10], keys[9], 'then replayed');
  });
});

// Incident 3 Dec 2026: Supreme Court order rows carry the day the matter was last listed as
// lastListedOn and no nextHearingDate; since the API change of Dec 2026 a High Court row
// whose hearing day had passed when the court was read carries it the same way. The compact
// allowlist left lastListedOn out, so through the MCP those rows showed no date at all.
test('incident_last_listed_dropped_2026_12_03: compact rows keep lastListedOn (Supreme Court order row and past High Court hearing)', async () => {
  const sc = match(1, {
    court: 'Supreme Court of India', cnr: 'SCIN010000012019', caseNumber: '000012019', caseType: 'Order',
    status: 'disposed', caseStatus: 'DISPOSED', decisionDate: '2020-01-10', disposalNature: 'Special Leave Petition Disposed',
    lastListedOn: '2020-01-10', statusAsOf: '2026-12-02',
  });
  const hc = match(2, {
    court: 'Bombay High Court', cnr: 'HCBM010000012021', caseNumber: 'HCBM010000012021', caseType: 'APL',
    status: 'pending', caseStatus: 'Pending', filedNumber: 'Other/1/2021', registrationDate: '2021-12-20',
    lastListedOn: '2022-01-05', statusAsOf: '2026-11-11',
  });
  await withApi(async () => ok(screen([sc, hc])), async ({ client }) => {
    const rows = json(await client.callTool({ name: 'screen_party_litigation', arguments: ARGS })).data.matches;
    assert.equal(rows[0].lastListedOn, '2020-01-10', 'Supreme Court row keeps its last listing');
    assert.equal(rows[1].lastListedOn, '2022-01-05', 'High Court row keeps its last listing');
    assert.equal(rows[1].nextHearingDate, undefined);
  });
  await withApi(async () => ok({ results: [{ index: 0, clientRef: 'a', ok: true, screen: screen([sc]) }], summary: { items: 1, matchesFound: 1, noMatches: 0, inconclusive: 0, errors: 0 } }), async ({ client }) => {
    const out = json(await client.callTool({ name: 'screen_party_litigation_batch', arguments: { items: [ITEMS[0]], purpose: 'bgv', entityType: 'person' } }));
    assert.equal(out.data.results[0].screen.matches[0].lastListedOn, '2020-01-10', 'batch rows keep it too');
  });
});

test('incident_last_listed_dropped_2026_12_03: the detail description names lastListedOn among the kept fields', async () => {
  await withApi(async () => ok(screen([])), async ({ client }) => {
    const { tools } = await client.listTools();
    for (const name of ['screen_party_litigation', 'screen_party_litigation_batch']) {
      const tool = tools.find((t) => t.name === name);
      assert.match(JSON.stringify(tool.inputSchema.properties.detail ?? {}), /lastListedOn/, name);
    }
  });
});
