export type Role = 'Manager' | 'Contributor' | 'Reviewer' | 'Admin';
export type Autonomy = 'Assist' | 'Copilot' | 'Controlled Automation';
export type ReqStatus = 'Missing' | 'In Progress' | 'Evidence Attached' | 'Ready for Review' | 'Approved' | 'Justified N/A';
export type OppStatus = 'Draft' | 'In Review' | 'Changes Requested' | 'Approved' | 'Ready to Submit' | 'Submitted' | 'Awarded' | 'Declined' | 'Archived';
export type OppType = 'Grant' | 'RFP' | 'Tender';
export type Priority = 'High' | 'Medium' | 'Low';
export interface Workspace { id: string; name: string; description: string; locale: string; currency: string; timezone: string; autonomy: Autonomy; aiEnabled: boolean; createdAt: string }
export interface Member { id: string; name: string; role: Role; department: string; status: 'Active' | 'Suspended' }
export interface Opportunity { id: string; title: string; issuer: string; type: OppType; country: string; budget: number | null; currency: string; deadline: string | null; timezone: string; ownerId: string; status: OppStatus; wordLimit: number | null; createdAt: string; updatedAt: string }
export interface Section { page: number; ref: string; text: string }
export interface Doc { id: string; oppId: string; filename: string; text: string; sections: Section[]; status: 'Processed' | 'Needs paste fallback'; createdAt: string }
export interface Review { decision: 'Approved' | 'Rejected'; by: string; at: string; reason: string; fingerprint: string }
export interface Requirement {
  id: string; oppId: string; code: string; quote: string; sectionRef: string; page: number; docId: string; summary: string;
  category: string; mandatory: boolean; priority: Priority; ownerId: string | null; dueDate: string | null;
  response: string; evidenceIds: string[]; needsEvidence: boolean; evidenceCategory: string | null;
  uncertainty: string; status: ReqStatus; review: Review | null; naReason: string; updatedAt: string;
}
export interface Evidence { id: string; title: string; content: string; category: string; tags: string[]; source: string; verification: 'Verified' | 'Unverified'; verifiedBy: string | null; validFrom: string; validTo: string | null; createdAt: string; updatedAt: string }
export interface SectionVersion { id: string; content: string; at: string; by: string; note: string }
export interface ProposalSection { key: string; title: string; content: string; reqIds: string[]; evIds: string[]; ownerId: string | null; versions: SectionVersion[]; updatedAt: string }
export interface Proposal { id: string; oppId: string; sections: ProposalSection[] }
export interface Task { id: string; oppId: string; title: string; assigneeId: string | null; target: string; due: string | null; status: 'Open' | 'Done'; createdBy: string; createdAt: string }
export interface Comment { id: string; oppId: string; target: string; author: string; text: string; at: string; resolved: boolean }
export interface Submission { id: string; oppId: string; attachments: boolean; instructions: boolean; approval: (Review & { stale: boolean }) | null; record: { reference: string; method: string; at: string; score: number; blockers: number } | null; history: { from: OppStatus; to: OppStatus; at: string; by: string; reason: string }[] }
export interface Alert { key: string; oppId: string; severity: Severity; text: string; link: string; at: string; dismissed: boolean }
export interface AiMeta { mode: 'live' | 'deterministic'; model: string | null; roles: string[]; tools: string[]; sources: string[]; durationMs: number; modelCalls: number; note: string }
export interface Event { id: string; at: string; actor: string; actorRole: Role | 'System'; action: string; targetType: string; target: string; oppId: string | null; outcome: 'Success' | 'Denied' | 'Failed'; summary: string; correlationId: string; seeded: boolean; ai?: AiMeta }
export interface State { version: 1; workspace: Workspace; members: Member[]; opportunities: Opportunity[]; documents: Doc[]; requirements: Requirement[]; evidence: Evidence[]; proposals: Proposal[]; tasks: Task[]; comments: Comment[]; submissions: Submission[]; alerts: Alert[]; events: Event[] }
export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';
export interface Finding { id: string; severity: Severity; kind: string; text: string; link: string; origin: 'Rule' | 'Gemini' }
export interface ExtractedReq { quote: string; sectionRef: string; page: number; category: string; mandatory: boolean; priority: Priority; summary: string; uncertainty: string; grounded: boolean }
export interface Extraction { title: string; issuer: string; budget: number | null; currency: string; deadlineText: string; deadline: string | null; timezone: string; wordLimit: number | null; requirements: ExtractedReq[]; criteria: string[]; attachments: string[]; instructions: string[]; risks: string[]; clarifications: string[] }
