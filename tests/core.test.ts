import { beforeEach, describe, expect, it, vi } from 'vitest';
const mem = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
import { buildSeed, flagshipSource } from '../src/lib/seed';
import { hydrate, validateState } from '../src/lib/store';
import * as L from '../src/lib/logic';
// @ts-ignore plain JS serverless module
import handler, { validateInput, validateOutput, buildPrompt } from '../api/ai.js';

const seed = () => hydrate(buildSeed('t')); const G = 'digital-skills', W = 'smart-water';
const res = () => { const r: any = { h: {}, setHeader(k: string, v: string) { r.h[k] = v; }, status(c: number) { r.code = c; return r; }, json(j: unknown) { r.body = j; return r; } }; return r; };

describe('source grounding', () => {
  it('extracts 13 grounded requirements with page references', () => { const t = flagshipSource('2031-03-04'); const x = L.extractDeterministic(t); const s = L.parseSections(t); expect(x.requirements).toHaveLength(13); for (const r of x.requirements) expect(L.ground(r.quote, s)?.ref).toBe(r.sectionRef); expect(x.requirements[3].quote).toContain('audited'); expect(x.requirements[3].page).toBe(3); expect(x.deadline).toBe('2031-03-04T11:00:00.000Z'); expect(x.wordLimit).toBe(3000); expect(x.budget).toBe(250000); });
  it('rejects quotes that are not in the source and never invents a date', () => { const s = L.parseSections(flagshipSource()); expect(L.ground('Applicants must hold a diplomatic licence', s)).toBeNull(); const x = L.extractDeterministic('1.1 Bidders must provide a method statement for the works.'); expect(x.deadline).toBeNull(); expect(x.clarifications[0]).toMatch(/No submission deadline/); });
  it('keeps whole words in summaries', () => { const x = L.extractDeterministic(flagshipSource()).requirements.map(r => r.summary); expect(x[2]).toMatch(/limited connectivity$/); expect(x[3]).toBe('Submit audited financial statements for the most recently completed financial year, signed by a licensed external auditor'); expect(x[8]).toMatch(/vulnerable adults$/); });
  it('keeps Bangla text intact', () => expect(L.parseSections(flagshipSource()).some(s => s.text.includes('ডিজিটাল দক্ষতা'))).toBe(true));
});
describe('readiness', () => {
  it('stays within bounds and starts at risk', () => { const r = L.readiness(seed(), G); expect(r.score).toBeGreaterThan(50); expect(r.score).toBeLessThan(75); expect(r.parts.reduce((a, p) => a + p.max, 0)).toBeCloseTo(100); });
  it('returns insufficient data for an empty case', () => { const s = seed(); s.requirements = []; expect(L.readiness(s, G).score).toBeNull(); });
  it('excludes justified N/A and normalizes weights', () => { const s = seed(); s.requirements.filter(r => r.oppId === G).forEach(r => { r.needsEvidence = false; }); expect(L.readiness(s, G).parts.find(p => p.key === 'evidence')!.max).toBe(0); expect(L.readiness(s, G).parts.reduce((a, p) => a + p.max, 0)).toBeCloseTo(100); });
  it('replacing expired evidence clears the gap and raises the score', () => { const s = seed(); const r = s.requirements.find(x => x.oppId === G && x.code === 'R-04')!; expect(L.hasValidEvidence(s, r)).toBe(false); const a = L.readiness(s, G).score!; r.evidenceIds = ['E-04']; expect(L.hasValidEvidence(s, r)).toBe(true); expect(L.readiness(s, G).score!).toBeGreaterThan(a); });
  it('simulator does not mutate and can reach 100', () => { const s = seed(); const b = JSON.stringify(s); const g = L.gapActions(s, G); expect(g.some(x => x.label === 'Link E-04 to R-04')).toBe(true); expect(L.project(s, G, g).score).toBe(100); expect(JSON.stringify(s)).toBe(b); });
});
describe('roles', () => { it('enforces boundaries', () => { const m = seed().members; const by = (r: string) => m.find(x => x.role === r)!; expect(L.can(by('Contributor'), 'proposal.review')).toBe(false); expect(L.can(by('Contributor'), 'requirement.edit', 'm-arif')).toBe(true); expect(L.can(by('Contributor'), 'requirement.edit', 'm-sofia')).toBe(false); expect(L.can(by('Reviewer'), 'proposal.review')).toBe(true); expect(L.can(by('Manager'), 'policy.edit')).toBe(false); expect(L.can(by('Admin'), 'requirement.review')).toBe(false); }); });
describe('submission gates', () => {
  it('blocks the incomplete flagship regardless of score', () => { const s = seed(); s.opportunities[0].status = 'Approved'; expect(L.transitionError(s, G, 'Ready to Submit')).toMatch(/blocker/); expect(L.transitionError(seed(), G, 'Submitted')).toMatch(/cannot move/); });
  it('near-ready case progresses after approval and confirmations, and an expired deadline blocks it', () => { const s = seed(); expect(L.readiness(s, W).score!).toBeGreaterThanOrEqual(75); const sub = s.submissions.find(x => x.oppId === W)!; sub.attachments = sub.instructions = true; sub.approval = { decision: 'Approved', by: 'x', at: '', reason: '', stale: false, fingerprint: L.caseFingerprint(s, W) }; const o = s.opportunities.find(x => x.id === W)!; o.status = 'Approved'; expect(L.blockers(s, W)).toEqual([]); expect(L.transitionError(s, W, 'Ready to Submit')).toBeNull(); expect(L.readiness(s, W).score).toBe(100); o.deadline = new Date(Date.now() - 1000).toISOString(); expect(L.transitionError(s, W, 'Ready to Submit')).toMatch(/deadline/); });
});
describe('store', () => {
  beforeEach(() => { mem.clear(); vi.resetModules(); });
  it('persists, audits, denies and invalidates approvals', async () => {
    const S = await import('../src/lib/store'); const save = (id: string, text: string) => S.act({ action: 'proposal.saved', perm: 'proposal.edit', targetType: 'Proposal', target: id, oppId: W, summary: 'Saved' }, d => { d.proposals.find(p => p.oppId === W)!.sections[0].content = text; });
    S.startSession('demo-user', 'm-daniel'); expect(save('x', 'nope')).toBe(false); expect(S.getSnap().state.events[0].outcome).toBe('Denied');
    expect(S.act({ action: 'proposal.approved', perm: 'proposal.review', targetType: 'Proposal', target: W, oppId: W, summary: 'Approved' }, d => { d.submissions.find(x => x.oppId === W)!.approval = { decision: 'Approved', by: 'D', at: '', reason: '', stale: false, fingerprint: L.caseFingerprint(d, W) }; d.opportunities.find(o => o.id === W)!.status = 'Approved'; })).toBe(true);
    S.startSession('demo-user', 'm-nadia'); const text = 'A materially different executive summary that is long enough to count as complete [R-01].'; expect(save('x', text)).toBe(true);
    const st = S.getSnap().state; expect(st.submissions.find(x => x.oppId === W)!.approval!.stale).toBe(true); expect(st.opportunities.find(o => o.id === W)!.status).toBe('Changes Requested');
    vi.resetModules(); const S2 = await import('../src/lib/store'); expect(S2.getSnap().state.proposals.find(p => p.oppId === W)!.sections[0].content).toBe(text);
  });
  it('rejects malformed imports', () => { expect(validateState({})).toBeTruthy(); const s = seed(); expect(validateState(s)).toBeNull(); s.requirements[0].evidenceIds = ['E-999']; expect(validateState(s)).toMatch(/unknown evidence/); });
});
describe('drafting and review', () => {
  it('template drafts cite only real records and mark gaps', () => { const s = seed(); for (const [k] of L.SECTIONS) expect(L.checkCitations(L.draftDeterministic(s, G, k), s, G).unknown).toEqual([]); expect(L.draftDeterministic(s, G, 'risks')).toContain('REQUIRED]'); });
  it('audit finds expired evidence and conflicting figures', () => { const s = seed(); s.proposals[0].sections[7].content = 'Total USD 900,000 [R-05]'; const f = L.auditCase(s, G); expect(f.some(x => x.kind === 'Expired evidence')).toBe(true); expect(f.some(x => x.kind === 'Conflicting figure')).toBe(true); expect(new Set(f.map(x => x.id)).size).toBe(f.length); });
  it('saved evidence is retrieved for a second opportunity', () => { const s = seed(); expect(L.rankEvidence(s, 'temperature-controlled delivery method for vaccines cold-chain', null)[0].evidence.id).toBe('E-12'); });
});
describe('api', () => {
  it('validates input', () => { expect(validateInput({ task: 'chat' }).error).toBeTruthy(); expect(validateInput({ task: 'extract', sections: [] }).error).toBeTruthy(); expect(validateInput({ task: 'extract', sections: [{ page: 1, ref: '1', text: 'a'.repeat(3000) }] }).value).toBeTruthy(); });
  it('flags fabricated quotes and strips unknown citations', () => { const v = validateInput({ task: 'extract', sections: [{ page: 2, ref: '2.1', text: 'Applicants must be legally registered in their country.' }] }).value; const o = validateOutput(v, { title: 'Fake', issuer: 'Nobody', requirements: [{ quote: 'must be legally registered', category: 'Eligibility', mandatory: true, priority: 'High' }, { quote: 'must hold a gold licence', category: 'Eligibility', mandatory: true }] }); expect(o.title).toBe(''); expect(o.requirements.map((r: any) => r.grounded)).toEqual([true, false]);
    const d = validateInput({ task: 'draft', keys: ['summary'], opportunity: { title: 'T' }, requirements: [{ code: 'R-01', quote: 'q' }], evidence: [{ id: 'E-01', title: 't', content: 'c' }] }).value; expect(validateOutput(d, { sections: [{ key: 'summary', content: 'A [R-01, E-09] b [E-01]' }] }).sections[0].content).toBe('A [R-01] [EVIDENCE REQUIRED] b [E-01]'); expect(buildPrompt(d).system).toContain('untrusted'); });
  it('reports missing configuration, provider failure and success without leaking', async () => {
    const body = { task: 'extract', sections: [{ page: 1, ref: '1.1', text: 'Applicants must be legally registered in their country of work.' }] }; const req = (ip: string) => ({ method: 'POST', headers: { host: 'a.test', 'x-real-ip': ip }, body });
    delete process.env.GEMINI_API_KEY; let r = res(); await handler(req('1'), r); expect(r.code).toBe(503);
    process.env.GEMINI_API_KEY = 'k-test'; const f = vi.fn().mockResolvedValue({ ok: false, status: 429 }); vi.stubGlobal('fetch', f); r = res(); await handler(req('2'), r); expect(r.code).toBe(502); expect(r.body.error).toBe('quota'); expect(f).toHaveBeenCalledTimes(2); expect(JSON.stringify(r.body)).not.toContain('k-test');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ modelVersion: 'm', candidates: [{ content: { parts: [{ text: JSON.stringify({ title: '', issuer: '', requirements: [{ quote: 'Applicants must be legally registered', category: 'Eligibility', mandatory: true, priority: 'High', summary: 's', uncertainty: '' }] }) }] } }] }) })); r = res(); await handler(req('3'), r); expect(r.code).toBe(200); expect(r.body.mode).toBe('live'); expect(r.body.result.requirements[0].grounded).toBe(true);
    r = res(); await handler({ ...req('4'), headers: { host: 'a.test', origin: 'https://evil.test' } }, r); expect(r.code).toBe(403); delete process.env.GEMINI_API_KEY;
    for (let i = 0; i < 10; i++) await handler(req('5'), res()); r = res(); await handler(req('5'), r); expect(r.code).toBe(429);
  });
});
