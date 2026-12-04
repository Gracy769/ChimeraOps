import {
  ArrowRight,
  Bot,
  Crown,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import {
  BRAIN_JAR_STICKER_IMAGE,
  FRANKENSTEIN_STICKER_IMAGE,
  PROVIDER_PROFILES,
  SKULL_PCB_STICKER_IMAGE,
  TESLA_HAND_STICKER_IMAGE,
} from '../warroom/incidents';
import { PERSONA_BY_ID, PERSONA_ROSTER } from '../warroom/personaCatalog';
import type {
  PersonaDepartment,
  PersonaProfile,
  ProviderId,
  WarRoomState,
} from '../warroom/types';

interface BotsViewProps {
  state: WarRoomState;
  onSelectProvider: (providerId: ProviderId) => void;
  onDispatchBot: (botPrompt: string) => void;
}

const STICKER_MAP: Record<PersonaProfile['stickerKey'], string> = {
  frankenstein: FRANKENSTEIN_STICKER_IMAGE,
  skull: SKULL_PCB_STICKER_IMAGE,
  brain: BRAIN_JAR_STICKER_IMAGE,
  tesla: TESLA_HAND_STICKER_IMAGE,
};

type BotFilter = 'All' | 'Managers' | PersonaDepartment;

const BOT_FILTERS: BotFilter[] = [
  'All',
  'Managers',
  'Engineering',
  'Infrastructure',
  'Product & People',
  'Quality & Security',
];

export function BotsView({
  state,
  onSelectProvider,
  onDispatchBot,
}: BotsViewProps) {
  const [stickerFailed, setStickerFailed] = useState(false);
  const [activeFilter, setActiveFilter] = useState<BotFilter>('All');

  const managerCount = PERSONA_ROSTER.filter((p) => p.tier === 'manager').length;
  const specialistCount = PERSONA_ROSTER.filter((p) => p.tier === 'specialist').length;

  const filteredBots = PERSONA_ROSTER.filter((bot) => {
    if (activeFilter === 'All') return true;
    if (activeFilter === 'Managers') return bot.tier === 'manager';
    return bot.department === activeFilter;
  });

  return (
    <div className="flex-1 overflow-y-auto bg-[#121211] px-6 py-10 pb-20 md:px-12 md:py-12">
      <div className="mx-auto max-w-[1080px] space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252521] pb-5">
          <div className="flex items-center gap-4">
            {!stickerFailed && (
              <img
                src={FRANKENSTEIN_STICKER_IMAGE}
                alt="ChimeraOps Persona Squad sticker"
                referrerPolicy="no-referrer"
                onError={() => setStickerFailed(true)}
                className="frankenstein-sticker h-14 w-14 shrink-0 -rotate-3 rounded-xl border border-[#2F3329] object-cover"
              />
            )}
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#F5F5F0]">
                Persona Bots &amp; Manager Council
              </h1>
              <p className="mt-1 text-sm text-[#95958D]">
                {managerCount} managers break every topic down and assign work exclusively to the relevant subset of {specialistCount} domain specialists, then synthesize one cohesive solution.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 font-mono text-xs text-[#B3DF5B]">
            <span className="inline-flex items-center gap-1.5">
              <Crown className="h-3.5 w-3.5" />
              <span>{managerCount} Managers</span>
            </span>
            <span className="text-[#4B4B44]">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              <span>{specialistCount} Specialists</span>
            </span>
          </div>
        </div>

        {/* Department / Tier Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {BOT_FILTERS.map((filter) => {
            const active = activeFilter === filter;
            const count =
              filter === 'All'
                ? PERSONA_ROSTER.length
                : filter === 'Managers'
                  ? managerCount
                  : PERSONA_ROSTER.filter((p) => p.department === filter).length;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setActiveFilter(filter)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#B3DF5B] bg-[#202716] text-[#B3DF5B]'
                    : 'border-[#272723] bg-[#171715] text-[#9A9A92] hover:border-[#3D3D36] hover:text-white'
                }`}
              >
                {filter} ({count})
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredBots.map((bot, idx) => {
            const manager = bot.reportsTo ? PERSONA_BY_ID[bot.reportsTo] : null;
            const isManager = bot.tier === 'manager';
            return (
              <div
                key={bot.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                  isManager
                    ? 'border-[#394A22] bg-[#181B14]'
                    : 'border-[#272723] bg-[#181816]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={STICKER_MAP[bot.stickerKey]}
                        alt={`${bot.name} sticker`}
                        referrerPolicy="no-referrer"
                        className={`frankenstein-sticker h-10 w-10 shrink-0 rounded-xl border border-[#2F3329] object-cover ${
                          idx % 2 === 0 ? '-rotate-3' : 'rotate-3'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {isManager ? (
                            <Crown className="h-3.5 w-3.5 shrink-0 text-[#B3DF5B]" />
                          ) : (
                            <Bot className="h-3.5 w-3.5 shrink-0 text-[#7DD3FC]" />
                          )}
                          <span className="truncate font-mono text-xs font-semibold text-[#F5F5F0]">
                            {bot.handle}
                          </span>
                        </div>
                        <h2 className="mt-0.5 truncate text-xs font-semibold text-[#D0D0C7]">
                          {bot.name}
                        </h2>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        isManager
                          ? 'bg-[#263218] text-[#B3DF5B]'
                          : 'bg-[#22221E] text-[#C8C8BF]'
                      }`}
                    >
                      {bot.defaultTopicTag}
                    </span>
                  </div>

                  <p className="mt-2 text-[11px] font-medium text-[#8C8C84]">
                    {bot.title} · {bot.department}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#A3A39B]">
                    {bot.bio}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-[#7F7F77]">
                    <span>
                      {isManager
                        ? manager
                          ? `Council · Reports to ${manager.handle}`
                          : 'Council Lead'
                        : manager
                          ? `Reports to ${manager.handle}`
                          : 'Specialist'}
                    </span>
                    <span className="truncate text-[#9A9A91]">
                      {bot.expertiseTags.slice(0, 3).join(' · ')}
                    </span>
                  </div>
                </div>

                <div className="mt-3.5 border-t border-[#242420] pt-3">
                  <button
                    type="button"
                    onClick={() => onDispatchBot(bot.defaultPrompt)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B3DF5B] hover:underline"
                  >
                    <span>Assign Task to {bot.handle}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <section className="rounded-2xl border border-[#272723] bg-[#171715] p-5">
          <h2 className="text-sm font-semibold text-[#F1F1EC]">
            Server-Side Provider Adapters (Hermes Provider ABC / Rakazo BYOM)
          </h2>
          <p className="mt-1 text-xs text-[#909088]">
            Switch which model backend powers the swarm. All credentials remain strictly on the server—never entered in browser UI.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PROVIDER_PROFILES.map((p) => {
              const active = state.providerId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectProvider(p.id)}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-[#B3DF5B] bg-[#202716] text-[#F5F5F0]'
                      : 'border-[#2A2A26] bg-[#141413] text-[#C4C4BC] hover:border-[#42423B]'
                  }`}
                >
                  <div className="text-xs font-semibold">{p.name}</div>
                  <div className="mt-1 text-[11px] text-[#8E8E86]">{p.origin}</div>
                  <div className="mt-2 font-mono text-[10px] text-[#B3DF5B]">
                    {active ? 'Selected' : p.latencyLabel}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
