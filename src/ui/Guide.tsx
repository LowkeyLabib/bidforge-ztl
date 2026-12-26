import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Btn, Card, Score } from './kit';
import { hasValidEvidence, readiness } from '../lib/logic';
import { decideRequirement, linkEvidence, requestReview } from '../lib/actions';
import { switchMember, useStore } from '../lib/store';
import type { State } from '../lib/types';
const G = 'digital-skills', W = 'smart-water';
export function steps(s: State) {
  const r = s.requirements.find(x => x.oppId === G && x.code === 'R-04'), w = s.opportunities.find(o => o.id === W); const ev = (f: (e: State['events'][number]) => boolean) => s.events.some(e => !e.seeded && e.outcome === 'Success' && f(e)); if (!r || !w) return [];
  const reviewed = r.status === 'Approved', linked = hasValidEvidence(s, r), asked = reviewed || r.status === 'Ready for Review';
  return [
    { t: 'Analyse the numbered source', d: 'Run extraction on the sample grant and compare each excerpt with its clause.', done: ev(e => e.action === 'ai.extraction'), to: `/app/opportunities/${G}?tab=ingest`, cta: 'Open source' },
    { t: 'See the impact of the R-04 gap', d: 'Audited accounts E-03 have expired. Preview the gain before changing anything.', done: linked, to: `/app?opp=${G}&impact=1`, cta: 'See impact' },
    { t: 'Link the current accounts, E-04', d: 'Replace the expired record and watch the score move.', done: linked, act: () => { switchMember('m-nadia'); linkEvidence(r.id, 'E-04', 'E-03'); }, cta: 'Link E-04', to: `/app/compliance?opp=${G}&req=${r.id}` },
    { t: 'Request a review of R-04', d: 'The manager asks for a human decision.', done: asked, act: () => { switchMember('m-nadia'); requestReview(r.id); }, cta: 'Request review', to: `/app/compliance?opp=${G}&req=${r.id}`, off: !linked },
    { t: 'Approve R-04 as the reviewer', d: 'This switches the visible role to Daniel Okafor, Reviewer.', done: reviewed, act: () => { switchMember('m-daniel'); decideRequirement(r.id, true, 'Current audited accounts meet clause 4.1'); }, cta: 'Approve as reviewer', to: `/app/compliance?opp=${G}&req=${r.id}`, off: !asked },
    { t: 'Draft a cited section', d: 'Generate Risks and safeguards, inspect the citations, then apply it.', done: ev(e => e.action === 'ai.draft'), to: `/app/studio?opp=${G}&section=risks`, cta: 'Open studio' },
    { t: 'Finish the near-ready case', d: 'Give final approval to Municipal Smart Water, confirm two manual checks and move it to Ready to Submit.', done: ['Ready to Submit', 'Submitted', 'Awarded'].includes(w.status), to: `/app/submissions?opp=${W}`, cta: 'Open submission' },
    { t: 'Export and inspect the audit trail', d: 'Download the matrix or proposal, then find that export in the timeline.', done: ev(e => e.action === 'export.created'), to: `/app/submissions?opp=${W}&tab=exports`, cta: 'Open exports' },
  ];
}
export default function Guide() {
  const { state, me } = useStore(); const list = steps(state); const n = list.findIndex(x => !x.done);
  return <Card title="Guided case" action={<span className="hint tn">{list.filter(x => x.done).length} of {list.length} complete</span>}><div className="guide-score"><Score r={readiness(state, G)} /><span className="hint">Digital Skills Access Initiative. Acting as {me.name}, {me.role}.</span></div><ol className="guide">{list.map((x, i) => <li key={x.t} className={x.done ? 'done' : i === n ? 'now' : ''}><span className="dot">{x.done ? <Check size={14} /> : i + 1}</span><div><b>{x.t}</b><p>{x.d}</p></div><div className="row">{x.act && !x.done && <Btn kind={i === n ? 'primary' : 'plain'} disabled={x.off} onClick={x.act}>{x.cta}</Btn>}{x.to && <Link className={`btn ${!x.act && i === n ? 'primary' : 'quiet'}`} to={x.to}>{x.act ? 'Inspect' : x.cta}</Link>}</div></li>)}</ol></Card>;
}
