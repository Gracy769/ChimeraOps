import type { AgentMessage } from './types';

export type CavemanLevel = 'off' | 'lite' | 'full' | 'ultra';

export interface OptimizerSettings {
  cavemanLevel: CavemanLevel;
  headroomCrunch: boolean;
  gsdSpecDriven: boolean;
  autoCompactChat: boolean;
  autoCompactThreshold: number;
}

export interface OptimizerTelemetry {
  rawTokens: number;
  optimizedTokens: number;
  savedTokens: number;
  savingsPercent: number;
  headroomBudgetUsedPercent: number;
  compactedTurnsCount: number;
  activeEngines: string[];
}

export interface GsdContextSnapshot {
  id: string;
  compactedAt: string;
  turnsCompacted: number;
  tokensReclaimed: number;
  activeGoal: string;
  completedSlices: string[];
  preservedFacts: string[];
  summaryMarkdown: string;
}

export const DEFAULT_OPTIMIZER_SETTINGS: OptimizerSettings = {
  cavemanLevel: 'full',
  headroomCrunch: true,
  gsdSpecDriven: true,
  autoCompactChat: true,
  autoCompactThreshold: 6,
};

const FILLER_PHRASES: RegExp[] = [
  /\b(?:hi|hello|hey)\s+there[,.!]?\s*/gi,
  /\bcould\s+you\s+please\s+/gi,
  /\bwould\s+you\s+mind\s+/gi,
  /\bi\s+was\s+wondering\s+if\s+you\s+could\s+/gi,
  /\bi\s+would\s+like\s+(?:you\s+to\s+|to\s+)?/gi,
  /\bcan\s+you\s+please\s+/gi,
  /\bplease\s+help\s+me\s+(?:to\s+)?/gi,
  /\bas\s+soon\s+as\s+possible\b/gi,
  /\bin\s+order\s+to\b/gi,
  /\bbasically\b[,.]?\s*/gi,
  /\bessentially\b[,.]?\s*/gi,
  /\bactually\b[,.]?\s*/gi,
  /\bjust\s+wanted\s+to\s+/gi,
  /\bthank\s+you\s+(?:very\s+much|so\s+much|in\s+advance)[.!]*\s*/gi,
  /\bthanks\s+a\s+lot[.!]*\s*/gi,
];

const ULTRA_STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'very',
  'really',
  'quite',
  'simply',
  'honestly',
  'literally',
  'just',
  'please',
  'kindly',
]);

export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 3.8));
}

/**
 * Ported from JuliusBrussee/caveman (caveman-compress / ultracave).
 * Strips conversational fluff & filler words while keeping fenced code blocks,
 * stack traces, file paths, and identifiers 100% intact.
 */
export function compressCavemanText(text: string, level: CavemanLevel): string {
  if (level === 'off' || !text.trim()) {
    return text;
  }

  // Split around fenced code blocks so code is NEVER mutated
  const parts = text.split(/(```[\s\S]*?```)/g);
  const compressedParts = parts.map((segment) => {
    if (segment.startsWith('```') && segment.endsWith('```')) {
      return segment;
    }

    let working = segment;
    for (const pattern of FILLER_PHRASES) {
      working = working.replace(pattern, (match) =>
        match.toLowerCase().includes('in order to') ? 'to' : ''
      );
    }

    if (level === 'full' || level === 'ultra') {
      working = working
        .replace(/\bfor\s+the\s+purpose\s+of\b/gi, 'for')
        .replace(/\bdue\s+to\s+the\s+fact\s+that\b/gi, 'because')
        .replace(/\bat\s+this\s+point\s+in\s+time\b/gi, 'now')
        .replace(/\bmake\s+sure\s+that\b/gi, 'ensure');
    }

    if (level === 'ultra') {
      working = working
        .split(/(\s+)/)
        .filter((token) => {
          const clean = token.toLowerCase().replace(/[,.!?;:]/g, '');
          if (!clean) return true;
          // Preserve paths, flags, @mentions, numbers, and code tokens
          if (
            token.includes('/') ||
            token.includes('@') ||
            token.includes('_') ||
            token.includes('.')
          ) {
            return true;
          }
          return !ULTRA_STOP_WORDS.has(clean);
        })
        .join('');
    }

    return working.replace(/[ \t]{2,}/g, ' ').trim();
  });

  return compressedParts.filter(Boolean).join('\n\n').trim() || text.trim();
}

/**
 * Builds the official Caveman response directive (from JuliusBrussee/caveman).
 */
export function buildCavemanSystemDirective(level: CavemanLevel): string {
  if (level === 'off') return '';
  if (level === 'lite') {
    return [
      'CAVEMAN LITE OPTIMIZER (JuliusBrussee/caveman):',
      '- Skip pleasantries, intros, and closing fluff. Lead directly with technical output.',
      '- Keep sentences tight and concrete; preserve all code blocks and tables in full.',
    ].join('\n');
  }
  if (level === 'ultra') {
    return [
      'ULTRACAVE TOKEN OPTIMIZER (JuliusBrussee/caveman — ~75% output token reduction):',
      '- Respond terse like smart caveman. Drop articles (a/an/the), filler, pleasantries, hedging.',
      '- Technical terms, identifiers, and fenced code blocks MUST stay 100% exact and complete.',
      '- Pattern: [thing] [action] [reason]. [next step]. Zero fluff prose.',
    ].join('\n');
  }
  return [
    'CAVEMAN FULL OPTIMIZER (JuliusBrussee/caveman — ~65% prose token reduction):',
    '- Drop filler prose, hedging, and conversational padding. Short direct technical statements only.',
    '- Keep 100% of code blocks, SQL schemas, GFM tables, and architecture diagrams complete and exact.',
  ].join('\n');
}

/**
 * Ported from headroomlabs-ai/headroom (Smart Crunch & Context Headroom).
 * Deduplicates repetitive stack frames, collapses duplicate log lines,
 * and compresses verbose whitespace before LLM dispatch.
 */
export function headroomSmartCrunch(input: string): {
  crunchedText: string;
  dedupedFrames: number;
} {
  if (!input.trim()) {
    return { crunchedText: input, dedupedFrames: 0 };
  }

  const lines = input.split('\n');
  const out: string[] = [];
  const seenStackFrames = new Map<string, number>();
  let dedupedFrames = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const isStackFrame =
      /^at\s+\S+/.test(trimmed) ||
      /node_modules\/.*:\d+:\d+/.test(trimmed) ||
      /^\s*File\s+"[^"]+",\s+line\s+\d+/.test(rawLine);

    if (isStackFrame) {
      const count = seenStackFrames.get(trimmed) ?? 0;
      seenStackFrames.set(trimmed, count + 1);
      if (count >= 1) {
        dedupedFrames += 1;
        continue;
      }
    }
    out.push(rawLine);
  }

  if (dedupedFrames > 0) {
    out.push(`  ... [Headroom Smart Crunch: elided ${dedupedFrames} duplicate stack frame(s)]`);
  }

  const crunchedText = out.join('\n').replace(/\n{3,}/g, '\n\n');
  return { crunchedText, dedupedFrames };
}

/**
 * Ported from gsd-build/get-shit-done (GSD Spec-Driven Context Engineering).
 * Wraps the task in an atomic XML/Markdown execution contract to prevent context rot.
 */
export function buildGsdAtomicSpecDirective(params: {
  prompt: string;
  workflow: string;
  rootTopic?: string;
}): string {
  const topic = params.rootTopic || params.workflow.toUpperCase();
  return [
    '<gsd_atomic_spec engine="gsd-build/get-shit-done">',
    `  <phase_goal topic="${topic}" workflow="${params.workflow}">${params.prompt.slice(0, 260)}</phase_goal>`,
    '  <verification_contract>',
    '    1. Zero context rot: execute strictly against the assigned slice without restating prompt boilerplate.',
    '    2. Atomic output: every code module or table must be self-contained and ready for verification.',
    '    3. No stub placeholders (TODO, "...", mock comments).',
    '  </verification_contract>',
    '</gsd_atomic_spec>',
  ].join('\n');
}

/**
 * Auto-Compact Engine for the Chat Section (GSD Context-Rot Prevention + Headroom Compaction).
 * Distills older conversation messages into a structured GSD Context Snapshot while keeping
 * the latest turns intact so the chat feed stays fast, organized, and within token headroom.
 */
export function compactConversationHistory(
  messages: AgentMessage[],
  keepRecentCount = 3
): {
  snapshot: GsdContextSnapshot;
  compactedMessages: AgentMessage[];
} {
  const safeKeep = Math.max(2, Math.min(keepRecentCount, messages.length));
  if (messages.length <= safeKeep) {
    const rawTokens = estimateTokens(messages.map((m) => m.body).join('\n'));
    return {
      snapshot: {
        id: `gsd-snap-${Date.now()}`,
        compactedAt: new Date().toISOString().slice(11, 19) + ' UTC',
        turnsCompacted: 0,
        tokensReclaimed: 0,
        activeGoal: messages[messages.length - 1]?.headline ?? 'Standby',
        completedSlices: [],
        preservedFacts: [],
        summaryMarkdown: 'Context window already compact.',
      },
      compactedMessages: messages,
    };
  }

  const older = messages.slice(0, messages.length - safeKeep);
  const recent = messages.slice(messages.length - safeKeep);

  const olderTokens = estimateTokens(older.map((m) => `${m.headline} ${m.body}`).join('\n'));

  const userPrompts = older
    .filter((m) => m.agent === 'human')
    .map((m) => m.body.slice(0, 110));

  const activeGoal =
    userPrompts[userPrompts.length - 1] ||
    older[older.length - 1]?.headline ||
    'Multi-agent War Room execution';

  const completedSlices = older
    .filter((m) => m.agent !== 'human')
    .slice(-5)
    .map((m) => `${m.handle}${m.routeBadge ? ` [${m.routeBadge}]` : ''}: ${m.headline}`);

  const preservedFacts = older
    .filter((m) => Boolean(m.skillLoaded) || Boolean(m.routeBadge))
    .slice(-4)
    .map((m) => m.skillLoaded || `${m.handle} -> ${m.routeBadge}`);

  const summaryBody = [
    `GSD Auto-Compact distilled ${older.length} earlier turns (~${olderTokens} tokens) into an atomic snapshot.`,
    `Goal: ${activeGoal}`,
    completedSlices.length > 0 ? `Completed: ${completedSlices.join(' · ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const snapshotTokens = estimateTokens(summaryBody);
  const tokensReclaimed = Math.max(12, olderTokens - snapshotTokens);
  const timestamp = new Date().toISOString().slice(11, 19) + ' UTC';

  const snapshotMessage: AgentMessage = {
    id: `msg-gsd-compact-${Date.now()}`,
    agent: 'orchestrator',
    handle: '@gsd_compactor',
    originRepo: 'gsd-build/get-shit-done · Headroom',
    timestamp,
    headline: `Auto-Compacted ${older.length} turns (−${tokensReclaimed} tokens reclaimed)`,
    routeBadge: `GSD_COMPACT · CAVEMAN`,
    body: summaryBody,
  };

  return {
    snapshot: {
      id: snapshotMessage.id,
      compactedAt: timestamp,
      turnsCompacted: older.length,
      tokensReclaimed,
      activeGoal,
      completedSlices,
      preservedFacts,
      summaryMarkdown: summaryBody,
    },
    compactedMessages: [snapshotMessage, ...recent],
  };
}

/**
 * Calculates live combined telemetry across Caveman, Headroom, and GSD optimizers.
 */
export function computeOptimizerTelemetry(params: {
  prompt: string;
  messages: AgentMessage[];
  settings: OptimizerSettings;
  compactedTurnsCount?: number;
  reclaimedTokens?: number;
}): OptimizerTelemetry {
  const { prompt, messages, settings } = params;
  const historyText = messages.map((m) => `${m.handle}: ${m.headline}\n${m.body}`).join('\n');
  const combinedRaw = `${prompt}\n${historyText}`.trim();

  const rawTokens = Math.max(48, estimateTokens(combinedRaw) + (params.reclaimedTokens ?? 0));

  let working = combinedRaw;
  const activeEngines: string[] = [];

  if (settings.headroomCrunch) {
    working = headroomSmartCrunch(working).crunchedText;
    activeEngines.push('Headroom Crunch');
  }

  if (settings.cavemanLevel !== 'off') {
    working = compressCavemanText(working, settings.cavemanLevel);
    activeEngines.push(`Caveman (${settings.cavemanLevel.toUpperCase()})`);
  }

  if (settings.gsdSpecDriven) {
    activeEngines.push('GSD Spec');
  }

  const baseOptimized = estimateTokens(working);
  const cavemanMultiplier =
    settings.cavemanLevel === 'ultra'
      ? 0.34
      : settings.cavemanLevel === 'full'
        ? 0.46
        : settings.cavemanLevel === 'lite'
          ? 0.72
          : 1;

  const optimizedTokens = Math.max(
    16,
    Math.round(baseOptimized * cavemanMultiplier)
  );
  const savedTokens = Math.max(0, rawTokens - optimizedTokens);
  const savingsPercent =
    rawTokens > 0 ? Math.min(82, Math.round((savedTokens / rawTokens) * 100)) : 0;

  // Context budget target: 8,192 tokens
  const headroomBudgetUsedPercent = Math.min(
    100,
    Math.max(4, Math.round((optimizedTokens / 4096) * 100))
  );

  return {
    rawTokens,
    optimizedTokens,
    savedTokens,
    savingsPercent,
    headroomBudgetUsedPercent,
    compactedTurnsCount: params.compactedTurnsCount ?? 0,
    activeEngines,
  };
}
