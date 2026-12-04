import {
  BookOpen,
  Bot,
  Brain,
  Cpu,
  MessageSquare,
  Plug,
} from 'lucide-react';
import type { ComponentType } from 'react';

export type RailSection =
  | 'home'
  | 'workspace'
  | 'bots'
  | 'memory'
  | 'skills'
  | 'apps';

interface IconRailProps {
  activeSection: RailSection;
  onSelectSection: (section: RailSection) => void;
  hasActiveOutage: boolean;
}

const RAIL_ITEMS: Array<{
  id: RailSection;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Chats', icon: MessageSquare },
  { id: 'workspace', label: 'Swarm', icon: Cpu },
  { id: 'bots', label: 'Bots', icon: Bot },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'skills', label: 'Skills', icon: BookOpen },
  { id: 'apps', label: 'Apps', icon: Plug },
];

export function ChimeraEmblem({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M9 7H25M9 7V29M9 17H21"
        stroke="#B3DF5B"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="25" cy="7" r="3" fill="#B3DF5B" />
      <circle cx="21" cy="17" r="2.75" fill="#B3DF5B" />
      <circle cx="9" cy="29" r="3" fill="#B3DF5B" />
      <path
        d="M15 24L27 24M19 20.5V27.5M23.5 20.5V27.5"
        stroke="#B3DF5B"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconRail({
  activeSection,
  onSelectSection,
  hasActiveOutage,
}: IconRailProps) {
  return (
    <>
      {/* Desktop Left Vertical Rail (OpenBot-inspired) */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:flex w-[72px] shrink-0 flex-col items-center justify-between border-r border-[#232320] bg-[#10100F] py-3.5 select-none"
      >
        <div className="flex w-full flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectSection('home')}
            aria-label="ChimeraOps Home"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#282824] bg-[#171715] transition-colors hover:border-[#B3DF5B]/60 focus-visible:outline-2 focus-visible:outline-[#B3DF5B]"
          >
            <ChimeraEmblem className="h-6 w-6" />
          </button>

          <nav className="mt-2 flex w-full flex-col items-center gap-1.5">
            {RAIL_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex w-full flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#B3DF5B] ${
                    isActive
                      ? 'text-[#F4F4EF]'
                      : 'text-[#87877E] hover:text-[#D9D9D0]'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#B3DF5B]"
                    />
                  )}
                  <span
                    className={`flex h-8 w-10 items-center justify-center rounded-lg transition-colors ${
                      isActive ? 'bg-[#21211E]' : 'hover:bg-[#191917]'
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="whitespace-nowrap leading-none">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-1.5 pb-1">
          <div
            title={hasActiveOutage ? 'Outage standby active' : 'Live store healthy'}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2C2C28] bg-[#1C1C1A] font-mono text-[11px] font-semibold text-[#D6D6CD]"
          >
            CO
          </div>
          <span className="font-mono text-[10px] text-[#66665F]">v2.0</span>
        </div>
      </aside>

      {/* Mobile Compact Bottom Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex h-14 items-center justify-around border-t border-[#232320] bg-[#10100F]/95 px-2 backdrop-blur md:hidden"
      >
        {RAIL_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-2 text-[10px] font-medium ${
                isActive ? 'text-[#B3DF5B]' : 'text-[#8D8D85]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
