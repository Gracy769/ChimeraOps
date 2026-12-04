import type { ModeLabel } from '../runtime/runtimeStatus';

const STYLES: Record<ModeLabel, string> = {
  LIVE: 'border-[#4D7C0F] bg-[#1A2410] text-[#B3DF5B]',
  'NOT CONFIGURED': 'border-[#6B5B1E] bg-[#2A2410] text-[#F5D06B]',
  RECORDED: 'border-[#3A3A34] bg-[#1C1C1A] text-[#B8B8AF]',
};

export function RuntimeBadge({ mode, label }: { mode: ModeLabel; label?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${STYLES[mode]}`}
    >
      {label ?? mode}
    </span>
  );
}
