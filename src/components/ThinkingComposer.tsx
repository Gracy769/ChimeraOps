import { ArrowUp, Plus, Square } from 'lucide-react';
import type { FormEvent, KeyboardEvent, ReactNode } from 'react';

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

interface OrbitingComposerProps {
  id: string;
  ariaLabel: string;
  value: string;
  placeholder: string;
  rows?: number;
  isThinking: boolean;
  onChange: (value: string) => void;
  onSubmit: (e?: FormEvent) => void;
  onStop?: () => void;
  leftControls?: ReactNode;
  onPlusClick?: () => void;
  plusTitle?: string;
  compact?: boolean;
}

/**
 * Prompt composer with the OpenBot Image 2 orbiting border spark + Stop (■) button
 * while the AI/Swarm is thinking or working.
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
  onStop,
  leftControls,
  onPlusClick,
  plusTitle = 'Attach sample stack trace',
  compact = false,
}: OrbitingComposerProps) {
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isThinking) {
        onSubmit();
      }
    }
  };

  return (
    <div className="relative rounded-2xl">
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
          <div className="flex min-w-0 items-center gap-2">
            {onPlusClick && (
              <button
                type="button"
                onClick={onPlusClick}
                title={plusTitle}
                aria-label={plusTitle}
                className={`flex items-center justify-center rounded-xl border border-[#2D2D28] bg-[#242421] text-[#B8B8AF] transition-colors hover:border-[#45453E] hover:text-white ${
                  compact ? 'h-7 w-7' : 'h-9 w-9'
                }`}
              >
                <Plus className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
              </button>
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
              type="submit"
              aria-label="Launch Chimera Orchestrator"
              className={`flex items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[#B3DF5B] ${
                compact ? 'h-7 w-7' : 'h-10 w-10'
              } ${
                value.trim().length > 0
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
