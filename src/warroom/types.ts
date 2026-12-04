export type IncidentId = 'checkout-tax-crash' | 'neon-pool-leak' | 'redis-cache-poison';

export type AgentRole = 'investigator' | 'fixer' | 'tester' | 'reviewer';

export type OrchestratorNodeId =
  | 'orchestrator'
  | 'investigator'
  | 'fixer'
  | 'tester'
  | 'reviewer'
  | 'redis'
  | 'neon';

export type StageStatus = 'idle' | 'active' | 'passed' | 'rejected';

export type ProviderId =
  | 'gemini-4-hydrogen'
  | 'claude-sonnet-adapter'
  | 'openai-gpt4o-adapter'
  | 'ollama-local-qwen';

export type WorkflowType =
  | 'trivial'
  | 'chat'
  | 'short_code'
  | 'big_code'
  | 'research'
  | 'deep_reasoning'
  | 'math'
  | 'creative'
  | 'long_context'
  | 'vision'
  | 'translation'
  | 'tool_call';

export type DepthMode = 'fast' | 'balanced' | 'max';

export interface RouteDecision {
  workflow: WorkflowType;
  complexity: 'low' | 'medium' | 'high';
  mode: DepthMode;
  reasoning_required: boolean;
  estimated_output_tokens: number;
  language: string;
  rationale: string;
  eta_seconds: number;
  refined_prompt?: string;
  shortcut?: string;
}

export interface RealWorkCheck {
  name: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export type PersonaTier = 'manager' | 'specialist';

export type PersonaDepartment =
  | 'Leadership'
  | 'Engineering'
  | 'Infrastructure'
  | 'Product & People'
  | 'Quality & Security';

export interface PersonaProfile {
  id: string;
  handle: string;
  name: string;
  title: string;
  tier: PersonaTier;
  department: PersonaDepartment;
  bio: string;
  persona: string;
  expertiseTags: string[];
  defaultTopicTag: string;
  reportsTo?: string;
  stickerKey: 'frankenstein' | 'skull' | 'brain' | 'tesla';
  defaultPrompt: string;
}

export interface SkillSupplyMatch {
  nodeId: string;
  targetPersonaId: string;
  targetHandle: string;
  topicWord: string;
  monitoredInput: string;
  suppliedSkillId: string;
  suppliedSkillName: string;
  suppliedSkillFolder: string;
  matchReason: string;
  confidenceScore: number;
}

export interface SwarmTaskNode {
  id: string;
  personaId: string;
  handle: string;
  name: string;
  title: string;
  tier: PersonaTier;
  managerId?: string;
  topicWord: string;
  subtask: string;
  status: 'queued' | 'working' | 'done' | 'error';
  durationMs?: number;
  summary?: string;
  output?: string;
  skillApplied?: string;
  skillBrokerReason?: string;
}

export interface SwarmExecutionPlan {
  rootTopic: string;
  managers: string[];
  coordinationNote: string;
  assignments: SwarmTaskNode[];
  skillSupplies?: SkillSupplyMatch[];
}

export interface RealAgentStageOutput {
  role: AgentRole | 'orchestrator' | string;
  handle: string;
  headline: string;
  summary: string;
  content: string;
  durationMs: number;
  topicWord?: string;
  skillApplied?: string;
}

export interface RealWorkExecution {
  id: string;
  prompt: string;
  createdAt: string;
  status: 'running' | 'completed' | 'error' | 'stopped';
  route: RouteDecision | null;
  swarmPlan: SwarmExecutionPlan | null;
  synthesisStatus: 'idle' | 'working' | 'done';
  activeSkills: string[];
  skillSupplies?: SkillSupplyMatch[];
  stages: RealAgentStageOutput[];
  verificationChecks: RealWorkCheck[];
  finalOutput: string;
  codeBlock?: string;
  codeLanguage?: string;
  unifiedDiff?: string;
  verdict?: string;
  totalDurationMs?: number;
  errorMessage?: string;
}

export type EndpointId =
  | 'checkout-charge'
  | 'orders-reserve'
  | 'pricing-quote'
  | 'auth-session'
  | 'catalog-search';

export interface ProviderProfile {
  id: ProviderId;
  name: string;
  origin: string;
  transport: string;
  latencyLabel: string;
}

export interface EndpointSpec {
  id: EndpointId;
  method: 'GET' | 'POST';
  path: string;
  service: string;
  description: string;
  samplePayload: string;
}

export interface EndpointProbeResult {
  endpointId: EndpointId;
  method: 'GET' | 'POST';
  path: string;
  service: string;
  ok: boolean;
  httpStatus: number;
  latencyMs: number;
  responseJson: string;
  errorTitle?: string;
  stackTrace?: string;
  timestamp: string;
  /** 'live' = a real HTTP request was made. 'recorded' = scripted fallback, never a real call. */
  source?: 'live' | 'recorded';
}

export interface SandboxTestCase {
  id: string;
  name: string;
  surface: 'Checkout' | 'Login' | 'Search' | 'Database' | 'Cache';
  passed: boolean;
  durationMs: number;
  assertion: string;
}

export interface AgentMessage {
  id: string;
  agent: AgentRole | 'human' | 'orchestrator';
  handle: string;
  originRepo: string;
  timestamp: string;
  headline: string;
  body: string;
  mentionedHandle?: string;
  skillLoaded?: string;
  routeBadge?: string;
}

export interface HermesSkill {
  id: string;
  name: string;
  folder: string;
  category: string;
  description: string;
  version?: string;
  author?: string;
  tags?: string[];
  source: 'hermes-official' | 'chimera-runbook' | 'hermes-marketplace' | 'github-import';
  trustLevel: 'official' | 'trusted' | 'community';
  repoUrl?: string;
  enabled: boolean;
  triggersOn: IncidentId[];
  markdown: string;
}

export interface HermesMarketplaceEntry {
  id: string;
  name: string;
  description: string;
  category: string;
  source: string;
  identifier: string;
  trustLevel: 'official' | 'trusted' | 'community';
  repo: string;
  path: string;
  tags: string[];
  rawUrl?: string;
}

export interface HermesPluginHook {
  id: string;
  name: string;
  hookPhase: 'pre_investigate' | 'post_tool_call' | 'sandbox_verify' | 'post_deploy';
  enabled: boolean;
  summary: string;
}

export interface RedisCacheRecord {
  fingerprint: string;
  incidentId: IncidentId;
  summary: string;
  similarityScore: number;
  hits: number;
  ttlSeconds: number;
}

export interface NeonBranchRecord {
  branchName: string;
  parentBranch: string;
  incidentId: IncidentId;
  status: 'active-sandbox' | 'verified-clean' | 'merged';
  createdAt: string;
  storageDeltaMb: number;
}

export interface MemoryFact {
  id: string;
  text: string;
  scope: 'Global Guardrail' | 'Checkout Policy' | 'Database Safety' | 'Cache Rule';
  createdAt: string;
}

export interface RoutineJob {
  id: string;
  name: string;
  schedule: string;
  agentHandle: string;
  enabled: boolean;
  lastRun: string;
  description: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  kind?: 'real' | 'incident';
  incidentId: IncidentId | null;
  workId?: string;
  updatedAt: string;
  status: 'active' | 'resolved' | 'working';
  messages?: AgentMessage[];
  work?: RealWorkExecution | null;
}

export interface CustomDiagnosisOverride {
  title: string;
  affectedFile: string;
  affectedLine: number;
  rootCauseSummary: string;
  fixRationale: string;
  unifiedDiff: string;
  plainEnglishReport: string;
  reviewerNotes: string;
  rawStackTrace: string;
}

export interface IncidentBlueprint {
  id: IncidentId;
  code: string;
  title: string;
  detectedAt: string;
  severity: 'SEV-1' | 'SEV-2';
  affectedFile: string;
  affectedLine: number;
  revenueAtRiskPerMin: number;
  errorTitle: string;
  stackTrace: string;
  buggyCode: string;
  patchedCode: string;
  unifiedDiff: string;
  rootCauseSummary: string;
  plainEnglishReport: string;
  fixRationale: string;
  reviewerNotes: string;
  skillId: string;
  semanticFingerprint: string;
}

export interface GeminiWarRoomAnalysis {
  rootCauseBrief: string;
  patchVerificationNote: string;
  executiveSummary: string;
  hardeningAction: string;
  /** Set by the Worker when the audit is a recorded replay, not a model response. */
  mode?: 'recorded_replay';
  demoMode?: boolean;
}

export interface WarRoomState {
  incidentId: IncidentId;
  providerId: ProviderId;
  sessionTitle: string;
  livePatched: boolean;
  outageActive: boolean;
  attemptNumber: number;
  errorSpikeCount: number;
  currentStage: AgentRole | 'awaiting-human' | 'deployed';
  stageStatuses: Record<AgentRole, StageStatus>;
  activeWire: string | null;
  messages: AgentMessage[];
  sandboxTests: SandboxTestCase[];
  probeResults: Record<EndpointId, EndpointProbeResult>;
  lastProbe: EndpointProbeResult | null;
  skills: HermesSkill[];
  plugins: HermesPluginHook[];
  redisCache: RedisCacheRecord[];
  neonBranches: NeonBranchRecord[];
  memoryFacts: MemoryFact[];
  routines: RoutineJob[];
  conversations: ConversationSummary[];
  geminiAnalysis: GeminiWarRoomAnalysis | null;
  customDiagnosis: CustomDiagnosisOverride | null;
  activeWork: RealWorkExecution | null;
  workHistory: RealWorkExecution[];
}
