import { Brain, Database, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BRAIN_JAR_STICKER_IMAGE } from '../warroom/incidents';
import type { MemoryFact, WarRoomState } from '../warroom/types';

interface MemoryViewProps {
  state: WarRoomState;
  onAddFact: (text: string, scope: MemoryFact['scope']) => void;
  onRemoveFact: (factId: string) => void;
}

const SCOPES: MemoryFact['scope'][] = [
  'Global Guardrail',
  'Checkout Policy',
  'Database Safety',
  'Cache Rule',
];

export function MemoryView({ state, onAddFact, onRemoveFact }: MemoryViewProps) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [factText, setFactText] = useState('');
  const [scope, setScope] = useState<MemoryFact['scope']>('Global Guardrail');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!factText.trim()) {
      setError('Enter a fact or operational guardrail before saving.');
      return;
    }
    onAddFact(factText.trim(), scope);
    setFactText('');
    setError(null);
    setComposerOpen(false);
  };

  return (
    <div className="chimera-iso-bg flex-1 overflow-y-auto px-6 py-10 pb-20 md:px-12 md:py-14">
      <div className="mx-auto max-w-[820px] space-y-10">
        {/* Exact OpenBot Image 4 Header Row + Decorative Frankenstein Brain Jar Sticker */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={BRAIN_JAR_STICKER_IMAGE}
              alt=""
              aria-hidden="true"
              className="frankenstein-sticker pointer-events-none select-none h-14 w-14 shrink-0 -rotate-3 rounded-xl border border-[#2F3329] object-cover"
            />
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#F5F5F0]">
                Memory
              </h1>
              <p className="mt-1.5 text-sm text-[#95958D]">
                Your Bots remember operational facts, resolved Redis fingerprints, and Neon branches in every outage.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setComposerOpen((o) => !o);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2F2EC] px-4 py-2 text-xs font-semibold text-[#141413] transition-colors hover:bg-[#B3DF5B] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Add fact</span>
          </button>
        </div>

        {/* Inline Add Fact Form */}
        {composerOpen && (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-[#2E2E29] bg-[#191917] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="memory-fact-input"
                className="text-xs font-semibold text-[#E8E8E0]"
              >
                New War Room Memory Fact
              </label>
              <select
                aria-label="Memory fact scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as MemoryFact['scope'])}
                className="rounded-lg border border-[#2D2D28] bg-[#141413] px-2.5 py-1 text-xs text-[#D5D5CC] focus:border-[#B3DF5B] focus:outline-none"
              >
                {SCOPES.map((s) => (
                  <option key={s} value={s} className="bg-[#191917]">
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <input
              id="memory-fact-input"
              type="text"
              value={factText}
              onChange={(e) => {
                setFactText(e.target.value);
                setError(null);
              }}
              placeholder="e.g. Never run Redis FLUSHALL during live flash sales; always version key namespaces."
              className="w-full rounded-xl border border-[#2C2C27] bg-[#121211] px-3.5 py-2.5 text-sm text-[#F1F1EC] placeholder-[#72726A] focus:border-[#B3DF5B] focus:outline-none"
            />
            {error && <p className="text-xs text-[#FCA5A5]">{error}</p>}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#9A9A91] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#B3DF5B] px-3.5 py-1.5 text-xs font-semibold text-[#141413] hover:bg-[#C3EC73]"
              >
                Save fact
              </button>
            </div>
          </form>
        )}

        {/* OpenBot Image 4 Signature Dotted Dashed Memory Box */}
        {state.memoryFacts.length === 0 ? (
          <div className="memory-dot-matrix flex min-h-[176px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#2C2C27] px-6 py-10 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#2D2D28] bg-[#1A1A18] text-[#B5B5AC]">
              <Brain className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#E8E8E0]">
              No custom facts yet
            </p>
            <p className="mt-1 text-xs text-[#8D8D85]">
              Click Add fact to teach @investigator, @fixer, and @reviewer permanent team rules.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {state.memoryFacts.map((fact) => (
              <div
                key={fact.id}
                className="flex items-start justify-between gap-4 rounded-xl border border-[#2A2A26] bg-[#181816] px-4 py-3.5"
              >
                <div className="min-w-0">
                  <p className="text-sm text-[#F1F1EC]">{fact.text}</p>
                  <p className="mt-1 font-mono text-[11px] text-[#8A8A82] tabular-nums">
                    {fact.scope} · Saved {fact.createdAt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveFact(fact.id)}
                  aria-label={`Delete memory fact: ${fact.text}`}
                  className="rounded-lg p-1.5 text-[#7F7F77] transition-colors hover:bg-[#242420] hover:text-[#FCA5A5]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Live Redis Semantic Cache & Neon Branches Memory Ledgers */}
        <section className="grid grid-cols-1 gap-5 pt-2 md:grid-cols-2">
          <div className="rounded-2xl border border-[#262622] bg-[#171715] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F1F1EC]">
                Redis Semantic Cache
              </h2>
              <span className="font-mono text-[11px] text-[#B3DF5B] tabular-nums">
                {state.redisCache.length} fingerprints
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {state.redisCache.map((rec) => (
                <div
                  key={rec.fingerprint}
                  className="border-b border-[#242420] pb-3 last:border-0 last:pb-0"
                >
                  <div className="truncate font-mono text-xs text-[#E5E5DC]">
                    {rec.fingerprint}
                  </div>
                  <p className="mt-1 text-xs text-[#94948C]">{rec.summary}</p>
                  <div className="mt-1.5 font-mono text-[11px] text-[#7D7D75] tabular-nums">
                    {Math.round(rec.similarityScore * 100)}% match · {rec.hits} hits
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#262622] bg-[#171715] p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F1F1EC]">
                <Database className="h-4 w-4 text-[#7DD3FC]" />
                <span>Neon Postgres Branches</span>
              </h2>
              <span className="font-mono text-[11px] text-[#7DD3FC] tabular-nums">
                {state.neonBranches.length} active
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {state.neonBranches.map((br) => (
                <div
                  key={br.branchName}
                  className="flex items-center justify-between border-b border-[#242420] pb-3 font-mono text-xs last:border-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[#E5E5DC]">{br.branchName}</div>
                    <div className="mt-0.5 text-[11px] text-[#7E7E76]">
                      from {br.parentBranch} · {br.createdAt}
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] text-[#B3DF5B]">
                    {br.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
