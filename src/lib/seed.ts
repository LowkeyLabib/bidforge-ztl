import type { Event, Evidence, Member, OppStatus, Proposal, Requirement, ReqStatus, Role, State } from './types';
import { DAY, SECTIONS, extractDeterministic, reqFingerprint, requiredEvidence } from './logic';

const iso = (d: number, base = Date.now()) => new Date(base + d * DAY).toISOString();
const dateIn = (days: number, tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + days * DAY));

export const flagshipSource = (date = dateIn(34, 'Asia/Dhaka')) => `[Page 1]
Title: Digital Skills Access Initiative
Issuer: Horizon Learning Fund (fictional)
Reference: DSAI-DHK-01. Synthetic sample for demonstration.
1.1 The fund invites proposals to expand digital skills training for 2,400 young people and women across Dhaka Division.
1.2 এই অনুদান ঢাকা বিভাগের তরুণ ও নারীদের ডিজিটাল দক্ষতা উন্নয়নে সহায়তা করবে।
1.3 The submission deadline is ${date} 17:00 Asia/Dhaka.
1.4 The maximum grant amount is USD 250,000 for an implementation period of 18 months.
[Page 2]
2.1 Applicants must be legally registered in their country of operation and provide a current registration certificate.
2.2 Applicants must demonstrate at least three years of experience delivering digital skills or workforce training programmes.
3.1 Proposals must describe a training methodology covering online and in-person delivery for learners with limited connectivity.
[Page 3]
4.1 Applicants must submit audited financial statements for the most recently completed financial year, signed by a licensed external auditor. Accounts that are no longer current will not be accepted.
4.2 The budget must be presented in USD, must not exceed USD 250,000 and must cap indirect costs at 10 percent.
5.1 The team lead must hold at least five years of relevant programme management experience, evidenced by a signed curriculum vitae.
5.2 The team should include at least one trainer certified in accessible or inclusive learning.
[Page 4]
6.1 Applicants must provide a data protection policy describing how learner data is collected, stored, retained and deleted.
6.2 Applicants must provide a signed safeguarding policy covering work with young people and vulnerable adults.
7.1 Proposals must include a monitoring plan with measurable indicators, baselines and quarterly reporting.
7.2 Applicants should describe how learning results will be shared with local communities.
[Page 5]
8.1 The technical proposal must not exceed 3,000 words, excluding annexes.
8.2 Applicants must submit one PDF proposal, a signed declaration form and all annexes through the funder portal before the deadline.
8.3 Evaluation criteria: technical quality 40 points, experience 25 points, budget 20 points, monitoring 15 points.
8.4 Late or incomplete applications will be rejected without review.`;
const waterSource = (date: string) => `[Page 1]
Title: Municipal Smart Water Monitoring
Issuer: Port Vela Municipal Works (fictional)
1.1 The municipality seeks a supplier to monitor pressure and leakage across 60 water distribution points.
1.2 The submission deadline is ${date} 12:00 Europe/Lisbon.
1.3 The contract ceiling is EUR 480,000 over 24 months.
[Page 2]
2.1 Bidders must be legally registered and provide a current registration certificate.
2.2 The solution must report pressure readings at intervals of 15 minutes or less.
2.3 Bidders must submit audited financial statements for the most recently completed financial year.
3.1 Bidders must assign a project manager with at least five years of relevant experience and a signed curriculum vitae.
3.2 Bidders must provide a data protection policy covering all operational data.
3.3 Bidders must submit one PDF technical offer through the municipal portal.`;
const healthSource = (date: string) => `[Page 1]
Title: Sustainable Community Healthcare Logistics
Issuer: Northmoor Community Health Trust (fictional)
1.1 The trust seeks a supplier for low-emission delivery of medical supplies to 45 community clinics.
1.2 The submission deadline is ${date} 16:00 Europe/London.
1.3 The tender ceiling is GBP 175,000 for the first year.
2.1 Suppliers must be legally registered and provide a current registration certificate.
2.2 Suppliers must describe a temperature-controlled delivery method for vaccines and other cold-chain items.
2.3 Suppliers must provide a data protection policy covering patient delivery records.
2.4 Suppliers should present an emissions monitoring plan with quarterly reporting.`;

export const MEMBERS: Member[] = [
  { id: 'm-nadia', name: 'Nadia Rahman', role: 'Manager', department: 'Proposals', status: 'Active' },
  { id: 'm-arif', name: 'Arif Hossain', role: 'Contributor', department: 'Programmes', status: 'Active' },
  { id: 'm-sofia', name: 'Sofia Mendes', role: 'Contributor', department: 'Finance', status: 'Active' },
  { id: 'm-daniel', name: 'Daniel Okafor', role: 'Reviewer', department: 'Quality', status: 'Active' },
  { id: 'm-priya', name: 'Priya Sen', role: 'Admin', department: 'Operations', status: 'Active' },
];
const ev = (id: string, title: string, content: string, category: string, tags: string[], from: number, to: number | null, verified = true): Evidence => ({ id, title, content, category, tags, source: 'Synthetic sample record', verification: verified ? 'Verified' : 'Unverified', verifiedBy: verified ? 'Daniel Okafor' : null, validFrom: iso(from), validTo: to === null ? null : iso(to), createdAt: iso(from), updatedAt: iso(-20) });
const evidence = (): Evidence[] => [
  ev('E-01', 'Company registration certificate', 'Meridian Impact Labs is a registered consultancy. The certificate is current and lists its operating address in Dhaka.', 'Registration', ['registration', 'legal'], -500, 400),
  ev('E-02', 'Digital training delivery record', 'Between its founding and the last programme year, Meridian delivered four digital skills training programmes over five years, each with recorded attendance and completion.', 'Experience', ['training', 'digital skills'], -300, null),
  ev('E-03', 'Audited accounts, prior financial year', 'Audited financial statements for the prior financial year, signed by a licensed external auditor. Superseded by a newer set.', 'Audited accounts', ['audited', 'finance'], -760, -40),
  ev('E-04', 'Audited accounts, latest financial year', 'Audited financial statements for the most recently completed financial year, signed by a licensed external auditor with an unqualified opinion.', 'Audited accounts', ['audited', 'finance'], -30, 335),
  ev('E-05', 'Curriculum vitae, programme lead', 'The named programme lead has eight years of programme management experience. The curriculum vitae is signed and dated.', 'Credentials', ['curriculum', 'team lead', 'management'], -90, 275),
  ev('E-06', 'Monitoring and evaluation framework', 'Framework with measurable indicators, baseline survey tools, a quarterly reporting calendar and data quality checks.', 'Methodology', ['monitoring', 'indicators', 'reporting'], -200, null),
  ev('E-07', 'Data protection policy', 'Policy covering collection, storage, retention and deletion of personal and operational data, with a named responsible person.', 'Policy', ['data protection', 'privacy'], -150, 215),
  ev('E-08', 'Safeguarding policy, unsigned draft', 'Draft safeguarding policy for work with young people and vulnerable adults. Awaiting signature.', 'Policy', ['safeguarding'], -10, 355, false),
  ev('E-09', 'Blended learning method for low connectivity', 'Method combining in-person labs, downloadable lessons and SMS prompts for learners with limited connectivity.', 'Methodology', ['training', 'connectivity', 'online'], -240, null),
  ev('E-10', 'Cost control procedure', 'Internal procedure for budgets in multiple currencies. Indirect costs are capped at 10 percent for grant-funded work.', 'Financial', ['budget', 'indirect costs'], -180, 185),
  ev('E-11', 'Sensor telemetry pilot note', 'Pilot of pressure sensors that reported readings every 10 minutes across a test network, with battery and signal logs.', 'Experience', ['pressure', 'sensor', 'readings'], -210, null),
  ev('E-12', 'Temperature-controlled delivery method', 'Method for cold-chain delivery using insulated containers, temperature loggers and exception reporting for vaccines.', 'Methodology', ['cold-chain', 'vaccines', 'delivery'], -120, null),
];
type Fill = [owner: string | null, due: number | null, response: string, ev: string[], status: ReqStatus];
const F: Fill[] = [
  ['m-nadia', 9, 'Meridian is legally registered and holds a current registration certificate.', ['E-01'], 'Approved'],
  ['m-arif', 9, 'Meridian has delivered four digital skills training programmes over five years.', ['E-02'], 'Approved'],
  ['m-arif', 12, 'Training combines in-person labs with downloadable lessons and SMS prompts for learners with limited connectivity.', ['E-09'], 'Approved'],
  ['m-sofia', 5, 'Meridian submits audited financial statements signed by a licensed external auditor.', ['E-03'], 'Evidence Attached'],
  ['m-sofia', 11, 'The budget is presented in USD within the USD 250,000 ceiling, with indirect costs capped at 10 percent.', ['E-10'], 'Approved'],
  ['m-nadia', 10, 'The programme lead has eight years of programme management experience, shown in a signed curriculum vitae.', ['E-05'], 'Ready for Review'],
  ['m-arif', 16, '', [], 'Missing'],
  ['m-nadia', 12, 'Meridian applies a data protection policy covering collection, storage, retention and deletion of learner data.', ['E-07'], 'Approved'],
  [null, -2, '', [], 'Missing'],
  ['m-arif', 14, 'The monitoring plan uses measurable indicators, a baseline survey and quarterly reporting.', ['E-06'], 'Approved'],
  ['m-arif', 18, 'Results will be shared through open community sessions at each training site.', [], 'In Progress'],
  ['m-nadia', 20, 'The technical proposal is kept below 3,000 words, excluding annexes.', [], 'Approved'],
  ['m-nadia', 26, '', [], 'In Progress'],
];
const W: Fill[] = [
  ['m-nadia', 5, 'Meridian is legally registered and holds a current registration certificate.', ['E-01'], 'Approved'],
  ['m-arif', 5, 'Sensors report pressure readings every 10 minutes, inside the 15-minute limit.', ['E-11'], 'Approved'],
  ['m-sofia', 5, 'Meridian submits audited statements for the most recently completed financial year.', ['E-04'], 'Approved'],
  ['m-nadia', 6, 'The assigned project manager has eight years of management experience, shown in a signed curriculum vitae.', ['E-05'], 'Approved'],
  ['m-nadia', 6, 'Meridian applies a data protection policy covering operational data.', ['E-07'], 'Approved'],
  ['m-nadia', 7, 'One PDF technical offer will be submitted through the municipal portal by the bid manager.', [], 'Approved'],
];
const H: Fill[] = [
  ['m-nadia', 20, 'Meridian is legally registered and holds a current registration certificate.', ['E-01'], 'Evidence Attached'],
  ['m-arif', 21, '', [], 'Missing'], ['m-nadia', 22, '', [], 'Missing'], [null, 24, '', [], 'Missing'],
];
const flagDraft: Record<string, string> = {
  summary: 'Meridian Impact Labs proposes an 18-month programme to expand digital skills training for 2,400 young people and women across Dhaka Division. The programme combines in-person labs with low-connectivity learning [R-03] [E-09] and builds on five years of training delivery [R-02] [E-02].',
  organization: 'Meridian is a registered consultancy operating from Dhaka [R-01] [E-01]. It has delivered four digital skills training programmes over five years, with recorded attendance and completion [R-02] [E-02].',
  understanding: 'The fund seeks practical digital skills training that reaches learners with limited connectivity [R-03]. We understand that online and in-person delivery must work together, and that the technical proposal is limited to 3,000 words [R-12].',
  methodology: 'Learners attend in-person labs, continue with downloadable lessons and receive SMS prompts between sessions [R-03] [E-09]. Each cohort begins with a skills check so that trainers can adapt the pace.',
  implementation: 'Work runs in three phases over 18 months: preparation, delivery and consolidation. Site schedule and partner list: [INPUT REQUIRED] [R-03].',
  team: 'The programme lead has eight years of programme management experience [R-06] [E-05]. The inclusive learning trainer has not been named: [INPUT REQUIRED] [R-07].',
  monitoring: 'The monitoring plan uses measurable indicators, a baseline survey and quarterly reports to the fund [R-10] [E-06]. Data quality checks run before each report is issued.',
  budget: 'The budget is presented in USD with a ceiling of USD 250,000 and indirect costs capped at 10 percent [R-05] [E-10]. Line-item costs: [INPUT REQUIRED].',
  risks: '', compliance: '',
};
const waterDraft: Record<string, string> = {
  summary: 'Meridian Impact Labs offers pressure and leakage monitoring across 60 distribution points. Readings arrive every 10 minutes [R-02] [E-11] and are managed under a current data protection policy [R-05] [E-07].',
  organization: 'Meridian is a registered consultancy with a current certificate [R-01] [E-01] and audited statements for the latest financial year [R-03] [E-04].',
  understanding: 'The municipality needs dependable pressure readings at intervals of 15 minutes or less so that leaks are found early [R-02]. One PDF technical offer is required through the municipal portal [R-06].',
  methodology: 'Sensors are surveyed, installed and calibrated in batches. Each batch reports pressure readings every 10 minutes and is checked against a reference gauge before acceptance [R-02] [E-11].',
  implementation: 'The 24-month plan covers survey, phased installation, acceptance testing and supported operation. Each phase ends with a joint review against the 15-minute reading requirement [R-02].',
  team: 'The assigned project manager has eight years of management experience and a signed curriculum vitae [R-04] [E-05]. Field technicians report to the project manager.',
  monitoring: 'Service performance is tracked by reading interval, sensor availability and fault response, reported each quarter using the established monitoring framework [E-06] [R-02].',
  budget: 'The offer stays within the EUR 480,000 contract ceiling stated by the municipality. Financial standing is shown by audited statements for the latest year [R-03] [E-04].',
  risks: 'Signal loss is reduced through site surveys and battery and signal logs [E-11]. Operational data is protected through defined storage, retention and deletion rules [R-05] [E-07].',
  compliance: 'All six mandatory requirements are addressed: [R-01], [R-02], [R-03], [R-04], [R-05] and [R-06]. Supporting records are [E-01], [E-04], [E-05], [E-07] and [E-11].',
};
const ownerOf: Record<string, string> = { methodology: 'm-arif', implementation: 'm-arif', monitoring: 'm-arif', budget: 'm-sofia' };
const proposal = (oppId: string, d: Record<string, string>): Proposal => ({ id: `p-${oppId}`, oppId, sections: SECTIONS.map(([key, title]) => { const c = d[key] ?? ''; return { key, title, content: c, reqIds: [...c.matchAll(/\[(R-\d+)\]/g)].map(m => m[1]), evIds: [...c.matchAll(/\[(E-\d+)\]/g)].map(m => m[1]), ownerId: ownerOf[key] ?? 'm-nadia', versions: c ? [{ id: `v1-${key}`, content: c, at: iso(-3), by: 'Nadia Rahman', note: 'Seeded sample draft' }] : [], updatedAt: iso(-3) }; }) });

export function buildSeed(wsId: string): State {
  const s: State = {
    version: 1,
    workspace: { id: wsId, name: 'Meridian Impact Labs', description: 'Fictional international consultancy. All records are synthetic.', locale: 'en-GB', currency: 'USD', timezone: 'Asia/Dhaka', autonomy: 'Copilot', aiEnabled: true, createdAt: iso(-60) },
    members: structuredClone(MEMBERS), opportunities: [], documents: [], requirements: [], evidence: evidence(), proposals: [], tasks: [], comments: [], submissions: [], alerts: [], events: [],
  };
  const add = (id: string, src: string, type: 'Grant' | 'RFP' | 'Tender', country: string, status: OppStatus, fill: Fill[], draft: Record<string, string>, created: number, tz: string) => {
    const x = extractDeterministic(src, tz);
    s.opportunities.push({ id, title: x.title, issuer: x.issuer, type, country, budget: x.budget, currency: x.currency, deadline: x.deadline, timezone: x.timezone, ownerId: 'm-nadia', status, wordLimit: x.wordLimit, createdAt: iso(created), updatedAt: iso(-1) });
    s.documents.push({ id: `d-${id}`, oppId: id, filename: `${id}-source.txt`, text: src, sections: [], status: 'Processed', createdAt: iso(created) });
    x.requirements.forEach((r, i) => { const [ownerId, due, response, evidenceIds, st] = fill[i]; const need = requiredEvidence(r.quote, r.category);
      s.requirements.push({ id: `${id}-r${String(i + 1).padStart(2, '0')}`, oppId: id, code: `R-${String(i + 1).padStart(2, '0')}`, quote: r.quote, sectionRef: r.sectionRef, page: r.page, docId: `d-${id}`, summary: r.summary, category: r.category, mandatory: r.mandatory, priority: r.priority, ownerId, dueDate: due === null ? null : iso(due), response, evidenceIds, ...need, uncertainty: '', status: st, review: null, naReason: '', updatedAt: iso(-2) }); });
    s.proposals.push(proposal(id, draft));
    s.submissions.push({ id: `s-${id}`, oppId: id, attachments: false, instructions: false, approval: null, record: null, history: status === 'Draft' ? [] : [{ from: 'Draft', to: status, at: iso(-1), by: 'Nadia Rahman', reason: 'Seeded sample transition' }] });
  };
  add('digital-skills', flagshipSource(), 'Grant', 'Bangladesh', 'Draft', F, flagDraft, -12, 'Asia/Dhaka');
  add('smart-water', waterSource(dateIn(16, 'Europe/Lisbon')), 'RFP', 'Portugal', 'In Review', W, waterDraft, -25, 'Europe/Lisbon');
  add('health-logistics', healthSource(dateIn(48, 'Europe/London')), 'Tender', 'United Kingdom', 'Draft', H, {}, -4, 'Europe/London');
  for (const r of s.requirements) if (r.status === 'Approved') r.review = { decision: 'Approved', by: 'Daniel Okafor', at: iso(-2), reason: 'Meets the clause', fingerprint: reqFingerprint(s, r) };
  s.tasks = [
    { id: 't-1', oppId: 'digital-skills', title: 'Replace expired audited accounts', assigneeId: 'm-sofia', target: 'digital-skills-r04', due: iso(4), status: 'Open', createdBy: 'Nadia Rahman', createdAt: iso(-3) },
    { id: 't-2', oppId: 'digital-skills', title: 'Obtain signed safeguarding policy', assigneeId: 'm-arif', target: 'digital-skills-r09', due: iso(-1), status: 'Open', createdBy: 'Nadia Rahman', createdAt: iso(-5) },
    { id: 't-3', oppId: 'smart-water', title: 'Assemble annexes for the portal', assigneeId: 'm-nadia', target: 'smart-water', due: iso(8), status: 'Open', createdBy: 'Nadia Rahman', createdAt: iso(-2) },
  ];
  s.comments = [
    { id: 'c-1', oppId: 'digital-skills', target: 'digital-skills-r04', author: 'Sofia Mendes', text: 'E-03 is out of date. The latest audited accounts are in the library as E-04.', at: iso(-1), resolved: false },
    { id: 'c-2', oppId: 'digital-skills', target: 'digital-skills-r09', author: 'Daniel Okafor', text: 'We cannot approve this until the signed policy is on file.', at: iso(-1.4), resolved: false },
  ];
  const e = (d: number, actor: string, actorRole: Role | 'System', action: string, targetType: string, target: string, oppId: string, summary: string): Event => ({ id: `seed-${d}-${action}`, at: iso(d), actor, actorRole, action, targetType, target, oppId, outcome: 'Success', summary, correlationId: `seed${Math.abs(d * 100).toFixed(0)}`, seeded: true });
  s.events = [
    e(-0.4, 'Sofia Mendes', 'Contributor', 'comment.added', 'Requirement', 'R-04', 'digital-skills', 'Commented on R-04'), e(-1, 'Nadia Rahman', 'Manager', 'submission.transition', 'Opportunity', 'smart-water', 'smart-water', 'Draft to In Review'),
    e(-2, 'Daniel Okafor', 'Reviewer', 'requirement.approved', 'Requirement', 'R-01', 'digital-skills', 'Approved R-01'), e(-3, 'Nadia Rahman', 'Manager', 'proposal.saved', 'Proposal', 'digital-skills', 'digital-skills', 'Saved the first draft'), e(-12, 'Nadia Rahman', 'Manager', 'opportunity.created', 'Opportunity', 'digital-skills', 'digital-skills', 'Created Digital Skills Access Initiative'),
  ];
  return s;
}
