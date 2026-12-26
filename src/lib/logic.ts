import type { Autonomy, Evidence, Extraction, ExtractedReq, Finding, Member, Opportunity, OppStatus, ProposalSection, Requirement, Section, State, Role } from './types';

export const PLACEHOLDER = /\[(EVIDENCE|INPUT) REQUIRED\]|\bTBD\b|\bTBC\b|lorem ipsum/i;
export const DAY = 86400000;
export const EVIDENCE_CATEGORIES = ['Registration', 'Experience', 'Credentials', 'Audited accounts', 'Financial', 'Policy', 'Methodology', 'Reusable answer'];
export const REQ_CATEGORIES = ['Eligibility', 'Technical', 'Financial', 'Team', 'Data protection', 'Monitoring', 'Submission'];
export const SECTIONS: [string, string, string[]][] = [
  ['summary', 'Executive summary', ['Eligibility', 'Technical', 'Monitoring']],
  ['organization', 'Organization', ['Eligibility']],
  ['understanding', 'Understanding of the opportunity', ['Technical', 'Submission']],
  ['methodology', 'Methodology', ['Technical']],
  ['implementation', 'Implementation plan', ['Technical', 'Submission']],
  ['team', 'Team', ['Team']],
  ['monitoring', 'Monitoring and evaluation', ['Monitoring']],
  ['budget', 'Budget', ['Financial']],
  ['risks', 'Risks and safeguards', ['Data protection']],
  ['compliance', 'Compliance statement', REQ_CATEGORIES],
];
export const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const norm = (s: string) => s.normalize('NFKC').replace(/[“”„]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
export const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

/* ---------- permissions ---------- */
export type Permission = 'opportunity.edit' | 'requirement.edit' | 'requirement.assign' | 'requirement.review' | 'evidence.edit' | 'evidence.verify' | 'evidence.delete' | 'proposal.edit' | 'proposal.review' | 'submission.manage' | 'comment' | 'task.manage' | 'policy.edit' | 'ai.run' | 'export' | 'import';
export const PERMISSIONS: Record<Permission, Role[]> = {
  'opportunity.edit': ['Manager'], 'requirement.edit': ['Manager', 'Contributor'], 'requirement.assign': ['Manager'], 'requirement.review': ['Reviewer'],
  'evidence.edit': ['Manager', 'Contributor'], 'evidence.verify': ['Reviewer', 'Manager'], 'evidence.delete': ['Manager'],
  'proposal.edit': ['Manager', 'Contributor'], 'proposal.review': ['Reviewer'], 'submission.manage': ['Manager'],
  comment: ['Manager', 'Contributor', 'Reviewer', 'Admin'], 'task.manage': ['Manager', 'Contributor'], 'policy.edit': ['Admin'],
  'ai.run': ['Manager', 'Contributor', 'Reviewer'], export: ['Manager', 'Contributor', 'Reviewer', 'Admin'], import: ['Manager', 'Admin'],
};
/** Contributors may only edit work assigned to them; `ownerId` is the owner of the record being edited. */
export function can(m: Member, p: Permission, ownerId?: string | null): boolean {
  if (m.status !== 'Active' || !PERMISSIONS[p].includes(m.role)) return false;
  if (m.role === 'Contributor' && (p === 'requirement.edit' || p === 'proposal.edit') && ownerId !== undefined) return ownerId === m.id;
  return true;
}

/* ---------- evidence & requirement validity ---------- */
export type Validity = 'Valid' | 'Expired' | 'Unverified' | 'Not yet valid' | 'Wrong category';
export function evidenceValidity(e: Evidence, now = Date.now(), requiredCategory?: string | null): Validity {
  if (e.validTo && Date.parse(e.validTo) < now) return 'Expired';
  if (Date.parse(e.validFrom) > now) return 'Not yet valid';
  if (e.verification !== 'Verified') return 'Unverified';
  if (requiredCategory && e.category !== requiredCategory) return 'Wrong category';
  return 'Valid';
}
export const linked = (s: State, r: Requirement) => r.evidenceIds.map(id => s.evidence.find(e => e.id === id)).filter(Boolean) as Evidence[];
export const hasValidEvidence = (s: State, r: Requirement, now = Date.now()) => linked(s, r).some(e => evidenceValidity(e, now, r.evidenceCategory) === 'Valid');
export const responseComplete = (r: Requirement) => r.response.trim().length >= 15 && !PLACEHOLDER.test(r.response);
export const sectionComplete = (p: ProposalSection) => p.content.trim().length >= 60 && !PLACEHOLDER.test(p.content);
export const wordCount = (t: string) => t.trim() ? t.trim().split(/\s+/).length : 0;
export const reqFingerprint = (s: State, r: Requirement) => hash(JSON.stringify([r.quote, r.response, r.mandatory, r.needsEvidence, r.evidenceCategory, [...r.evidenceIds].sort(), linked(s, r).map(e => [e.id, e.content, e.verification, e.validTo])]));
export function caseFingerprint(s: State, oppId: string) {
  const p = s.proposals.find(x => x.oppId === oppId);
  return hash(JSON.stringify([p?.sections.map(x => x.content), s.requirements.filter(r => r.oppId === oppId).map(r => [r.id, reqFingerprint(s, r), r.status === 'Justified N/A'])]));
}

/* ---------- readiness (deterministic, never from model opinion) ---------- */
export interface Part { key: string; label: string; weight: number; done: number; total: number; points: number; max: number }
export interface Readiness { score: number | null; band: string; parts: Part[] }
export const band = (n: number | null) => n === null ? 'Insufficient data' : n >= 90 ? 'Ready Candidate' : n >= 75 ? 'Nearly Ready' : n >= 50 ? 'At Risk' : 'Critical';
export function readiness(s: State, oppId: string, now = Date.now()): Readiness {
  const opp = s.opportunities.find(o => o.id === oppId);
  const reqs = s.requirements.filter(r => r.oppId === oppId);
  if (!opp || !reqs.length) return { score: null, band: band(null), parts: [] };
  const live = reqs.filter(r => r.mandatory && r.status !== 'Justified N/A');
  const ev = live.filter(r => r.needsEvidence);
  const secs = s.proposals.find(p => p.oppId === oppId)?.sections ?? [];
  const sub = s.submissions.find(x => x.oppId === oppId);
  const approvalOk = !!sub?.approval && sub.approval.decision === 'Approved' && sub.approval.fingerprint === caseFingerprint(s, oppId);
  const checks = [!!sub?.attachments, !!sub?.instructions, !!opp.deadline && Date.parse(opp.deadline) > now];
  const raw: [string, string, number, number, number][] = [
    ['responses', 'Mandatory responses', 35, live.filter(responseComplete).length, live.length],
    ['evidence', 'Verified evidence', 25, ev.filter(r => hasValidEvidence(s, r, now)).length, ev.length],
    ['sections', 'Complete proposal sections', 20, secs.filter(sectionComplete).length, secs.length],
    ['approvals', 'Human approvals', 10, live.filter(r => reqApproved(s, r)).length + (approvalOk ? 1 : 0), live.length + 1],
    ['checklist', 'Submission checklist', 10, checks.filter(Boolean).length, checks.length],
  ];
  const sum = raw.filter(r => r[4] > 0).reduce((a, r) => a + r[2], 0);
  const parts = raw.map(([key, label, weight, done, total]) => { const max = total ? weight * 100 / sum : 0; return { key, label, weight, done, total, max, points: total ? max * done / total : 0 }; });
  const score = Math.max(0, Math.min(100, Math.round(parts.reduce((a, p) => a + p.points, 0) * 10) / 10));
  return { score, band: band(score), parts };
}
export const reqApproved = (s: State, r: Requirement) => r.status === 'Approved' && r.review?.decision === 'Approved' && r.review.fingerprint === reqFingerprint(s, r);

/* ---------- submission gates ---------- */
export interface Blocker { id: string; text: string; link: string }
export interface CheckItem { id: string; label: string; ok: boolean; detail: string; manual?: 'attachments' | 'instructions'; blockers: Blocker[] }
export const reqLink = (r: Requirement) => `/app/compliance?opp=${r.oppId}&req=${r.id}`;
export function checklist(s: State, oppId: string, now = Date.now()): CheckItem[] {
  const opp = s.opportunities.find(o => o.id === oppId)!;
  const live = s.requirements.filter(r => r.oppId === oppId && r.mandatory && r.status !== 'Justified N/A');
  const secs = s.proposals.find(p => p.oppId === oppId)?.sections ?? [];
  const sub = s.submissions.find(x => x.oppId === oppId);
  const m = live.filter(r => !responseComplete(r)).map(r => ({ id: `resp-${r.id}`, text: `${r.code}: mandatory response is missing or contains a placeholder`, link: reqLink(r) }));
  if (!live.length) m.push({ id: 'none', text: 'No mandatory requirements recorded. Import and confirm a source first.', link: `/app/opportunities/${oppId}` });
  const e = live.filter(r => r.needsEvidence && !hasValidEvidence(s, r, now)).map(r => {
    const l = linked(s, r); return { id: `ev-${r.id}`, text: `${r.code}: ${l.length ? l.map(x => `${x.id} is ${evidenceValidity(x, now, r.evidenceCategory).toLowerCase()}`).join(', ') : 'no evidence linked'}`, link: reqLink(r) };
  });
  const p = secs.filter(x => !sectionComplete(x)).map(x => ({ id: `sec-${x.key}`, text: `${x.title}: empty, too short or contains a placeholder`, link: `/app/studio?opp=${oppId}&section=${x.key}` }));
  if (!secs.length) p.push({ id: 'nosec', text: 'No proposal sections exist', link: `/app/studio?opp=${oppId}` });
  const a: Blocker[] = live.filter(r => !reqApproved(s, r)).map(r => ({ id: `app-${r.id}`, text: `${r.code}: human approval outstanding (${r.status})`, link: reqLink(r) }));
  const fresh = sub?.approval?.decision === 'Approved' && sub.approval.fingerprint === caseFingerprint(s, oppId);
  if (!fresh) a.push({ id: 'final', text: sub?.approval?.decision === 'Approved' ? 'Final approval is stale because content changed after sign-off' : 'Final proposal approval has not been given', link: `/app/studio?opp=${oppId}` });
  const d = !!opp.deadline && Date.parse(opp.deadline) > now;
  const one = (id: string, text: string): Blocker[] => [{ id, text, link: `/app/submissions?opp=${oppId}` }];
  return [
    { id: 'responses', label: 'Mandatory responses complete', ok: !m.length, detail: `${live.filter(responseComplete).length} of ${live.length}`, blockers: m },
    { id: 'evidence', label: 'Required evidence verified and current', ok: !e.length, detail: e.length ? `${e.length} invalid` : 'All valid', blockers: e },
    { id: 'proposal', label: 'Proposal sections complete', ok: !p.length, detail: `${secs.filter(sectionComplete).length} of ${secs.length}`, blockers: p },
    { id: 'approval', label: 'Human approvals current', ok: !a.length, detail: a.length ? `${a.length} outstanding` : 'Signed off', blockers: a },
    { id: 'attachments', label: 'Attachments assembled', ok: !!sub?.attachments, detail: 'Manual confirmation', manual: 'attachments', blockers: sub?.attachments ? [] : one('att', 'Attachments have not been confirmed') },
    { id: 'deadline', label: 'Deadline is set and in the future', ok: d, detail: opp.deadline ? 'Checked against the current time' : 'No deadline', blockers: d ? [] : [{ id: 'dl', text: opp.deadline ? 'The submission deadline has passed' : 'No deadline recorded', link: `/app/opportunities/${oppId}` }] },
    { id: 'instructions', label: 'Submission instructions read and followed', ok: !!sub?.instructions, detail: 'Manual confirmation', manual: 'instructions', blockers: sub?.instructions ? [] : one('ins', 'Submission instructions have not been confirmed') },
  ];
}
export const blockers = (s: State, oppId: string, now = Date.now()) => checklist(s, oppId, now).flatMap(c => c.blockers);
export const TRANSITIONS: Record<OppStatus, OppStatus[]> = {
  Draft: ['In Review', 'Archived'], 'In Review': ['Changes Requested', 'Approved'], 'Changes Requested': ['In Review', 'Archived'], Approved: ['Ready to Submit', 'Changes Requested'],
  'Ready to Submit': ['Submitted', 'Changes Requested'], Submitted: ['Awarded', 'Declined', 'Archived'], Awarded: ['Archived'], Declined: ['Archived'], Archived: [],
};
export const LOCKED: OppStatus[] = ['Submitted', 'Awarded', 'Declined', 'Archived'];
export function transitionError(s: State, oppId: string, to: OppStatus, now = Date.now()): string | null {
  const o = s.opportunities.find(x => x.id === oppId); if (!o) return 'Unknown opportunity';
  if (!TRANSITIONS[o.status].includes(to)) return `${o.status} cannot move to ${to}`;
  if (to === 'Ready to Submit' || to === 'Submitted') { const b = blockers(s, oppId, now); if (b.length) return `${b.length} blocker${b.length > 1 ? 's' : ''} must be cleared first: ${b[0].text}`; }
  return null;
}

/* ---------- impact simulator: same readiness() on a copied state ---------- */
export interface GapAction { id: string; label: string; detail: string; link: string; gain: number; apply: (d: State) => void }
export function gapActions(s: State, oppId: string): GapAction[] {
  const base = readiness(s, oppId).score ?? 0; const out: Omit<GapAction, 'gain'>[] = [];
  const upd = (id: string, f: (r: Requirement, d: State) => void) => (d: State) => f(d.requirements.find(r => r.id === id)!, d);
  const live = s.requirements.filter(r => r.oppId === oppId && r.mandatory && r.status !== 'Justified N/A');
  for (const r of live) {
    if (r.needsEvidence && !hasValidEvidence(s, r)) {
      const c = rankEvidence(s, r.quote, r.evidenceCategory, 8).find(x => evidenceValidity(x.evidence, Date.now(), r.evidenceCategory) === 'Valid' && (r.evidenceCategory || x.score >= 6));
      out.push({ id: `ev-${r.id}`, label: c ? `Link ${c.evidence.id} to ${r.code}` : `Provide verified evidence for ${r.code}`, detail: c ? c.evidence.title : r.summary, link: reqLink(r), apply: upd(r.id, (x, d) => {
        if (c) x.evidenceIds = [c.evidence.id];
        else { const id = `SIM-${r.code}`; d.evidence.push({ id, title: 'Simulated', content: '', category: r.evidenceCategory ?? 'Policy', tags: [], source: 'Simulation', verification: 'Verified', verifiedBy: null, validFrom: '2000-01-01', validTo: null, createdAt: '', updatedAt: '' }); x.evidenceIds = [id]; }
      }) });
    }
    if (!responseComplete(r)) out.push({ id: `re-${r.id}`, label: `Complete the ${r.code} response`, detail: r.summary, link: reqLink(r), apply: upd(r.id, x => { x.response = 'Simulated complete response for projection only.'; }) });
  }
  for (const p of s.proposals.find(x => x.oppId === oppId)?.sections ?? []) if (!sectionComplete(p)) out.push({ id: `sec-${p.key}`, label: `Finish “${p.title}”`, detail: 'Remove placeholders and complete the section', link: `/app/studio?opp=${oppId}&section=${p.key}`, apply: d => { d.proposals.find(x => x.oppId === oppId)!.sections.find(x => x.key === p.key)!.content = 'Simulated complete section used only for the readiness projection, never saved.'; } });
  const un = live.filter(r => !reqApproved(s, r));
  if (un.length) out.push({ id: 'zz-approve', label: `Approve ${un.length} outstanding requirement${un.length > 1 ? 's' : ''}`, detail: un.map(r => r.code).join(', '), link: `/app/compliance?opp=${oppId}`, apply: d => un.forEach(u => { const r = d.requirements.find(x => x.id === u.id)!; r.status = 'Approved'; r.review = { decision: 'Approved', by: '', at: '', reason: '', fingerprint: reqFingerprint(d, r) }; }) });
  const sub = s.submissions.find(x => x.oppId === oppId);
  if (sub && !sub.attachments) out.push({ id: 'att', label: 'Confirm attachments', detail: 'Manual checklist item', link: `/app/submissions?opp=${oppId}`, apply: d => { d.submissions.find(x => x.oppId === oppId)!.attachments = true; } });
  if (sub && !sub.instructions) out.push({ id: 'ins', label: 'Confirm submission instructions', detail: 'Manual checklist item', link: `/app/submissions?opp=${oppId}`, apply: d => { d.submissions.find(x => x.oppId === oppId)!.instructions = true; } });
  if (sub && !(sub.approval?.decision === 'Approved' && sub.approval.fingerprint === caseFingerprint(s, oppId))) out.push({ id: 'zzz-final', label: 'Give final proposal approval', detail: 'Reviewer decision on the whole case', link: `/app/studio?opp=${oppId}`, apply: d => { d.submissions.find(x => x.oppId === oppId)!.approval = { decision: 'Approved', by: '', at: '', reason: '', stale: false, fingerprint: caseFingerprint(d, oppId) }; } });
  return out.map(a => ({ ...a, gain: Math.round(((project(s, oppId, [a]).score ?? 0) - base) * 10) / 10 })).sort((a, b) => b.gain - a.gain);
}
/** Applies actions to a deep copy. Approvals run last so their fingerprints cover the simulated content. */
export function project(s: State, oppId: string, actions: Pick<GapAction, 'id' | 'apply'>[]): Readiness {
  const d = structuredClone(s); [...actions].sort((a, b) => Number(a.id.startsWith('zz')) - Number(b.id.startsWith('zz')) || a.id.localeCompare(b.id)).forEach(a => a.apply(d)); return readiness(d, oppId);
}

/* ---------- retrieval ---------- */
const STOP = new Set('the and for with that this must shall should from have will their into are any all not each least one than our its which how who what when where being been under over within can may proposal proposals applicants applicant provide include describe submit bidder bidders supplier'.split(' '));
export const tokens = (t: string) => [...new Set((t.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? []).filter(w => !STOP.has(w)).map(w => w.replace(/(ing|ed|es|s)$/, '')))];
export interface Ranked { evidence: Evidence; score: number; why: string[] }
export function rankEvidence(s: State, query: string, category: string | null, limit = 6, now = Date.now()): Ranked[] {
  const q = tokens(query);
  return s.evidence.map(e => {
    const why: string[] = []; let score = 0;
    const hits = q.filter(w => tokens(`${e.title} ${e.content}`).includes(w)); if (hits.length) { score += Math.min(6, hits.length * 1.5); why.push(`keywords: ${hits.slice(0, 4).join(', ')}`); }
    const tag = e.tags.filter(t => tokens(t).some(w => q.includes(w))); if (tag.length) { score += tag.length * 2; why.push(`tags: ${tag.join(', ')}`); }
    if (category && e.category === category) { score += 5; why.push(`category: ${category}`); }
    const v = evidenceValidity(e, now);
    if (score > 0) { if (v === 'Valid') { score += 2; why.push('verified and current'); } else { score -= 5; why.push(v.toLowerCase()); } }
    return { evidence: e, score, why };
  }).filter(r => r.score > 0).sort((a, b) => b.score - a.score || a.evidence.id.localeCompare(b.evidence.id)).slice(0, limit);
}
export function similar(a: string, b: string) { const x = tokens(a), y = tokens(b); if (!x.length || !y.length) return 0; const i = x.filter(w => y.includes(w)).length; return i / (x.length + y.length - i); }

/* ---------- source parsing, grounding and deterministic extraction ---------- */
export function parseSections(text: string): Section[] {
  const out: Section[] = []; let page = 1, para = 0;
  for (const raw of text.replace(/\r/g, '').replace(/\f/g, '\n[Page +]\n').split('\n')) {
    const line = raw.trim(); if (!line) continue;
    const pm = line.match(/^\[page (\d+|\+)\]$/i); if (pm) { page = pm[1] === '+' ? page + 1 : +pm[1]; continue; }
    const n = line.match(/^(\d+(?:\.\d+)+|\d+\.)\s+(.*)$/);
    const last = out.at(-1);
    if (n) out.push({ page, ref: n[1].replace(/\.$/, ''), text: n[2] });
    else if (last && last.page === page && /^\d+\.\d/.test(last.ref) && !/[.:;।]$/.test(last.text)) last.text += ' ' + line;
    else out.push({ page, ref: `¶${++para}`, text: line });
  }
  return out;
}
export function ground(quote: string, sections: Section[]): Section | null {
  const q = norm(quote); if (q.length < 12) return null;
  return sections.find(s => norm(s.text).includes(q)) ?? null;
}
export function zonedToUtc(date: string, time: string, tz: string): string | null {
  const guess = Date.parse(`${date}T${time}:00Z`); if (Number.isNaN(guess)) return null;
  try {
    const off = (t: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(t).map(x => [x.type, x.value])); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t; };
    const first = guess - off(guess); return new Date(guess - off(first)).toISOString();
  } catch { return null; }
}
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
/** Reads a date only when the text states one explicitly. Never infers a missing date. */
export function findDeadline(text: string, tz: string): { text: string; iso: string | null; tz: string } {
  const line = text.split(/\n|(?<=\.)\s/).find(l => /deadline|closing date|due (date|by)|no later than/i.test(l) && /\d{4}/.test(l) && /\d{4}-\d\d-\d\d|\d{1,2}\s+[A-Za-z]+\s+\d{4}/.test(l)); if (!line) return { text: '', iso: null, tz };
  let date = line.match(/\d{4}-\d\d-\d\d/)?.[0] ?? '';
  if (!date) { const m = line.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/); const i = m ? MONTHS.findIndex(x => x.startsWith(m[2].toLowerCase().slice(0, 3))) : -1; if (m && i >= 0) date = `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  const zone = line.match(/\b[A-Z][a-z]+\/[A-Z][A-Za-z_]+/)?.[0] ?? tz; const time = line.match(/\b([01]\d|2[0-3]):[0-5]\d\b/)?.[0];
  return { text: line.trim(), iso: date && time ? zonedToUtc(date, time, zone) : null, tz: zone };
}
export function categorize(t: string): string {
  const x = t.toLowerCase();
  if (/data protection|personal data|privacy|safeguard|security polic|confidential/.test(x)) return 'Data protection';
  if (/budget|audited|financ|price|pricing|cost|insurance|turnover/.test(x)) return 'Financial';
  if (/team lead|curriculum|personnel|staff|trainer|engineer|manager must|\bcv\b/.test(x)) return 'Team';
  if (/monitoring|indicator|baseline|reporting|kpi/.test(x)) return 'Monitoring';
  if (/registered|registration|experience|eligib|licen[cs]e/.test(x)) return 'Eligibility';
  if (/words|submit|portal|annex|declaration|format|copies/.test(x)) return 'Submission';
  return 'Technical';
}
export function metadata(text: string, tz = 'Asia/Dhaka') {
  const m = text.match(/\b(USD|EUR|GBP|BDT|INR|AED)\s?([\d,]{4,})/); const d = findDeadline(text, tz); const w = text.match(/not exceed ([\d,]+) words/i);
  return { budget: m ? +m[2].replace(/,/g, '') : null, currency: m?.[1] ?? 'USD', deadlineText: d.text, deadline: d.iso, timezone: d.tz, wordLimit: w ? +w[1].replace(/,/g, '') : null,
    issuer: text.match(/^\s*(?:issuer|funder|buyer|client)\s*:\s*(.+)$/im)?.[1].trim() ?? '', title: text.match(/^\s*title\s*:\s*(.+)$/im)?.[1].trim() ?? text.split('\n').map(l => l.trim()).find(l => l && !/^\[page/i.test(l))?.slice(0, 140) ?? '' };
}
export function clarify(e: Pick<Extraction, 'deadline' | 'deadlineText' | 'issuer' | 'budget' | 'requirements'>): string[] {
  const c: string[] = [];
  if (!e.deadline) c.push(e.deadlineText ? 'A deadline was found without a complete date and time. Confirm it with the issuer.' : 'No submission deadline is stated in this source. Confirm it before planning.');
  if (!e.issuer) c.push('The issuing organization is not stated.'); if (!e.budget) c.push('No budget ceiling is stated.');
  const u = e.requirements.filter(r => !r.grounded).length; if (u) c.push(`${u} item(s) could not be matched to the source and are excluded until you correct the excerpt.`);
  return c;
}
export function extractDeterministic(text: string, tz = 'Asia/Dhaka'): Extraction {
  const sections = parseSections(text); const requirements: ExtractedReq[] = []; const criteria: string[] = [], attachments: string[] = [], instructions: string[] = [], risks: string[] = [];
  for (const s of sections) {
    const t = s.text;
    if (/evaluation criteria|award criteria|\bpoints\b/i.test(t)) { criteria.push(t); continue; }
    if (/rejected|disqualif|penalt|will not be accepted/i.test(t)) risks.push(t);
    if (/annex|signed|certificate|declaration|curriculum/i.test(t)) attachments.push(t);
    const hard = /\b(must|shall|required to|mandatory)\b/i.test(t) || /অবশ্যই/.test(t), soft = /\b(should|may include|desirable|preferred|encouraged)\b/i.test(t);
    if (!hard && !soft) continue;
    if (/submit|portal|deadline/i.test(t)) instructions.push(t);
    const quote = t.length > 420 ? (t.match(/[^.।]*(?:must|shall|required|should|অবশ্যই)[^.।]*[.।]?/i)?.[0] ?? t).trim() : t;
    requirements.push({ quote, sectionRef: s.ref, page: s.page, category: categorize(t), mandatory: hard, priority: hard ? 'High' : 'Medium', summary: quote.replace(/^(applicants?|proposals?|bidders?|suppliers?|the)\s+/i, '').replace(/^(must|shall|should)\s+/i, '').split(/(?<=[a-z)])\.\s|,\s(?:and|evidenced)/)[0].replace(/^(.{40,120})\s.{0,}$/s, (all, head: string) => all.length <= 125 ? all : head.split(/,\s(?=[^,]*$)/)[0]).replace(/^./, c => c.toUpperCase()).replace(/\.$/, ''), uncertainty: '', grounded: true });
  }
  const m = metadata(text, tz); const e = { ...m, requirements, criteria, attachments, instructions, risks, clarifications: [] as string[] }; e.clarifications = clarify(e); return e;
}
export const requiredEvidence = (q: string, cat: string) => ({ needsEvidence: cat !== 'Submission', evidenceCategory: /audited/i.test(q) ? 'Audited accounts' : /registration certificate|legally registered/i.test(q) ? 'Registration' : null });

/* ---------- deterministic drafting ---------- */
export function sectionInputs(s: State, oppId: string, key: string) {
  const cats = SECTIONS.find(x => x[0] === key)![2]; const reqs = s.requirements.filter(r => r.oppId === oppId && r.status !== 'Justified N/A' && cats.includes(r.category));
  const direct = reqs.flatMap(r => linked(s, r).filter(e => evidenceValidity(e, Date.now(), r.evidenceCategory) === 'Valid'));
  const ranked = rankEvidence(s, `${SECTIONS.find(x => x[0] === key)![1]} ${reqs.map(r => r.quote).join(' ')}`, null, 6).filter(r => r.score >= 8).map(r => r.evidence).filter(e => evidenceValidity(e) === 'Valid');
  return { reqs, evidence: [...new Map([...direct, ...ranked].map(e => [e.id, e])).values()].slice(0, 8) };
}
export function draftDeterministic(s: State, oppId: string, key: string): string {
  const o = s.opportunities.find(x => x.id === oppId)!; const { reqs, evidence } = sectionInputs(s, oppId, key); const out: string[] = [];
  const cite = (r: Requirement) => { const l = linked(s, r).filter(e => evidenceValidity(e, Date.now(), r.evidenceCategory) === 'Valid'); return `[${r.code}]${l.map(e => ` [${e.id}]`).join('')}`; };
  const line = (r: Requirement) => !responseComplete(r) ? `${r.summary}: [INPUT REQUIRED] [${r.code}]` : r.needsEvidence && r.mandatory && !hasValidEvidence(s, r) ? `${r.response} [EVIDENCE REQUIRED] [${r.code}]` : `${r.response} ${cite(r)}`;
  if (key === 'summary') out.push(`${s.workspace.name} submits this proposal to ${o.issuer || '[INPUT REQUIRED]'} for ${o.title}.`);
  if (key === 'understanding') out.push(`The opportunity “${o.title}” issued by ${o.issuer || '[INPUT REQUIRED]'} sets ${reqs.length} requirements relevant to delivery and submission. Our reading of each is set out below.`);
  if (key === 'budget') out.push(o.budget ? `The source states a ceiling of ${o.currency} ${o.budget.toLocaleString('en-US')}. Line-item costs: [INPUT REQUIRED].` : 'No budget ceiling was found in the source: [INPUT REQUIRED].');
  if (key === 'compliance') { out.push('Compliance position for every requirement in the matrix:'); reqs.forEach(r => out.push(`- ${r.summary}: ${responseComplete(r) && (!r.needsEvidence || hasValidEvidence(s, r)) ? 'addressed' : '[EVIDENCE REQUIRED]'} ${cite(r)}`)); return out.join('\n'); }
  if (!reqs.length) out.push('[INPUT REQUIRED] No extracted requirement maps to this section.');
  (key === 'summary' ? reqs.slice(0, 4) : reqs).forEach(r => out.push(line(r)));
  if (key !== 'summary' && evidence.length) { const used = out.join(' '); evidence.filter(e => !used.includes(`[${e.id}]`)).slice(0, 2).forEach(e => out.push(`Supporting record: ${e.content} [${e.id}]`)); }
  return out.join('\n\n');
}
export function checkCitations(text: string, s: State, oppId: string) {
  const cites = [...text.matchAll(/\[((?:R|E)-\d+)\]/g)].map(m => m[1]); const ok = new Set([...s.requirements.filter(r => r.oppId === oppId).map(r => r.code), ...s.evidence.map(e => e.id)]);
  return { cites: [...new Set(cites)], unknown: [...new Set(cites.filter(c => !ok.has(c)))] };
}

/* ---------- compliance review rules ---------- */
export function auditCase(s: State, oppId: string, now = Date.now()): Finding[] {
  const o = s.opportunities.find(x => x.id === oppId); if (!o) return []; const f: Finding[] = [];
  const add = (id: string, severity: Finding['severity'], kind: string, text: string, link: string) => f.push({ id: `${oppId}:${id}`, severity, kind, text, link, origin: 'Rule' });
  for (const r of s.requirements.filter(r => r.oppId === oppId && r.status !== 'Justified N/A')) {
    const l = linked(s, r);
    if (r.mandatory && !responseComplete(r)) add(`resp-${r.code}`, 'Critical', 'Missing response', `${r.code} is mandatory and has no complete response.`, reqLink(r));
    if (r.needsEvidence && r.mandatory && !l.length) add(`noev-${r.code}`, 'Critical', 'Missing evidence', `${r.code} has no linked evidence.`, reqLink(r));
    for (const e of l) { const v = evidenceValidity(e, now, r.evidenceCategory); if (v !== 'Valid') add(`ev-${r.code}-${e.id}`, r.mandatory && !hasValidEvidence(s, r, now) ? 'Critical' : 'Medium', v === 'Expired' ? 'Expired evidence' : 'Invalid evidence', `${e.id} linked to ${r.code} is ${v.toLowerCase()}.`, reqLink(r)); else if (o.deadline && e.validTo && Date.parse(e.validTo) < Date.parse(o.deadline)) add(`exp-${r.code}-${e.id}`, 'High', 'Expires before deadline', `${e.id} linked to ${r.code} expires before the submission deadline.`, reqLink(r)); }
    if (!r.ownerId) add(`own-${r.code}`, 'High', 'Unassigned', `${r.code} has no owner.`, reqLink(r));
    if (r.dueDate && Date.parse(r.dueDate) < now && r.status !== 'Approved') add(`due-${r.code}`, 'High', 'Overdue', `${r.code} passed its internal due date.`, reqLink(r));
    if (r.status === 'Ready for Review') add(`rev-${r.code}`, 'Medium', 'Pending review', `${r.code} is waiting for a reviewer decision.`, reqLink(r));
    if (r.uncertainty) add(`unc-${r.code}`, 'Medium', 'Needs clarification', `${r.code}: ${r.uncertainty}`, reqLink(r));
  }
  const secs = s.proposals.find(p => p.oppId === oppId)?.sections ?? []; const link = (k: string) => `/app/studio?opp=${oppId}&section=${k}`;
  for (const p of secs) {
    if (!p.content.trim()) { add(`empty-${p.key}`, 'High', 'Empty section', `${p.title} has no content.`, link(p.key)); continue; }
    if (PLACEHOLDER.test(p.content)) add(`ph-${p.key}`, 'High', 'Placeholder', `${p.title} still contains a required-input marker.`, link(p.key));
    const c = checkCitations(p.content, s, oppId);
    if (c.unknown.length) add(`cit-${p.key}`, 'High', 'Unknown citation', `${p.title} cites ${c.unknown.join(', ')}, which do not exist here.`, link(p.key));
    if (!c.cites.length) add(`nocit-${p.key}`, 'Medium', 'Unsupported section', `${p.title} has no citation to a requirement or evidence record.`, link(p.key));
    for (const id of c.cites.filter(x => x.startsWith('E-'))) { const e = s.evidence.find(x => x.id === id); if (e && evidenceValidity(e, now) !== 'Valid') add(`citev-${p.key}-${id}`, 'High', 'Invalid evidence cited', `${p.title} cites ${id}, which is ${evidenceValidity(e, now).toLowerCase()}.`, link(p.key)); }
    if (o.budget) for (const m of p.content.matchAll(new RegExp(`${o.currency}\\s?([\\d,]{4,})`, 'g'))) if (+m[1].replace(/,/g, '') > o.budget) add(`bud-${p.key}`, 'Critical', 'Conflicting figure', `${p.title} states ${m[0]}, above the ceiling of ${o.currency} ${o.budget.toLocaleString('en-US')}.`, link(p.key));
  }
  const words = secs.reduce((a, p) => a + wordCount(p.content), 0); if (o.wordLimit && words > o.wordLimit) add('words', 'High', 'Length limit', `Proposal is ${words} words; the source limit is ${o.wordLimit}.`, link(secs[0]?.key ?? 'summary'));
  const sub = s.submissions.find(x => x.oppId === oppId); if (sub?.approval?.decision === 'Approved' && sub.approval.fingerprint !== caseFingerprint(s, oppId)) add('stale', 'Critical', 'Stale approval', 'Content changed after final approval.', `/app/studio?opp=${oppId}`);
  if (!o.deadline) add('nodl', 'High', 'Deadline risk', 'No confirmed deadline.', `/app/opportunities/${oppId}`); else { const d = (Date.parse(o.deadline) - now) / DAY; if (d < 0) add('past', 'Critical', 'Deadline risk', 'The submission deadline has passed.', `/app/opportunities/${oppId}`); else if (d < 7) add('soon', 'High', 'Deadline risk', `Only ${Math.ceil(d)} day(s) remain before the deadline.`, `/app/opportunities/${oppId}`); }
  const rank = { Critical: 0, High: 1, Medium: 2, Low: 3 }; return f.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/* ---------- misc ---------- */
export const autonomyAllows = (a: Autonomy, what: 'apply-draft' | 'auto-reminders') => what === 'apply-draft' ? a !== 'Assist' : a === 'Controlled Automation';
export function diffLines(a: string, b: string): { t: '=' | '-' | '+'; s: string }[] {
  const split = (x: string) => x.split(/\n+|(?<=[.!?])\s+/).filter(Boolean), x = split(a), y = split(b); const L = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const o: { t: '=' | '-' | '+'; s: string }[] = []; let i = 0, j = 0;
  while (i < x.length || j < y.length) { if (i < x.length && j < y.length && x[i] === y[j]) { o.push({ t: '=', s: x[i] }); i++; j++; } else if (j >= y.length || (i < x.length && L[i + 1][j] >= L[i][j + 1])) o.push({ t: '-', s: x[i++] }); else o.push({ t: '+', s: y[j++] }); }
  return o;
}
export const money = (n: number | null, c: string, locale = 'en-US') => { if (n === null) return 'Not stated'; try { return new Intl.NumberFormat(locale, { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(n); } catch { return `${c} ${n}`; } };
export const when = (iso: string | null, tz: string, time = true) => { if (!iso) return 'Not set'; try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: '2-digit', month: 'short', year: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' } : {}) }).format(new Date(iso)); } catch { return iso; } };
export const daysLeft = (iso: string | null, now = Date.now()) => iso ? Math.ceil((Date.parse(iso) - now) / DAY) : null;
export const oppById = (s: State, id: string): Opportunity | undefined => s.opportunities.find(o => o.id === id);
