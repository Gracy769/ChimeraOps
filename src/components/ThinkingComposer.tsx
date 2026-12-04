import {
  AlertTriangle,
  ArrowUp,
  FileCode2,
  FileText,
  Paperclip,
  Plus,
  Square,
  X,
} from 'lucide-react';
import {
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { FRANKENSTEIN_STICKER_IMAGE } from '../warroom/incidents';
import { validateAttachmentFile } from '../warroom/taskRouter';

interface ThinkingIndicatorProps {
  label?: string;
  detail?: string;
}

/** Exact OpenBot-inspired subtle "Thinking" shimmer state in the chat stream */
export function ThinkingIndicator({
  label = 'Thinking',
  detail,
}: ThinkingIndicatorProps) {
  return (
    <div
      data-testid="thinking-indicator"
      className="flex items-center gap-2.5 py-2 select-none"
      aria-live="polite"
    >
      <img
        src={FRANKENSTEIN_STICKER_IMAGE}
        alt=""
        aria-hidden="true"
        className="kiroween-ghost-working h-5 w-5 shrink-0 rounded-md border border-[#3C4B24] object-cover"
      />
      <span className="thinking-shimmer text-sm font-medium tracking-wide">
        {label}
      </span>
      {detail && (
        <span className="truncate font-mono text-[11px] text-[#7E7E76]">
          · {detail}
        </span>
      )}
    </div>
  );
}

/** Subtle animated 3-dot working badge for the Conversations sidebar (OpenBot Image 2) */
export function WorkingDotsLabel() {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#B3DF5B]">
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        <span className="working-dot-1 h-1 w-1 rounded-full bg-[#B3DF5B]" />
        <span className="working-dot-2 h-1 w-1 rounded-full bg-[#B3DF5B]" />
        <span className="working-dot-3 h-1 w-1 rounded-full bg-[#B3DF5B]" />
      </span>
      <span>Working</span>
    </span>
  );
}

export interface AttachedPromptFile {
  id: string;
  name: string;
  sizeBytes: number;
  content: string;
}

interface OrbitingComposerProps {
  id: string;
  ariaLabel: string;
  value: string;
  placeholder: string;
  rows?: number;
  isThinking: boolean;
  onChange: (value: string) => void;
  onSubmit: (e?: FormEvent) => void;
  onSubmitPrompt?: (enrichedPrompt: string) => void;
  onStop?: () => void;
  leftControls?: ReactNode;
  onPlusClick?: () => void;
  plusTitle?: string;
  compact?: boolean;
}

const ACCEPTED_FILE_EXTENSIONS =
  '.ts,.tsx,.js,.jsx,.py,.go,.rs,.sql,.json,.md,.txt,.log,.yaml,.yml,.csv,.html,.css,.diff,.patch,.sh,.toml';

/**
 * Prompt composer with:
 * - Interactive `+` attachment & context menu (file picker that strictly rejects .zip archives,
 *   stack-trace injector, @skill_bot Skill Broker trigger, and @common_people Public Pulse trigger)
 * - Attached file chips & automatic prompt enrichment
 * - OpenBot orbiting border spark + Stop (■) button while the Swarm is working
 */
export function OrbitingComposer({
  id,
  ariaLabel,
  value,
  placeholder,
  rows = 3,
  isThinking,
  onChange,
  onSubmit,
  onSubmitPrompt,
  onStop,
  leftControls,
  onPlusClick,
  plusTitle = 'Open attachments & context menu',
  compact = false,
}: OrbitingComposerProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<AttachedPromptFile[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleTriggerSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (isThinking) return;

    if (attachedFiles.length > 0) {
      const attachmentBlock = attachedFiles
        .map((f) => {
          const ext = f.name.includes('.') ? f.name.split('.').pop() ?? 'txt' : 'txt';
          return `// File: ${f.name}\n\`\`\`${ext}\n${f.content.slice(0, 14_000)}\n\`\`\``;
        })
        .join('\n\n');
      const combined = value.trim()
        ? `${value.trim()}\n\nATTACHED FILES:\n${attachmentBlock}`
        : `Analyze and solve the following attached file(s):\n\n${attachmentBlock}`;
      setAttachedFiles([]);
      setAttachmentError(null);
      setMenuOpen(false);
      onChange(combined);
      if (onSubmitPrompt) {
        onSubmitPrompt(combined);
        return;
      }
    }

    setMenuOpen(false);
    if (onSubmitPrompt && value.trim()) {
      onSubmitPrompt(value.trim());
      return;
    }
    onSubmit(e);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isThinking) {
        handleTriggerSubmit();
      }
    }
  };

  const handleFileSelection = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setAttachmentError(null);
    const newlyAttached: AttachedPromptFile[] = [];

    for (const file of Array.from(fileList)) {
      const verdict = validateAttachmentFile({
        name: file.name,
        type: file.type,
        size: file.size,
      });
      if (!verdict.ok) {
        setAttachmentError(verdict.error);
        continue;
      }

      try {
        const text = await file.text();
        newlyAttached.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          sizeBytes: file.size,
          content: text.slice(0, 24_000),
        });
      } catch {
        setAttachmentError(`Could not read text from "${file.name}".`);
      }
    }

    if (newlyAttached.length > 0) {
      setAttachedFiles((prev) => [...prev, ...newlyAttached].slice(0, 6));
      if (!value.trim()) {
        onChange(
          `Inspect attached file(s) (${newlyAttached.map((f) => f.name).join(', ')}) and provide a verified solution.`
        );
      }
    }

    e.target.value = '';
    setMenuOpen(false);
  };

  const removeAttachedFile = (fileId: string) => {
    setAttachedFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  return (
    <div className="relative rounded-2xl">
      {/* Hidden File Input (ZIP archives strictly excluded from accept & blocked by validator) */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPTED_FILE_EXTENSIONS}
        onChange={(e) => void handleFileSelection(e)}
        data-testid={`${id}-file-input`}
        className="hidden"
        aria-label="Upload code, log, or text files (ZIP files not accepted)"
      />

      {/* OpenBot-style animated traveling perimeter trace + glowing orbiting spark when thinking */}
      {isThinking && (
        <svg
          aria-hidden="true"
          viewBox="0 0 400 120"
          preserveAspectRatio="none"
          className="pointer-events-none absolute -inset-[1px] z-10 h-[calc(100%+2px)] w-[calc(100%+2px)] overflow-visible"
        >
          <rect
            x="1"
            y="1"
            width="398"
            height="118"
            rx="15"
            ry="15"
            fill="none"
            stroke="#B3DF5B"
            strokeWidth="1.75"
            pathLength={100}
            className="composer-orbit-trace"
          />
          <circle r="4" fill="#B3DF5B">
            <animateMotion
              dur="2.2s"
              repeatCount="indefinite"
              path="M 16 1 H 384 A 15 15 0 0 1 399 16 V 104 A 15 15 0 0 1 384 119 H 16 A 15 15 0 0 1 1 104 V 16 A 15 15 0 0 1 16 1 Z"
            />
          </circle>
        </svg>
      )}

      <div
        className={`relative rounded-2xl border bg-[#1D1D1B] transition-colors ${
          isThinking
            ? 'border-[#394A22]'
            : 'border-[#2F2F2A] focus-within:border-[#494940]'
        } ${compact ? 'p-2.5' : 'p-4 shadow-2xl shadow-black/40'}`}
      >
        {/* ZIP / Archive Rejection Warning Banner */}
        {attachmentError && (
          <div
            data-testid="attachment-error-banner"
            role="alert"
            className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#7F1D1D] bg-[#261212] px-3 py-2 text-xs text-[#FCA5A5]"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#F87171]" />
              <span>{attachmentError}</span>
            </div>
            <button
              type="button"
              onClick={() => setAttachmentError(null)}
              aria-label="Dismiss attachment error"
              className="rounded p-0.5 text-[#FCA5A5] hover:bg-[#3B1818] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Attached File Chips Bar */}
        {attachedFiles.length > 0 && (
          <div
            data-testid="attached-files-bar"
            className="mb-2.5 flex flex-wrap items-center gap-1.5"
          >
            {attachedFiles.map((file) => (
              <span
                key={file.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#32421C] bg-[#172011] px-2.5 py-1 font-mono text-[11px] text-[#D8F399]"
              >
                <FileCode2 className="h-3 w-3 text-[#B3DF5B]" />
                <span className="max-w-[160px] truncate">{file.name}</span>
                <span className="text-[10px] text-[#8E9E75]">
                  ({Math.max(1, Math.round(file.sizeBytes / 1024))} KB)
                </span>
                <button
                  type="button"
                  onClick={() => removeAttachedFile(file.id)}
                  aria-label={`Remove ${file.name}`}
                  className="ml-0.5 rounded p-0.5 text-[#9AA886] hover:bg-[#253219] hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <label htmlFor={id} className="sr-only">
          {ariaLabel}
        </label>
        <textarea
          id={id}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full resize-none bg-transparent leading-relaxed text-[#F3F3EE] placeholder-[#82827A] focus:outline-none ${
            compact ? 'text-xs' : 'text-[15px]'
          }`}
        />

        <div className={`${compact ? 'mt-1.5' : 'mt-3'} flex items-center justify-between gap-2`}>
          <div className="relative flex min-w-0 items-center gap-2">
            {/* + Button opens the compact File Attachment Menu */}
            <button
              type="button"
              data-testid={`${id}-plus-btn`}
              onClick={() => setMenuOpen((open) => !open)}
              title={plusTitle}
              aria-label={plusTitle}
              aria-expanded={menuOpen}
              className={`flex items-center justify-center rounded-xl border transition-colors ${
                menuOpen
                  ? 'border-[#B3DF5B] bg-[#222B16] text-[#B3DF5B]'
                  : 'border-[#2D2D28] bg-[#242421] text-[#B8B8AF] hover:border-[#45453E] hover:text-white'
              } ${compact ? 'h-7 w-7' : 'h-9 w-9'}`}
            >
              <Plus
                className={`transition-transform ${menuOpen ? 'rotate-45' : ''} ${
                  compact ? 'h-3.5 w-3.5' : 'h-4 w-4'
                }`}
              />
            </button>

            {/* Compact Floating + File Menu (opens upward so it never overflows off the bottom of the screen) */}
            {menuOpen && (
              <div
                data-testid="plus-attachment-menu"
                className=" absolute bottom-full left-0 z-40 mb-2 w-72 rounded-2xl border border-[#313B22] bg-[#151712] p-2 shadow-[0_18px_48px_rgba(0,0,0,0.8)]"
              >
                <div className="flex items-center justify-between border-b border-[#252A1D] px-2.5 pb-1.5 pt-0.5">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#B3DF5B]">
                    Attach Files
                  </span>
                  <span className="rounded bg-[#221A17] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#FCA5A5]">
                    No .ZIP files
                  </span>
                </div>

                <div className="mt-1.5 space-y-1">
                  <button
                    type="button"
                    data-testid="menu-attach-files-btn"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[#202618]"
                  >
                    <Paperclip className="mt-0.5 h-4 w-4 shrink-0 text-[#B3DF5B]" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F5F5F0]">
                        Upload Source Code Files
                      </div>
                      <p className="text-[10.5px] text-[#95958D]">
                        .ts, .tsx, .js, .py, .go, .rs, .sql, .sh
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="menu-attach-logs-btn"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[#202618]"
                  >
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#9AD94B]" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F5F5F0]">
                        Upload Logs, Docs, or Configs
                      </div>
                      <p className="text-[10.5px] text-[#95958D]">
                        .log, .md, .txt, .json, .yaml, .diff
                      </p>
                    </div>
                  </button>

                  {attachedFiles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAttachedFiles([]);
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-xl border-t border-[#24291D] px-2.5 py-1.5 text-left text-[11px] font-medium text-[#FCA5A5] transition-colors hover:bg-[#261616]"
                    >
                      <span>Clear attached files ({attachedFiles.length})</span>
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {leftControls}
          </div>

          {isThinking && onStop ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop Chimera Orchestrator"
              title="Stop active swarm"
              className={`flex items-center justify-center rounded-full bg-[#F2F2EC] text-[#141413] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#B3DF5B] ${
                compact ? 'h-7 w-7' : 'h-10 w-10'
              }`}
            >
              <Square className={compact ? 'h-3 w-3 fill-current' : 'h-3.5 w-3.5 fill-current'} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleTriggerSubmit()}
              aria-label="Launch Chimera Orchestrator"
              className={`flex items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[#B3DF5B] ${
                compact ? 'h-7 w-7' : 'h-10 w-10'
              } ${
                value.trim().length > 0 || attachedFiles.length > 0
                  ? 'bg-[#B3DF5B] text-[#141413] hover:bg-[#C4EC75]'
                  : 'bg-[#2C2C28] text-[#B8B8B0] hover:bg-[#B3DF5B] hover:text-[#141413]'
              }`}
            >
              <ArrowUp
                className={compact ? 'h-3.5 w-3.5 stroke-[2.4]' : 'h-4 w-4 stroke-[2.4]'}
              />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
