import { OPS_TOOLS, OPS_API, OPS_RAW, OPS_STATE_URL, ATLAS_URL, clearOpsCache, resolveEntity } from '../../src/services/opsTools';

const tool = (name) => OPS_TOOLS.find((t) => t.name === name);

const semi = { id: 'semi-to-stage', name: 'Semi to Stage', lane: 'product', state: 'released', maturity: 2, summary: 'Live production tool', next_gate: 'v0.3 iteration', repos: { dev: 'Semi-Stage-DEV', public: null }, releases: [{ tag: 'v0.2.0', date: '2026-11-05' }] };
const copilot = { id: 'sentinal-copilot', name: 'Sentinal Copilot', lane: 'r-d', state: 'spike', maturity: 1, summary: 'AI orchestrator', next_gate: 'none' };
const old = { id: 'old-thing', name: 'Old thing', lane: 'archived', state: 'archived', maturity: 1, summary: 'Gone', next_gate: 'none', _file: 'archived.json' };

const state = {
  entities: [{ ...semi, _file: 'products.json' }, old],
  queue: { queue: [{ rank: 1, entity: 'semi-to-stage', item: 'stale item', state: 'open' }] },
  status: { generated_utc: '2026-12-04T08:09:53Z', entities: 2, violations: 0, unverifiable: 0, notes: 1, findings: [{ entity: 'semi-to-stage', rule: 'local-path-exists', level: 'note', msg: 'working tree dirty' }] },
  ledger: ['2026-10-19-old.md'],
};

function mockFetch(routes) {
  global.fetch = jest.fn(async (url) => {
    const body = routes[url];
    if (body === undefined) return { ok: false, status: 404, text: async () => '' };
    if (body instanceof Error) throw body;
    if (body === 403) return { ok: false, status: 403, text: async () => '' };
    return { ok: true, status: 200, text: async () => (typeof body === 'string' ? body : `\uFEFF${JSON.stringify(body)}`) };
  });
}

const liveRoutes = {
  [OPS_STATE_URL]: state,
  [`${OPS_API}/registry`]: [{ type: 'file', name: 'products.json' }, { type: 'file', name: 'proposed.json' }, { type: 'file', name: 'SCHEMA.md' }],
  [`${OPS_API}/ledger`]: [{ type: 'file', name: 'README.md' }, { type: 'file', name: '2026-10-19-old.md' }, { type: 'file', name: '2026-12-04-new.md' }],
  [`${OPS_RAW}/registry/products.json`]: [semi],
  [`${OPS_RAW}/registry/proposed.json`]: [copilot],
  [`${OPS_RAW}/queue.json`]: { queue: [{ rank: 1, entity: 'semi-to-stage', item: 'XR horizon', state: 'open' }, { rank: 2, entity: 'x', item: 'done thing', state: 'done' }] },
  [`${OPS_RAW}/ledger/2026-12-04-new.md`]: '# New decision\r\nbody',
  [ATLAS_URL]: { generated_utc: '2026-12-06T14:08:18Z', entities: 2, total_files: 1000, total_bytes: 2048, rows: [{ id: 'semi-to-stage', files: 38, bytes: 1468006, newest_utc: '2026-11-27T10:00:00Z' }] },
};

beforeEach(() => clearOpsCache());

describe('opsTools', () => {
  it('reads the live registry, queue and atlas', async () => {
    mockFetch(liveRoutes);
    const { text } = await tool('ops_overview').run({});
    expect(text).toContain('Ops registry: 2 entities');
    expect(text).toContain('1. semi-to-stage: XR horizon');
    expect(text).not.toContain('done thing');
    expect(text).toContain('[note] semi-to-stage: working tree dirty');
    expect(text).toContain('1000 files, 2.0 KB');
  });

  it('finds entities by text and state', async () => {
    mockFetch(liveRoutes);
    expect((await tool('ops_find').run({ query: 'orchestrator' })).text).toContain('sentinal-copilot | Sentinal Copilot | spike');
    expect((await tool('ops_find').run({ state: 'archived' })).text).toContain('No ops entities match');
  });

  it('shows one entity with findings, queue and atlas', async () => {
    mockFetch(liveRoutes);
    const { text } = await tool('ops_entity').run({ id: 'Semi to Stage' });
    expect(text).toContain('Semi to Stage (semi-to-stage)');
    expect(text).toContain('Repos: dev=Semi-Stage-DEV');
    expect(text).toContain('Releases: v0.2.0 (2026-11-05)');
    expect(text).toContain('Finding [note] local-path-exists');
    expect(text).toContain('Queue #1 (open): XR horizon');
    expect(text).toContain('Atlas: 38 files, 1.4 MB, newest change 2026-11-27');
  });

  it('lists and reads ledger entries', async () => {
    mockFetch(liveRoutes);
    const list = (await tool('ops_ledger').run({})).text;
    expect(list.indexOf('2026-12-04-new.md')).toBeLessThan(list.indexOf('2026-10-19-old.md'));
    expect(list).not.toContain('README');
    expect((await tool('ops_ledger').run({ name: 'new' })).text).toBe('2026-12-04-new.md:\n# New decision\nbody');
  });

  it('falls back to registry files named in the snapshot when the API is rate limited', async () => {
    mockFetch({ ...liveRoutes, [`${OPS_API}/registry`]: 403, [`${OPS_API}/ledger`]: 403, [`${OPS_RAW}/registry/archived.json`]: [old] });
    const { text } = await tool('ops_find').run({});
    expect(text).toContain('semi-to-stage');
    expect(text).toContain('old-thing');
    expect((await tool('ops_ledger').run({})).text).toContain('2026-10-19-old.md');
    expect((await tool('ops_ledger').run({ name: '2026-12-04-new.md' })).text).toContain('# New decision');
    await expect(tool('ops_ledger').run({ name: 'nope' })).rejects.toThrow('No ledger entry matches "nope"');
  });

  it('falls back to the snapshot registry when raw files fail', async () => {
    mockFetch({ [OPS_STATE_URL]: state, [`${OPS_API}/registry`]: 403 });
    const { text } = await tool('ops_overview').run({});
    expect(text).toContain('Note: registry read from the published snapshot');
    expect(text).toContain('1. semi-to-stage: stale item');
  });

  it('reports offline clearly', async () => {
    mockFetch({ [OPS_STATE_URL]: new Error('Network request failed'), [`${OPS_API}/registry`]: new Error('Network request failed') });
    await expect(tool('ops_overview').run({})).rejects.toThrow('Ops tools need internet');
  });

  it('resolves ids exactly, by substring, or lists candidates', () => {
    const ents = [semi, copilot, { id: 'codesurfer-mobile', name: 'x' }, { id: 'codesurfer-mobileide', name: 'y' }];
    expect(resolveEntity(ents, 'SEMI TO STAGE').id).toBe('semi-to-stage');
    expect(resolveEntity(ents, 'copilot').id).toBe('sentinal-copilot');
    expect(resolveEntity(ents, 'codesurfer-mobile').id).toBe('codesurfer-mobile');
    expect(() => resolveEntity(ents, 'codesurfer')).toThrow('matches 2 entities');
    expect(() => resolveEntity(ents, 'nope')).toThrow('No ops entity matches');
  });
});
