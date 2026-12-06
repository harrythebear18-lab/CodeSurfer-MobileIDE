// Read-only tools over the published Sentinal ops record and atlas scan (public GitHub raw files).
// Registry, queue and ledger are read from the repo itself (freshest); doctrine-check status only exists
// in the published state.json, which is also the fallback when the GitHub API listing is unavailable.
const RAW = 'https://raw.githubusercontent.com/sentinal-systems';
export const OPS_RAW = `${RAW}/sentinal-ops/main`;
export const OPS_API = 'https://api.github.com/repos/sentinal-systems/sentinal-ops/contents';
export const OPS_STATE_URL = `${OPS_RAW}/web/dist-ops-web/data/state.json`;
export const ATLAS_URL = `${RAW}/sentinal-ops-ATLAS/main/latest.json`;

let knownEntities = null;
const CACHE_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 20000;
const MAX_OUT_CHARS = 3500;
const cache = new Map();

export function clearOpsCache() {
  cache.clear();
  knownEntities = null;
}

async function fetchText(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.text;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
  let res;
  try {
    res = await fetch(url, { signal: ctrl?.signal, headers: { 'Cache-Control': 'no-cache' } });
  } catch (e) {
    throw new Error(`Could not reach GitHub (${e.name === 'AbortError' ? 'timed out' : e.message}). Ops tools need internet.`);
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (res.status === 404) throw new Error(`Not found: ${url.replace(RAW, '')}`);
  if (res.status === 403 && url.startsWith(OPS_API)) throw new Error('GitHub API rate limit reached');
  if (!res.ok) throw new Error(`GitHub returned HTTP ${res.status} for ${url.replace(RAW, '')}`);
  const text = (await res.text()).replace(/^\uFEFF/, '');
  cache.set(url, { at: Date.now(), text });
  return text;
}

const fetchJson = async (url) => JSON.parse(await fetchText(url));
const loadAtlas = () => fetchJson(ATLAS_URL);

async function listDir(dir) {
  const items = await fetchJson(`${OPS_API}/${dir}`);
  if (!Array.isArray(items)) throw new Error(`Unexpected listing for ${dir}`);
  return items.filter((x) => x.type === 'file').map((x) => x.name);
}

export async function loadOps() {
  const [state, regFiles, ledgerFiles, queue] = await Promise.all([
    fetchJson(OPS_STATE_URL).catch(() => null),
    listDir('registry').catch(() => null),
    listDir('ledger').catch(() => null),
    fetchJson(`${OPS_RAW}/queue.json`).catch(() => null),
  ]);
  const warnings = [];
  const files = (regFiles || [...new Set((state?.entities || []).map((e) => e._file).filter(Boolean))]).filter((f) => f.endsWith('.json'));
  const parts = await Promise.all(
    files.map((f) =>
      fetchJson(`${OPS_RAW}/registry/${f}`)
        .then((arr) => (Array.isArray(arr) ? arr.map((e) => ({ ...e, _file: f })) : null))
        .catch(() => {
          warnings.push(`registry/${f} could not be loaded`);
          return null;
        })
    )
  );
  let entities = parts.some(Boolean) ? parts.filter(Boolean).flat() : null;
  if (!entities && state?.entities) {
    entities = state.entities;
    warnings.push(`registry read from the published snapshot (${state.status?.generated_utc || 'unknown date'})`);
  }
  if (!entities) throw new Error('Could not load the ops registry from GitHub. Ops tools need internet.');
  knownEntities = entities;
  return {
    entities,
    queue: queue || state?.queue || { queue: [] },
    status: state?.status || {},
    ledger: (ledgerFiles || state?.ledger || []).filter((n) => n.endsWith('.md') && n !== 'README.md'),
    warnings,
  };
}

const cap = (text) => (text.length > MAX_OUT_CHARS ? `${text.slice(0, MAX_OUT_CHARS)}\n[truncated]` : text);
const short = (s, n = 90) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const stars = (m) => (m ? '★'.repeat(Math.max(0, Math.min(3, m))) : '-');
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const fmtBytes = (b) => {
  if (b == null) return '?';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i ? 1 : 0)} ${u[i]}`;
};

// Exact id first, then id/name substring (ignoring case and punctuation).
export function resolveEntity(entities, query) {
  const q = norm(query);
  if (!q) throw new Error('id is required, e.g. "semi-stage" (use ops_find to look one up)');
  const exact = entities.find((e) => norm(e.id) === q || norm(e.name) === q);
  if (exact) return exact;
  const hits = entities.filter((e) => norm(e.id).includes(q) || norm(e.name).includes(q));
  if (hits.length === 1) return hits[0];
  if (!hits.length) throw new Error(`No ops entity matches "${query}". Use ops_find with a shorter query.`);
  throw new Error(`"${query}" matches ${hits.length} entities: ${hits.slice(0, 10).map((e) => e.id).join(', ')}. Call ops_entity with one of these ids.`);
}

const atlasLine = (row) =>
  row ? `${row.files ?? '?'} files, ${fmtBytes(row.bytes)}, newest change ${row.newest_utc ? row.newest_utc.slice(0, 10) : '?'}` : null;

const str = { type: 'string' };

export const OPS_TOOLS = [
  {
    name: 'ops_overview',
    description:
      'Sentinal Systems ops summary: doctrine check results (violations, findings), open work queue, project counts by state, and atlas estate size. Needs internet.',
    parameters: { type: 'object', properties: {}, required: [] },
    async run() {
      const [s, a] = await Promise.all([loadOps(), loadAtlas().catch(() => null)]);
      const st = s.status || {};
      const ents = s.entities || [];
      const byState = {};
      ents.forEach((e) => {
        byState[e.state] = (byState[e.state] || 0) + 1;
      });
      const out = [
        `Ops registry: ${ents.length} entities. Last doctrine check (${st.generated_utc || 'unknown'}): ${st.violations ?? '?'} violations, ${st.unverifiable ?? '?'} unverifiable, ${st.notes ?? '?'} notes.`,
        `By state: ${Object.entries(byState).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(', ')}.`,
      ];
      const findings = st.findings || [];
      if (findings.length) {
        out.push(`Findings (${findings.length}):`);
        findings.slice(0, 10).forEach((f) => out.push(`- [${f.level}] ${f.entity}: ${short(f.msg, 110)}`));
      }
      const open = (s.queue?.queue || []).filter((q) => q.state !== 'done').sort((x, y) => x.rank - y.rank);
      out.push(`Open queue (${open.length}):`);
      open.slice(0, 8).forEach((q) => out.push(`${q.rank}. ${q.entity}: ${short(q.item, 100)}`));
      s.warnings.forEach((w) => out.push(`Note: ${w}.`));
      if (a) out.push(`Atlas (${a.generated_utc ? a.generated_utc.slice(0, 16) : '?'}): ${a.entities} entities scanned, ${a.total_files} files, ${fmtBytes(a.total_bytes)}.`);
      return { text: cap(out.join('\n')) };
    },
  },
  {
    name: 'ops_find',
    description:
      'Search Sentinal Systems projects in the ops registry by name/summary text, state or lane. Returns ids for ops_entity. All args optional.',
    parameters: {
      type: 'object',
      properties: {
        query: str,
        state: { type: 'string', enum: ['spike', 'r-d', 'pipeline', 'product', 'released', 'archived'] },
        lane: { type: 'string', enum: ['product', 'pipeline', 'r-d', 'infra', 'private-rd', 'archived'] },
      },
      required: [],
    },
    async run({ query, state, lane } = {}) {
      const s = await loadOps();
      const q = String(query || '').toLowerCase().trim();
      const rows = (s.entities || []).filter(
        (e) =>
          (!state || e.state === state) &&
          (!lane || e.lane === lane) &&
          (!q || [e.id, e.name, e.summary, e.cluster].some((v) => String(v || '').toLowerCase().includes(q)))
      );
      if (!rows.length) return { text: `No ops entities match${q ? ` "${query}"` : ''}${state ? ` state=${state}` : ''}${lane ? ` lane=${lane}` : ''}.` };
      const lines = rows.slice(0, 25).map((e) => `${e.id} | ${e.name} | ${e.state} | ${e.lane} | ${stars(e.maturity)} | next: ${short(e.next_gate, 70)}`);
      if (rows.length > 25) lines.push(`... ${rows.length - 25} more; narrow the search`);
      return { text: cap(`${rows.length} match(es) (id | name | state | lane | maturity | next gate):\n${lines.join('\n')}`) };
    },
  },
  {
    name: 'ops_entity',
    description:
      'Full ops record for one Sentinal Systems project: summary, state, next gate, repos, releases, doctrine findings, queue items and atlas size. id can be the id or name.',
    parameters: { type: 'object', properties: { id: str }, required: ['id'] },
    async run({ id } = {}) {
      const [s, a] = await Promise.all([loadOps(), loadAtlas().catch(() => null)]);
      const ents = s.entities || [];
      const e = resolveEntity(ents, id);
      const out = [
        `${e.name} (${e.id})`,
        `State ${e.state} · lane ${e.lane}${e.cluster ? ` · cluster ${e.cluster}` : ''} · maturity ${stars(e.maturity)}${e.version ? ` · v${e.version}` : ''}${e.priority != null ? ` · priority ${e.priority}` : ''}`,
        `Summary: ${short(e.summary, 400)}`,
        `Next gate: ${short(e.next_gate, 300)}`,
      ];
      if (e.parent) out.push(`Parent: ${e.parent}`);
      const kids = ents.filter((x) => x.parent === e.id).map((x) => x.id);
      if (kids.length) out.push(`Children: ${kids.join(', ')}`);
      const repos = Object.entries(e.repos || {}).filter(([, v]) => v);
      if (repos.length) out.push(`Repos: ${repos.map(([k, v]) => `${k}=${v}`).join(', ')}`);
      const rel = (e.releases || []).slice(-3);
      if (rel.length) out.push(`Releases: ${rel.map((r) => `${r.tag}${r.date ? ` (${r.date})` : ''}`).join(', ')}`);
      (e.doctrine_notes || []).slice(0, 5).forEach((n) => out.push(`Doctrine note: ${short(n, 200)}`));
      (s.status?.findings || []).filter((f) => f.entity === e.id).forEach((f) => out.push(`Finding [${f.level}] ${f.rule}: ${short(f.msg, 160)}`));
      (s.queue?.queue || []).filter((q) => q.entity === e.id).forEach((q) => out.push(`Queue #${q.rank} (${q.state}): ${short(q.item, 160)}`));
      const row = a && (a.rows || []).find((r) => r.id === e.id);
      if (row) out.push(`Atlas: ${atlasLine(row)}`);
      return { text: cap(out.join('\n')) };
    },
  },
  {
    name: 'ops_ledger',
    description:
      'Sentinal ops decision ledger. With no name: list recent entries. With name (a file from the list): read that entry.',
    parameters: { type: 'object', properties: { name: str }, required: [] },
    async run({ name } = {}) {
      const s = await loadOps();
      const entries = [...s.ledger].sort().reverse();
      const list = (prefix = '') => ({ text: cap(`${prefix}Ledger (${entries.length} entries, newest first):\n${entries.slice(0, 20).join('\n')}`) });
      if (!name || /^(recent|latest|newest|last|all|list)$/i.test(String(name).trim())) return list();
      const q = norm(String(name).replace(/\.md$/i, ''));
      let file = entries.find((n) => norm(n.replace(/\.md$/i, '')) === q) || entries.filter((n) => norm(n).includes(q))[0];
      let body;
      if (file) {
        body = await fetchText(`${OPS_RAW}/ledger/${encodeURIComponent(file)}`);
      } else {
        // The list may come from an older snapshot; try the exact file name too.
        file = `${String(name).trim().replace(/\.md$/i, '')}.md`;
        body = await fetchText(`${OPS_RAW}/ledger/${encodeURIComponent(file)}`).catch(() => null);
        if (body === null) return list(`No ledger entry is named "${name}". `);
      }
      return { text: cap(`${file}:\n${body.replace(/\r\n/g, '\n')}`) };
    },
  },
];

// Words that only mean Sentinal ops; "queue" counts only as "open/work/our queue".
const OPS_WORDS = /\b(ops|atlas|ledger|doctrine|sentinal|estate)\b|\b(open|work|our) queue\b/i;
const SUBJECT = /\bwhat(?:'|\u2019)?s?(?: is| are)?\s+(?:the\s+)?(?:next|next gate|status|state)\s+(?:for|of|on)\s+(.+?)\s*[?.!]*$/i;

// Small on-device models often skip or misuse the ops tools, so clear ops questions are looked up
// by the app first. Resolves to candidate calls to try in order (first that succeeds is used), or null.
export async function opsRoute(text) {
  const t = String(text || '').trim();
  if (!t || /[\/\\]|\.(js|jsx|ts|tsx|json|py|md)\b/i.test(t)) return null;
  const subject = t.match(SUBJECT)?.[1];
  if (!subject && !OPS_WORDS.test(t)) return null;
  const isLedger = /\b(ledger|decisions?)\b/i.test(t);
  const entry = isLedger && t.match(/\b\d{4}-\d{2}-\d{2}-[a-z0-9-]+/i)?.[0];
  if (entry) return [{ name: 'ops_ledger', arguments: { name: entry } }];
  if (!knownEntities) await loadOps().catch(() => null);
  const nt = norm(t);
  const named = (knownEntities || [])
    .filter((e) => [e.id, e.name].some((v) => norm(v).length >= 6 && nt.includes(norm(v))))
    .sort((x, y) => norm(y.name).length - norm(x.name).length)[0];
  if (named) return [{ name: 'ops_entity', arguments: { id: named.id } }];
  if (subject) return [{ name: 'ops_entity', arguments: { id: subject } }, { name: 'ops_find', arguments: { query: subject } }];
  if (isLedger) return [{ name: 'ops_ledger', arguments: {} }];
  return [{ name: 'ops_overview', arguments: {} }];
}
