import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  FileCode2,
  Hand,
  Moon,
  Sparkles,
  Terminal,
  WrapText,
  XCircle,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent, type WheelEvent } from 'react';
import type { VirtualFileEntry } from '../warroom/fileTreeParser';
import {
  LAB_COIL_STICKER_IMAGE,
  STITCHED_HEART_STICKER_IMAGE,
} from '../warroom/incidents';
import {
  isAsciiArchitectureDiagram,
  parseAsciiDiagramSections,
  parseMarkdownSegments,
} from '../warroom/markdownFormatter';
import { PERSONA_BY_ID } from '../warroom/personaCatalog';
import type { DepthMode, RealWorkExecution } from '../warroom/types';
import { ThinkingIndicator } from './ThinkingComposer';

export interface DeliverableFocusRequest {
  target: 'main' | string;
  nonce: number;
}

interface RealWorkOutputViewProps {
  activeWork: RealWorkExecution | null;
  workHistory: RealWorkExecution[];
  files: VirtualFileEntry[];
  selectedFileId: string | null;
  focusRequest?: DeliverableFocusRequest | null;
  isRunning: boolean;
  statusDetail: string;
  onSelectWork: (workId: string) => void;
  onSelectFile: (fileId: string) => void;
  onOpenDiffTab: () => void;
  onRunQuickPrompt: (prompt: string, mode?: DepthMode) => void;
}

interface ParsedBlock {
  type: 'code' | 'diagram' | 'text';
  language?: string;
  content: string;
  fileIndex?: number;
}

function splitMarkdownBlocks(markdown: string): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let codeCounter = 0;

  while ((match = regex.exec(markdown)) !== null) {
    if (match.index > lastIdx) {
      blocks.push({ type: 'text', content: markdown.slice(lastIdx, match.index) });
    }
    const lang = (match[1] || 'text').trim();
    const rawContent = match[2].replace(/\n$/, '');

    if (isAsciiArchitectureDiagram(rawContent, lang)) {
      blocks.push({
        type: 'diagram',
        language: lang,
        content: rawContent,
      });
    } else {
      blocks.push({
        type: 'code',
        language: lang || 'ts',
        content: rawContent,
        fileIndex: codeCounter,
      });
      codeCounter += 1;
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < markdown.length) {
    blocks.push({ type: 'text', content: markdown.slice(lastIdx) });
  }
  return blocks;
}

function renderInlineFormatting(text: string) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={i}
          className="rounded border border-[#2C3322] bg-[#1D2217] px-1.5 py-0.5 font-mono text-[12px] text-[#D8F399]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[#F5F5F0]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function SafeMarkdownText({ text }: { text: string }) {
  const segments = parseMarkdownSegments(text);

  return (
    <div className="space-y-3.5 text-[13.5px] leading-relaxed text-[#D8D8CF]">
      {segments.map((seg, idx) => {
        if (seg.kind === 'hr') {
          return <hr key={idx} className="border-[#262622]" />;
        }

        if (seg.kind === 'heading') {
          if (seg.level === 1) {
            return (
              <h2
                key={idx}
                className="pt-1 text-base font-bold tracking-tight text-[#F5F5F0]"
              >
                {renderInlineFormatting(seg.text)}
              </h2>
            );
          }
          if (seg.level === 2) {
            return (
              <h3
                key={idx}
                className="mt-3 flex items-center gap-2 rounded-xl border border-[#2A341C] bg-[#161B11] px-3.5 py-2 text-sm font-semibold text-[#B3DF5B]"
              >
                {renderInlineFormatting(seg.text)}
              </h3>
            );
          }
          return (
            <h4
              key={idx}
              className="mt-2 flex items-center gap-2 border-l-2 border-[#B3DF5B] pl-2.5 text-sm font-semibold text-[#F5F5F0]"
            >
              {renderInlineFormatting(seg.text)}
            </h4>
          );
        }

        if (seg.kind === 'blockquote') {
          return (
            <blockquote
              key={idx}
              className="rounded-r-xl border-l-2 border-[#B3DF5B] bg-[#171A13] px-3.5 py-2.5 text-xs leading-relaxed text-[#D2E3B4]"
            >
              {seg.lines.map((l, lIdx) => (
                <p key={lIdx}>{renderInlineFormatting(l)}</p>
              ))}
            </blockquote>
          );
        }

        if (seg.kind === 'table') {
          return (
            <div
              key={idx}
              data-testid="formatted-markdown-table"
              className="my-2 overflow-x-auto rounded-xl border border-[#2C3322] bg-[#121310] shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#2C3322] bg-[#192013]">
                    {seg.headers.map((header, hIdx) => {
                      const align = seg.alignments[hIdx] ?? 'left';
                      const alignCls =
                        align === 'center'
                          ? 'text-center'
                          : align === 'right'
                            ? 'text-right'
                            : 'text-left';
                      return (
                        <th
                          key={hIdx}
                          className={`px-3.5 py-2.5 font-mono text-[11.5px] font-semibold text-[#B3DF5B] ${alignCls}`}
                        >
                          {renderInlineFormatting(header)}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#22241F]">
                  {seg.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className={
                        rIdx % 2 === 0
                          ? 'bg-[#121310] hover:bg-[#181B14]'
                          : 'bg-[#151713] hover:bg-[#1A1E15]'
                      }
                    >
                      {seg.headers.map((_, cIdx) => {
                        const cell = row[cIdx] ?? '';
                        const align = seg.alignments[cIdx] ?? 'left';
                        const alignCls =
                          align === 'center'
                            ? 'text-center'
                            : align === 'right'
                              ? 'text-right'
                              : 'text-left';
                        return (
                          <td
                            key={cIdx}
                            className={`px-3.5 py-2.5 align-top leading-relaxed text-[#E2E2DA] ${
                              cIdx === 0 ? 'font-medium text-[#F5F5F0]' : ''
                            } ${alignCls}`}
                          >
                            {renderInlineFormatting(cell)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (seg.kind === 'ul') {
          return (
            <ul key={idx} className="space-y-1.5 pl-1">
              {seg.items.map((item, iIdx) => (
                <li key={iIdx} className="flex items-start gap-2.5">
                  {item.checked !== undefined ? (
                    <span
                      className={`mt-1 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px] ${
                        item.checked
                          ? 'border-[#B3DF5B] bg-[#212B14] text-[#B3DF5B]'
                          : 'border-[#4A4A42] bg-[#161614] text-transparent'
                      }`}
                    >
                      ✓
                    </span>
                  ) : (
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B3DF5B]" />
                  )}
                  <span className="flex-1">{renderInlineFormatting(item.text)}</span>
                </li>
              ))}
            </ul>
          );
        }

        if (seg.kind === 'ol') {
          return (
            <ol key={idx} className="space-y-2 pl-1">
              {seg.items.map((item, iIdx) => (
                <li key={iIdx} className="flex items-start gap-2.5">
                  <span className="mt-0.5 shrink-0 rounded bg-[#1D2513] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#B3DF5B] tabular-nums">
                    {item.marker ?? `${iIdx + 1}.`}
                  </span>
                  <span className="flex-1">{renderInlineFormatting(item.text)}</span>
                </li>
              ))}
            </ol>
          );
        }

        if (seg.kind === 'paragraph') {
          return <p key={idx}>{renderInlineFormatting(seg.text)}</p>;
        }

        return null;
      })}
    </div>
  );
}

function ArchitectureDiagramCard({
  content,
  onCopy,
  copied,
}: {
  content: string;
  onCopy: () => void;
  copied: boolean;
}) {
  const sections = parseAsciiDiagramSections(content);

  return (
    <div
      data-testid="architecture-diagram-card"
      className="my-2 overflow-hidden rounded-2xl border border-[#2E3820] bg-[#11130F] shadow-[0_12px_32px_rgba(0,0,0,0.35)]"
    >
      <div className="flex items-center justify-between border-b border-[#242C19] bg-[#161B12] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Cpu className="h-3.5 w-3.5 text-[#B3DF5B]" />
          <span className="font-mono text-xs font-semibold text-[#F5F5F0]">
            Architecture Topology &amp; Flow Schematic
          </span>
          <span className="rounded bg-[#222B16] px-1.5 py-0.5 font-mono text-[10px] text-[#B3DF5B]">
            Blueprint
          </span>
        </div>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1 font-mono text-[11px] text-[#C8C8BF] hover:text-[#B3DF5B]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[#B3DF5B]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy Diagram</span>
            </>
          )}
        </button>
      </div>

      {/* Visual Node Flow Cards extracted from the schematic */}
      {sections.length > 0 && (
        <div className="grid grid-cols-1 gap-3 border-b border-[#20251A] bg-[#131610] p-4 md:grid-cols-2">
          {sections.map((sec, sIdx) => (
            <div
              key={`${sec.title}-${sIdx}`}
              className="rounded-xl border border-[#28311D] bg-[#161A12] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#B3DF5B]">
                  {sec.title}
                </span>
                <span className="font-mono text-[10px] text-[#7DD3FC]">
                  Flow #{sIdx + 1}
                </span>
              </div>

              {sec.flowSteps.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {sec.flowSteps.map((step, stIdx) => (
                    <div key={`${step}-${stIdx}`} className="flex items-center gap-1.5">
                      {stIdx > 0 && (
                        <ArrowRight className="h-3 w-3 shrink-0 text-[#B3DF5B]" />
                      )}
                      <span className="rounded-lg border border-[#324020] bg-[#1D2414] px-2 py-1 font-mono text-[11px] font-medium text-[#F1F1EC]">
                        {step}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <pre className="mt-2.5 overflow-x-auto rounded-lg border border-[#21261B] bg-[#0E100C] p-2.5 font-mono text-[11px] leading-5 text-[#D8F399]">
                {sec.rawLines.join('\n')}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RealWorkOutputView({
  activeWork,
  workHistory,
  files,
  focusRequest,
  isRunning,
  statusDetail,
  onSelectWork,
}: RealWorkOutputViewProps) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [wrapLines, setWrapLines] = useState(true);
  const [expandedStages, setExpandedStages] = useState<Record<string, boolean>>({});
  const [highlightedTarget, setHighlightedTarget] = useState<string | null>(null);

  const [wfZoom, setWfZoom] = useState(1);
  const [wfPan, setWfPan] = useState({ x: 0, y: 0 });
  const [wfDragging, setWfDragging] = useState(false);
  const wfDragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(
    null
  );
  const mainDeliverableRef = useRef<HTMLDivElement | null>(null);
  const stageRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Respond to "View Deliverable →" clicks from the left chat feed!
  useEffect(() => {
    if (!focusRequest || !activeWork) return;
    const { target } = focusRequest;

    if (target !== 'main') {
      // Find matching stage by handle or role and expand it
      const matchIdx = activeWork.stages.findIndex(
        (st) => st.handle === target || st.role === target
      );
      if (matchIdx >= 0) {
        const st = activeWork.stages[matchIdx];
        const key = `${st.role}-${matchIdx}`;
        setExpandedStages((prev) => ({ ...prev, [key]: true }));
        setHighlightedTarget(key);
        window.setTimeout(() => {
          stageRefs.current[key]?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
        }, 60);
        window.setTimeout(() => setHighlightedTarget(null), 2000);
        return;
      }
    }

    setHighlightedTarget('main');
    window.setTimeout(() => {
      mainDeliverableRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 50);
    window.setTimeout(() => setHighlightedTarget(null), 2000);
  }, [focusRequest, activeWork]);

  const handleWfMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    setWfDragging(true);
    wfDragRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: wfPan.x,
      panY: wfPan.y,
    };
  };

  const handleWfMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!wfDragging || !wfDragRef.current) return;
    setWfPan({
      x: wfDragRef.current.panX + (e.clientX - wfDragRef.current.x),
      y: wfDragRef.current.panY + (e.clientY - wfDragRef.current.y),
    });
  };

  const stopWfDrag = () => {
    setWfDragging(false);
    wfDragRef.current = null;
  };

  const handleWfWheel = (e: WheelEvent<HTMLDivElement>) => {
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setWfZoom((z) => Math.min(1.75, Math.max(0.55, Number((z + delta).toFixed(2)))));
  };

  const copyText = async (text: string, idx: number | 'all') => {
    try {
      await navigator.clipboard.writeText(text);
      if (idx === 'all') {
        setCopiedAll(true);
        setTimeout(() => setCopiedAll(false), 1800);
      } else {
        setCopiedIdx(idx);
        setTimeout(() => setCopiedIdx(null), 1800);
      }
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const downloadOutput = () => {
    if (!activeWork?.finalOutput) return;
    const content = [
      `# ChimeraOps — AI Night Shift Morning Briefing`,
      `Prompt: ${activeWork.prompt}`,
      activeWork.route
        ? `Route: ${activeWork.route.workflow} | Complexity: ${activeWork.route.complexity} | Mode: ${activeWork.route.mode}`
        : '',
      '',
      activeWork.finalOutput,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chimeraops-morning-briefing-${activeWork.route?.workflow ?? 'task'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!activeWork) {
    return (
      <div className="chimera-iso-bg flex h-full flex-col items-center justify-center overflow-y-auto p-8 text-center">
        <div className="max-w-lg space-y-4 rounded-2xl border border-[#272723] bg-[#141413]/95 p-8 shadow-[0_24px_80px_rgba(0,0,0,0.55)]">
          <div className="mx-auto flex items-center justify-center gap-3">
            <img
              src={STITCHED_HEART_STICKER_IMAGE}
              alt=""
              aria-hidden="true"
              className="frankenstein-sticker pointer-events-none select-none h-12 w-12 -rotate-3 rounded-xl border border-[#2F3329] object-cover"
            />
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#2D3521] bg-[#191D14] text-[#B3DF5B]">
              <Terminal className="h-5 w-5" />
            </div>
          </div>
          <h2 className="text-lg font-semibold text-[#F5F5F0]">
            Real Multi-Agent Deliverable Output
          </h2>
          <p className="text-xs leading-relaxed text-[#94948C]">
            Submit any coding task, bug trace, architecture question, or quick greeting in the chat bar on the left. ChimeraOps classifies your prompt into 12 workflows, dispatches the specialist swarm, and streams the verified deliverable right here.
          </p>
        </div>
      </div>
    );
  }

  const blocks = splitMarkdownBlocks(activeWork.finalOutput || '');
  const totalAdded = files.reduce((acc, f) => acc + f.addedLines, 0);
  const totalRemoved = files.reduce((acc, f) => acc + f.removedLines, 0);

  return (
    <div className="h-full overflow-y-auto p-5 lg:p-6">
      <div className="mx-auto max-w-[920px] space-y-5">
        {/* Top Executive Summary Banner */}
        <div className="rounded-2xl border border-[#2A2A26] bg-[#151513] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#242420] pb-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-md border border-[#32411D] bg-[#1C2412] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#B3DF5B]">
                  <Zap className="h-3 w-3" />
                  {activeWork.route
                    ? `${activeWork.route.workflow} · ${activeWork.route.mode}`
                    : 'routing'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-[#2B333B] bg-[#141A1F] px-2 py-0.5 font-mono text-[11px] text-[#7DD3FC]">
                  <Moon className="h-3 w-3" />
                  AI Night Shift · De-Sloppify Clean
                </span>
                {activeWork.totalDurationMs !== undefined && (
                  <span className="font-mono text-[11px] text-[#8E8E86] tabular-nums">
                    {(activeWork.totalDurationMs / 1000).toFixed(1)}s
                  </span>
                )}
              </div>

              <h2 className="mt-2 text-base font-bold tracking-tight text-[#F5F5F0]">
                {activeWork.prompt}
              </h2>

              {activeWork.verdict && (
                <p className="mt-1.5 text-xs leading-relaxed text-[#C4EC75]">
                  {activeWork.verdict}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setWrapLines((w) => !w)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  wrapLines
                    ? 'border-[#4D7C0F] bg-[#1E2614] text-[#B3DF5B]'
                    : 'border-[#30302A] bg-[#1A1A18] text-[#A8A8A0]'
                }`}
              >
                <WrapText className="h-3.5 w-3.5" />
                <span>{wrapLines ? 'Wrap On' : 'Wrap Off'}</span>
              </button>

              {activeWork.finalOutput && (
                <>
                  <button
                    type="button"
                    onClick={() => copyText(activeWork.finalOutput, 'all')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#30302A] bg-[#1A1A18] px-3 py-1.5 text-xs font-medium text-[#E5E5DC] hover:border-[#B3DF5B]"
                  >
                    {copiedAll ? (
                      <Check className="h-3.5 w-3.5 text-[#B3DF5B]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[#B3DF5B]" />
                    )}
                    <span>{copiedAll ? 'Copied' : 'Copy All'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={downloadOutput}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#30302A] bg-[#1A1A18] px-3 py-1.5 text-xs font-medium text-[#E5E5DC] hover:border-[#B3DF5B]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#B3DF5B]" />
                    <span>Morning Briefing (.md)</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Quick Stats Bar */}
          <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#242420] bg-[#111110] px-3 py-2">
              <div className="font-mono text-[10px] uppercase text-[#7E7E76]">
                Generated Files
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-[#F5F5F0]">
                {files.length} file{files.length === 1 ? '' : 's'}
              </div>
            </div>
            <div className="rounded-xl border border-[#242420] bg-[#111110] px-3 py-2">
              <div className="font-mono text-[10px] uppercase text-[#7E7E76]">
                Line Delta
              </div>
              <div className="mt-0.5 flex items-center gap-2 font-mono text-sm font-semibold tabular-nums">
                <span className="text-[#86EFAC]">+{totalAdded}</span>
                <span className="text-[#FCA5A5]">-{totalRemoved}</span>
              </div>
            </div>
            <div className="rounded-xl border border-[#242420] bg-[#111110] px-3 py-2">
              <div className="font-mono text-[10px] uppercase text-[#7E7E76]">
                Specialist Squad
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-[#B3DF5B]">
                {(activeWork.swarmPlan?.assignments ?? []).length || 1} assigned
              </div>
            </div>
            <div className="rounded-xl border border-[#242420] bg-[#111110] px-3 py-2">
              <div className="font-mono text-[10px] uppercase text-[#7E7E76]">
                De-Sloppify Gate
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-[#7DD3FC]">
                {activeWork.verificationChecks.filter((c) => c.status === 'pass').length}/
                {Math.max(1, activeWork.verificationChecks.length)} PASSED
              </div>
            </div>
          </div>
        </div>

        {/* History switcher if multiple real runs exist */}
        {workHistory.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            <span className="shrink-0 font-mono text-[11px] text-[#7D7D75]">
              Recent shifts:
            </span>
            {workHistory.slice(0, 6).map((item) => {
              const selected = item.id === activeWork.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectWork(item.id)}
                  className={`max-w-[210px] truncate rounded-md border px-2.5 py-1 text-[11px] transition-colors ${
                    selected
                      ? 'border-[#B3DF5B] bg-[#1E2514] text-[#F5F5F0]'
                      : 'border-[#292924] bg-[#161614] text-[#9A9A92] hover:text-white'
                  }`}
                >
                  {item.route ? `[${item.route.workflow}] ` : ''}
                  {item.prompt}
                </button>
              );
            })}
          </div>
        )}

        {/* Interactive Draggable & Scroll-Zoomable Output Workflow Map */}
        <div className="overflow-hidden rounded-2xl border border-[#2A2A26] bg-[#131311]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#23231F] bg-[#161614] px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              <img
                src={LAB_COIL_STICKER_IMAGE}
                alt=""
                aria-hidden="true"
                className="frankenstein-sticker pointer-events-none select-none h-7 w-7 -rotate-3 rounded-lg border border-[#2F3329] object-cover"
              />
              <Hand className="h-3.5 w-3.5 text-[#B3DF5B]" />
              <span className="font-semibold text-[#F5F5F0]">
                Output Workflow Map
              </span>
              <span className="font-mono text-[11px] text-[#8E8E86]">
                · Drag with hand cursor · Scroll wheel to zoom
              </span>
            </div>
            <span className="rounded-md border border-[#2C361D] bg-[#171D11] px-2 py-0.5 font-mono text-[10.5px] text-[#B3DF5B]">
              Caveman + Headroom + GSD Verified
            </span>
          </div>

          <div
            data-testid="output-workflow-canvas"
            onMouseDown={handleWfMouseDown}
            onMouseMove={handleWfMouseMove}
            onMouseUp={stopWfDrag}
            onMouseLeave={stopWfDrag}
            onWheel={handleWfWheel}
            className={`schematic-grid-bg relative h-44 w-full overflow-hidden select-none p-4 ${
              wfDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            <div
              className="flex h-full w-full items-center justify-center gap-2.5 origin-center transition-transform duration-75"
              style={{
                transform: `translate3d(${wfPan.x}px, ${wfPan.y}px, 0) scale(${wfZoom})`,
              }}
            >
              <div className="w-36 shrink-0 rounded-xl border border-[#B3DF5B]/75 bg-[#161913] p-2.5">
                <div className="flex items-center justify-between font-mono text-[9.5px] font-semibold text-[#B3DF5B]">
                  <span>U0 · Input</span>
                  <span className="rounded bg-[#222B17] px-1 py-0.5 text-[8.5px]">
                    {activeWork.swarmPlan?.rootTopic ?? 'TASK'}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-[10.5px] text-[#E5E5DC]">
                  {activeWork.prompt}
                </p>
              </div>

              <div className="flex flex-col items-center gap-0.5 shrink-0 font-mono text-[8.5px] text-[#B3DF5B]">
                <span className="rounded border border-[#36481E] bg-[#1A2112] px-1 py-0.5">
                  {activeWork.swarmPlan?.rootTopic ?? 'ROUTE'}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>

              <div className="w-38 shrink-0 rounded-xl border border-[#3B4C24] bg-[#161714] p-2.5">
                <div className="font-mono text-[9.5px] font-semibold text-[#F5F5F0]">
                  M1 · Manager Council
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {(activeWork.swarmPlan?.managers ?? ['senior_manager']).map((mId) => (
                    <span
                      key={mId}
                      className="rounded bg-[#222B17] px-1 py-0.5 font-mono text-[8.5px] text-[#B3DF5B]"
                    >
                      {PERSONA_BY_ID[mId]?.handle ?? `@${mId}`}
                    </span>
                  ))}
                </div>
                <div className="mt-1 font-mono text-[9px] text-[#8E8E86]">
                  {(activeWork.swarmPlan?.assignments ?? []).length} assigned
                </div>
              </div>

              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#B3DF5B]" />

              <div className="flex flex-wrap items-center gap-1.5 max-w-[240px]">
                {(activeWork.swarmPlan?.assignments ?? []).map((node) => (
                  <div
                    key={node.id}
                    className="rounded-lg border border-[#344222] bg-[#151613] px-2 py-1"
                  >
                    <div className="flex items-center gap-1 font-mono text-[9.5px] font-semibold text-[#F5F5F0]">
                      <span>{node.handle}</span>
                      <span className="rounded bg-[#1F2914] px-1 py-0.5 text-[8px] text-[#B3DF5B]">
                        {node.topicWord}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[8.5px] text-[#86EFAC]">
                      {node.status.toUpperCase()}
                    </div>
                  </div>
                ))}
              </div>

              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#7DD3FC]" />

              <div className="w-36 shrink-0 rounded-xl border border-[#2F4D5C] bg-[#14181A] p-2.5">
                <div className="flex items-center justify-between font-mono text-[9.5px] font-semibold text-[#7DD3FC]">
                  <span>R1 · Output</span>
                  <span>{activeWork.status === 'completed' ? 'DONE' : 'LIVE'}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-[10px] text-[#D5D5CC]">
                  {files.length} files · +{totalAdded} lines
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Live Running Progress */}
        {isRunning && activeWork.status === 'running' && (
          <div className="rounded-xl border border-[#2E381E] bg-[#171B12] p-4">
            <ThinkingIndicator label="Working" detail={statusDetail} />
            {activeWork.stages.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-[#262E1B] pt-3">
                {activeWork.stages.map((st, idx) => (
                  <div
                    key={`${st.role}-${idx}`}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="font-mono text-[#B3DF5B]">
                      {st.handle} · {st.headline}
                    </span>
                    <span className="font-mono text-[11px] text-[#8E8E86] tabular-nums">
                      {st.durationMs}ms
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Error Display */}
        {activeWork.status === 'error' && activeWork.errorMessage && (
          <div className="rounded-xl border border-[#5B2727] bg-[#241313] p-4 text-xs text-[#FCA5A5]">
            <div className="font-semibold">Execution Error</div>
            <p className="mt-1">{activeWork.errorMessage}</p>
          </div>
        )}

        {/* Main Verified Deliverable with Formatted Tables, Visual Diagram Cards & Code Blocks */}
        {activeWork.finalOutput && (
          <div
            ref={mainDeliverableRef}
            data-testid="deliverable-main-card"
            className={`rounded-2xl border bg-[#151513] p-5 transition-all duration-300 ${
              highlightedTarget === 'main'
                ? 'border-[#B3DF5B] shadow-[0_0_28px_rgba(179,223,91,0.22)]'
                : 'border-[#2B2B26]'
            }`}
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#242420] pb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F1F1EC]">
                <Sparkles className="h-3.5 w-3.5 text-[#B3DF5B]" />
                <span>Verified Deliverable &amp; Module Breakdown</span>
              </div>
              <span className="font-mono text-[11px] text-[#9A9A92]">
                Tables, architecture schematics &amp; verified source modules
              </span>
            </div>

            <div className="space-y-4">
              {blocks.map((block, idx) => {
                if (block.type === 'text') {
                  return <SafeMarkdownText key={idx} text={block.content} />;
                }

                if (block.type === 'diagram') {
                  return (
                    <ArchitectureDiagramCard
                      key={idx}
                      content={block.content}
                      copied={copiedIdx === idx}
                      onCopy={() => void copyText(block.content, idx)}
                    />
                  );
                }

                const matchedFile =
                  block.fileIndex !== undefined ? files[block.fileIndex] : undefined;
                const codeLines = block.content.split('\n');

                return (
                  <div
                    key={idx}
                    className="overflow-hidden rounded-xl border border-[#2B2B26] bg-[#0E0E0D]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#22221E] bg-[#161614] px-3.5 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#B3DF5B]" />
                        <span className="truncate font-mono text-xs font-semibold text-[#F1F1EC]">
                          {matchedFile?.path ?? `${block.language || 'code'} module`}
                        </span>
                        <span className="rounded bg-[#22221E] px-1.5 py-0.5 font-mono text-[10px] text-[#9A9A92]">
                          {block.language || 'code'} · {codeLines.length} lines
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void copyText(block.content, idx)}
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-[#C8C8BF] hover:text-[#B3DF5B]"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="h-3 w-3 text-[#B3DF5B]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="max-h-[420px] overflow-auto py-2.5 font-mono text-xs leading-6">
                      {codeLines.map((line, lineIdx) => (
                        <div
                          key={lineIdx}
                          className="flex items-start px-3 hover:bg-[#161814]"
                        >
                          <span className="w-9 shrink-0 select-none pr-3 text-right text-[10.5px] text-[#5E5E57] tabular-nums">
                            {lineIdx + 1}
                          </span>
                          <span
                            className={`min-w-0 flex-1 text-[#E7F0D6] ${
                              wrapLines
                                ? 'whitespace-pre-wrap break-words'
                                : 'whitespace-pre'
                            }`}
                          >
                            {line || ' '}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Independent @tester Verification Checks */}
        {activeWork.verificationChecks.length > 0 && (
          <div className="rounded-xl border border-[#272723] bg-[#151513] p-4">
            <div className="text-xs font-semibold text-[#F1F1EC]">
              Independent Verification &amp; De-Sloppify Checks
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {activeWork.verificationChecks.map((chk, idx) => (
                <div
                  key={`${chk.name}-${idx}`}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#23231F] bg-[#111110] p-3 text-xs"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {chk.status === 'pass' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B3DF5B]" />
                    ) : chk.status === 'warn' ? (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FCD34D]" />
                    ) : (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FCA5A5]" />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium text-[#E8E8E0]">{chk.name}</div>
                      <div className="mt-0.5 text-[11.5px] text-[#94948C]">
                        {chk.detail}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[10px] font-semibold uppercase ${
                      chk.status === 'pass'
                        ? 'text-[#B3DF5B]'
                        : chk.status === 'warn'
                          ? 'text-[#FCD34D]'
                          : 'text-[#FCA5A5]'
                    }`}
                  >
                    {chk.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Agent Handoff Trail (Work Distribution Audit) */}
        {activeWork.stages.length > 0 && (
          <div className="rounded-xl border border-[#272723] bg-[#151513] p-4">
            <div className="text-xs font-semibold text-[#F1F1EC]">
              AI Night Shift Handoff Trail ({activeWork.stages.length} specialist pass
              {activeWork.stages.length === 1 ? '' : 'es'})
            </div>
            <div className="mt-3 space-y-2">
              {activeWork.stages.map((st, idx) => {
                const key = `${st.role}-${idx}`;
                const open = Boolean(expandedStages[key]);
                const isHighlighted = highlightedTarget === key;
                return (
                  <div
                    key={key}
                    ref={(el) => {
                      stageRefs.current[key] = el;
                    }}
                    className={`rounded-lg border bg-[#121211] transition-all duration-300 ${
                      isHighlighted
                        ? 'border-[#B3DF5B] shadow-[0_0_24px_rgba(179,223,91,0.22)]'
                        : 'border-[#242420]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedStages((prev) => ({ ...prev, [key]: !prev[key] }))
                      }
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs hover:bg-[#191917]"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {open ? (
                          <ChevronDown className="h-3.5 w-3.5 text-[#8E8E86]" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-[#8E8E86]" />
                        )}
                        <span className="font-mono font-semibold text-[#B3DF5B]">
                          {st.handle}
                        </span>
                        {st.topicWord && (
                          <span className="rounded bg-[#1E2713] px-1.5 py-0.5 font-mono text-[10px] text-[#B3DF5B]">
                            {st.topicWord}
                          </span>
                        )}
                        <span className="truncate text-[#D5D5CC]">{st.headline}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-[#7F7F77] tabular-nums">
                        {st.durationMs}ms
                      </span>
                    </button>
                    {open && (
                      <div className="border-t border-[#22221E] px-4 py-3">
                        <SafeMarkdownText text={st.content} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
