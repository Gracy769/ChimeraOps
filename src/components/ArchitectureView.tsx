import { Check, Copy, FileCode2 } from 'lucide-react';
import { useState } from 'react';
import { ARCHITECTURE_CRITIQUE, BLUEPRINT_SNIPPETS } from '../warroom/blueprintData';

export function ArchitectureView() {
  const [selectedId, setSelectedId] = useState(BLUEPRINT_SNIPPETS[0].id);
  const [copied, setCopied] = useState(false);

  const activeSnippet =
    BLUEPRINT_SNIPPETS.find((s) => s.id === selectedId) ?? BLUEPRINT_SNIPPETS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#252521] pb-4">
        <h2 className="text-xl font-bold tracking-tight text-[#F5F5F0]">
          Frankenstein Stack Critique &amp; Starter Blueprints
        </h2>
        <p className="mt-1 text-sm text-[#95958D]">
          Layer-by-layer audit of combining OpenDots, Rakazo, OpenMausBot, Hermes Agent, Neon, Redis, E2B, and Docker/K8s — highlighting each flaw and the exact change implemented here.
        </p>
      </div>

      {/* Slide-by-Slide Honest Architectural Critique Table */}
      <section className="overflow-hidden rounded-2xl border border-[#272723] bg-[#171715]">
        <div className="border-b border-[#252521] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[#F1F1EC]">
            Slide-by-Slide Flaw Audit &amp; Recommended Changes
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#252521] bg-[#131312] text-xs text-[#8E8E86]">
                <th className="px-5 py-3 font-medium">Slide / Layer</th>
                <th className="px-5 py-3 font-medium">Flaw in Raw Combination</th>
                <th className="px-5 py-3 font-medium">What to Change (Implemented Here)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#23231F]">
              {ARCHITECTURE_CRITIQUE.map((row) => (
                <tr key={row.layer} className="align-top hover:bg-[#1C1C19]">
                  <td className="px-5 py-4">
                    <p className="font-semibold text-[#F1F1EC] whitespace-nowrap">{row.layer}</p>
                    <p className="mt-1 text-xs text-[#8E8E86]">{row.proposedStack}</p>
                  </td>
                  <td className="px-5 py-4 text-xs leading-relaxed text-[#F5B2B0]">
                    {row.flaw}
                  </td>
                  <td className="px-5 py-4 text-xs leading-relaxed text-[#D8D8CF]">
                    {row.winningFix}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Starter Code Blueprint Snippets */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#272723] bg-[#171715] p-2.5 lg:col-span-3">
          <p className="px-3 py-2 text-xs font-semibold text-[#8E8E86]">Starter Stack Files</p>
          <div className="space-y-1">
            {BLUEPRINT_SNIPPETS.map((file) => {
              const active = file.id === activeSnippet.id;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(file.id);
                    setCopied(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'bg-[#222B17] text-[#F5F5F0]'
                      : 'text-[#95958D] hover:bg-[#1E1E1B] hover:text-[#F1F1EC]'
                  }`}
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#B3DF5B]" aria-hidden="true" />
                  <span className="truncate font-mono text-xs">{file.filename}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#272723] bg-[#171715] lg:col-span-9">
          <div className="flex items-center justify-between border-b border-[#252521] px-5 py-3">
            <span className="font-mono text-xs font-semibold text-[#F1F1EC]">
              {activeSnippet.filename}{' '}
              <span className="font-sans font-normal text-[#8E8E86]">
                · {activeSnippet.category}
              </span>
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#32322C] bg-[#1E1E1B] px-3 py-1.5 text-xs font-medium text-[#F1F1EC] hover:border-[#B3DF5B]/60 whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#B3DF5B]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy File
                </>
              )}
            </button>
          </div>
          <pre className="overflow-x-auto bg-[#0F0F0E] p-5 font-mono text-xs leading-relaxed text-[#D8D8CF]">
            {activeSnippet.content}
          </pre>
        </div>
      </section>
    </div>
  );
}
