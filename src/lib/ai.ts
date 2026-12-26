import type { AiMeta, Extraction, Finding, Section, State } from './types';
import { auditCase, clarify, draftDeterministic, evidenceValidity, extractDeterministic, linked, metadata, reqLink, sectionInputs } from './logic';

const WHY: Record<string, string> = { quota: 'Gemini quota reached', throttled: 'Rate limit reached, try again in a minute', not_configured: 'Gemini is not configured on this deployment', timeout: 'Gemini timed out', invalid_output: 'Gemini output failed validation', key_rejected: 'Gemini rejected the server key', model_unavailable: 'Gemini model unavailable', provider_error: 'Gemini returned an error', network: 'The AI service could not be reached', disabled: 'AI is switched off by workspace policy', too_large: 'The input is too large for one AI run', invalid_input: 'The AI service declined this input' };
interface Live<T> { mode: 'live'; model: string; durationMs: number; modelCalls: number; result: T }
async function post<T>(body: unknown): Promise<Live<T> | { mode: 'failed'; reason: string; modelCalls: number }> {
  try {
    const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(58000) });
    const j = await r.json().catch(() => null); if (r.ok && j?.mode === 'live') return j; return { mode: 'failed', reason: j?.error ?? 'network', modelCalls: j?.modelCalls ?? 0 };
  } catch { return { mode: 'failed', reason: 'network', modelCalls: 0 }; }
}
const run = <T>(s: State, body: unknown) => s.workspace.aiEnabled ? post<T>(body) : Promise.resolve({ mode: 'failed' as const, reason: 'disabled', modelCalls: 0 });
const meta = (r: Awaited<ReturnType<typeof post>>, roles: string[], tools: string[], sources: string[], t0: number, extra = ''): AiMeta => ({ mode: r.mode === 'live' ? 'live' : 'deterministic', model: r.mode === 'live' ? r.model : null, roles, tools, sources, durationMs: Date.now() - t0, modelCalls: r.modelCalls, note: r.mode === 'live' ? extra : `${WHY[r.reason] ?? 'AI unavailable'}. Deterministic result used.` });

export async function runExtract(s: State, text: string, sections: Section[], tz: string): Promise<{ data: Extraction; ai: AiMeta }> {
  const t0 = Date.now(); const base = extractDeterministic(text, tz); const r = await run<Omit<Extraction, 'clarifications'>>(s, { task: 'extract', sections });
  const tools = ['section parser', 'date and budget reader', 'source quote matcher'];
  if (r.mode !== 'live') return { data: base, ai: meta(r, ['Opportunity Analyst', 'Submission Supervisor'], tools, sections.map(x => x.ref).slice(0, 30), t0) };
  const m = metadata(text, tz); const data: Extraction = { ...m, ...r.result, title: r.result.title || m.title, issuer: r.result.issuer || m.issuer, clarifications: [] }; data.clarifications = clarify(data);
  const bad = data.requirements.filter(x => !x.grounded).length;
  return { data, ai: meta(r, ['Opportunity Analyst', 'Submission Supervisor'], tools, [...new Set(data.requirements.map(x => x.sectionRef).filter(Boolean))], t0, `${data.requirements.length - bad} quotes matched the source, ${bad} rejected`) };
}
const reqPayload = (s: State, oppId: string, only?: Set<string>) => s.requirements.filter(r => r.oppId === oppId && r.status !== 'Justified N/A' && (!only || only.has(r.id))).map(r => ({ code: r.code, quote: r.quote, response: r.response, status: r.status, evidence: linked(s, r).filter(e => evidenceValidity(e, Date.now(), r.evidenceCategory) === 'Valid').map(e => e.id) }));
const oppPayload = (s: State, oppId: string) => { const o = s.opportunities.find(x => x.id === oppId)!; return { title: o.title, issuer: o.issuer, budget: o.budget, currency: o.currency, organization: s.workspace.name }; };
export async function runDraft(s: State, oppId: string, keys: string[]): Promise<{ sections: { key: string; content: string; uncertainty: string }[]; ai: AiMeta }> {
  const t0 = Date.now(); const inputs = keys.map(k => sectionInputs(s, oppId, k)); const evidence = [...new Map(inputs.flatMap(i => i.evidence).map(e => [e.id, e])).values()].slice(0, 12); const ids = new Set(inputs.flatMap(i => i.reqs).map(r => r.id));
  const requirements = reqPayload(s, oppId, ids.size ? ids : undefined); const roles = ['Evidence Librarian', 'Proposal Writer', 'Submission Supervisor'], tools = ['evidence ranking', 'citation validator'], sources = [...requirements.map(r => r.code), ...evidence.map(e => e.id)];
  const fallback = () => keys.map(k => ({ key: k, content: draftDeterministic(s, oppId, k), uncertainty: '' }));
  const r = await run<{ sections: { key: string; content: string; uncertainty: string }[]; removedCitations: number }>(s, { task: 'draft', keys, requirements, evidence: evidence.map(e => ({ id: e.id, title: e.title, content: e.content, state: evidenceValidity(e) })), opportunity: oppPayload(s, oppId) });
  if (r.mode !== 'live') return { sections: fallback(), ai: meta(r, roles, [...tools, 'template composer'], sources, t0) };
  const missing = keys.filter(k => !r.result.sections.some(x => x.key === k)).map(k => ({ key: k, content: draftDeterministic(s, oppId, k), uncertainty: 'Template used because the model returned no content for this section.' }));
  return { sections: [...r.result.sections, ...missing], ai: meta(r, roles, tools, sources, t0, `${r.result.removedCitations} unknown citation(s) replaced${missing.length ? `, ${missing.length} section(s) from template` : ''}`) };
}
export async function runAudit(s: State, oppId: string): Promise<{ findings: Finding[]; ai: AiMeta }> {
  const t0 = Date.now(); const rules = auditCase(s, oppId); const p = s.proposals.find(x => x.oppId === oppId)!; const sections = p.sections.filter(x => x.content).map(x => ({ key: x.key, content: x.content }));
  const cited = new Set([...sections.flatMap(x => [...x.content.matchAll(/\[(E-\d+)\]/g)].map(m => m[1])), ...s.requirements.filter(r => r.oppId === oppId).flatMap(r => r.evidenceIds)]); const evidence = s.evidence.filter(e => cited.has(e.id)).slice(0, 12).map(e => ({ id: e.id, title: e.title, content: e.content, state: evidenceValidity(e) }));
  const r = await run<{ findings: { severity: Finding['severity']; kind: string; explanation: string; requirement: string; section: string; quote: string }[] }>(s, { task: 'audit', sections, requirements: reqPayload(s, oppId), evidence, opportunity: oppPayload(s, oppId) });
  const model: Finding[] = r.mode === 'live' ? r.result.findings.map((f, i) => { const q = s.requirements.find(x => x.oppId === oppId && x.code === f.requirement); return { id: `${oppId}:ai-${i}`, severity: f.severity, kind: f.kind || 'Review note', text: `${f.explanation}${f.quote ? ` “${f.quote}”` : ''}`, link: f.section ? `/app/studio?opp=${oppId}&section=${f.section}` : reqLink(q!), origin: 'Gemini' as const }; }) : [];
  return { findings: [...rules, ...model], ai: meta(r, ['Compliance Auditor', 'Submission Supervisor'], ['readiness rules', 'evidence validity', 'citation validator'], [...sections.map(x => x.key), ...evidence.map(e => e.id)], t0, `${rules.length} rule findings, ${model.length} model findings`) };
}
