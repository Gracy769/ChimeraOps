import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Globe,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { BRAIN_JAR_STICKER_IMAGE } from '../warroom/incidents';
import type {
  HermesMarketplaceEntry,
  HermesSkill,
  WarRoomState,
} from '../warroom/types';

interface HermesHubViewProps {
  state: WarRoomState;
  onToggleSkill: (skillId: string) => void;
  onInstallSkill: (skill: HermesSkill) => void;
  onRemoveSkill: (skillId: string) => void;
}

export function HermesHubView({
  state,
  onToggleSkill,
  onInstallSkill,
  onRemoveSkill,
}: HermesHubViewProps) {
  const [subTab, setSubTab] = useState<'installed' | 'marketplace'>('installed');
  const [expandedSkills, setExpandedSkills] = useState<Record<string, boolean>>({});
  const [stickerFailed, setStickerFailed] = useState(false);

  // Marketplace sync state
  const [marketEntries, setMarketEntries] = useState<HermesMarketplaceEntry[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncSource, setSyncSource] = useState<string>('not synced');
  const [totalIndexed, setTotalIndexed] = useState<number>(0);
  const [syncedAt, setSyncedAt] = useState<string>('');
  const [syncError, setSyncError] = useState<string | null>(null);

  // GitHub direct import state
  const [importInput, setImportInput] = useState('');
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [installBanner, setInstallBanner] = useState<string | null>(null);

  const syncMarketplace = async (refresh = false, q = searchQuery, cat = activeCategory) => {
    setSyncLoading(true);
    setSyncError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (cat && cat !== 'all') params.set('category', cat);
      if (refresh) params.set('refresh', '1');

      const res = await fetch(`/api/hermes/marketplace?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Unable to sync NousResearch Hermes Marketplace.');
      }
      setMarketEntries(Array.isArray(data.skills) ? data.skills : []);
      setCategories(Array.isArray(data.categories) ? data.categories : []);
      setSyncSource(
        data.source === 'live-hermes-hub'
          ? 'Live NousResearch Hermes Hub'
          : 'Bundled Hermes Official Index'
      );
      setTotalIndexed(Number(data.totalIndexed ?? 0));
      setSyncedAt(data.syncedAt ? new Date(data.syncedAt).toISOString().slice(11, 19) + ' UTC' : '');
    } catch (err: unknown) {
      setSyncError(err instanceof Error ? err.message : 'Marketplace sync failed.');
    } finally {
      setSyncLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'marketplace' && marketEntries.length === 0 && !syncLoading) {
      void syncMarketplace(false);
    }
  }, [subTab]);

  const handleInstallFromEntry = async (entry: HermesMarketplaceEntry) => {
    const targetUrl = entry.rawUrl || `${entry.repo}/${entry.path}`;
    setInstallingId(entry.id);
    setSyncError(null);
    setInstallBanner(null);
    try {
      const res = await fetch('/api/hermes/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          urlOrSlug: targetUrl,
          name: entry.name,
          category: entry.category,
          trustLevel: entry.trustLevel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Failed to install ${entry.name}.`);
      }
      const installed = data.skill as HermesSkill;
      onInstallSkill(installed);
      setExpandedSkills((prev) => ({ ...prev, [installed.id]: true }));
      setInstallBanner(
        `Installed "${installed.name}" from ${entry.repo} — now active in the War Room swarm.`
      );
    } catch (err: unknown) {
      setSyncError(err instanceof Error ? err.message : 'Install failed.');
    } finally {
      setInstallingId(null);
    }
  };

  const handleDirectImport = async (e: FormEvent) => {
    e.preventDefault();
    if (!importInput.trim()) return;
    setInstallingId('direct-import');
    setSyncError(null);
    setInstallBanner(null);
    try {
      const res = await fetch('/api/hermes/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urlOrSlug: importInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not import SKILL.md from GitHub.');
      }
      const installed = data.skill as HermesSkill;
      onInstallSkill(installed);
      setExpandedSkills((prev) => ({ ...prev, [installed.id]: true }));
      setImportInput('');
      setSubTab('installed');
      setInstallBanner(
        `Imported "${installed.name}" (${installed.folder}) and injected into active swarm prompt.`
      );
    } catch (err: unknown) {
      setSyncError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setInstallingId(null);
    }
  };

  const enabledCount = state.skills.filter((s) => s.enabled).length;

  return (
    <div className="chimera-iso-bg flex-1 overflow-y-auto px-6 py-10 pb-20 md:px-12 md:py-12">
      <div className="mx-auto max-w-[1060px] space-y-6">
        {/* Header with Brain Jar Lab Sticker */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252521] pb-5">
          <div className="flex items-center gap-4">
            {!stickerFailed && (
              <img
                src={BRAIN_JAR_STICKER_IMAGE}
                alt="Hermes Neural Specimen Jar sticker"
                referrerPolicy="no-referrer"
                onError={() => setStickerFailed(true)}
                className="frankenstein-sticker h-14 w-14 shrink-0 rotate-3 rounded-xl border border-[#2F3329] object-cover"
              />
            )}
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#F5F5F0]">
                Skills &amp; Marketplace by Hermes
              </h1>
              <p className="mt-1 text-sm text-[#95958D]">
                Official <span className="font-mono text-[#D5D5CC]">nousresearch/hermes-agent</span>{' '}
                SKILL.md runbooks synced live from Hermes Hub and injected directly into every specialist agent.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[#B3DF5B] tabular-nums">
              {enabledCount}/{state.skills.length} Active
            </span>
          </div>
        </div>

        {/* Sub-Navigation + Direct GitHub Import Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 rounded-lg border border-[#272723] bg-[#181816] p-1">
            <button
              type="button"
              onClick={() => setSubTab('installed')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === 'installed'
                  ? 'bg-[#B3DF5B] text-[#141413]'
                  : 'text-[#9A9A91] hover:text-white'
              }`}
            >
              Installed Skills ({state.skills.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('marketplace')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === 'marketplace'
                  ? 'bg-[#B3DF5B] text-[#141413]'
                  : 'text-[#9A9A91] hover:text-white'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Marketplace by Hermes</span>
            </button>
          </div>

          <form onSubmit={handleDirectImport} className="flex flex-1 items-center gap-2 min-w-[280px] max-w-[480px]">
            <input
              type="text"
              value={importInput}
              onChange={(e) => setImportInput(e.target.value)}
              placeholder="Import GitHub SKILL.md (e.g. nousresearch/hermes-agent/skills/software-development/dogfood)"
              aria-label="Import GitHub Hermes SKILL.md URL or slug"
              className="flex-1 rounded-lg border border-[#2C2C27] bg-[#171715] px-3 py-1.5 font-mono text-xs text-[#F1F1EC] placeholder-[#73736B] focus:border-[#B3DF5B] focus:outline-none"
            />
            <button
              type="submit"
              disabled={installingId === 'direct-import' || !importInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B4C24] bg-[#212A16] px-3 py-1.5 text-xs font-semibold text-[#B3DF5B] transition-colors hover:bg-[#2A361B] disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{installingId === 'direct-import' ? 'Fetching...' : 'Import'}</span>
            </button>
          </form>
        </div>

        {installBanner && (
          <div className="rounded-xl border border-[#354B1E] bg-[#192112] px-4 py-2.5 text-xs text-[#D5F0A0]">
            {installBanner}
          </div>
        )}
        {syncError && (
          <div className="rounded-xl border border-[#5B2727] bg-[#241313] px-4 py-2.5 text-xs text-[#FCA5A5]">
            {syncError}
          </div>
        )}

        {/* TAB 1: INSTALLED SKILLS (COLLAPSIBLE ACCORDION) */}
        {subTab === 'installed' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#252521] bg-[#161614] px-4 py-2.5">
              <span className="text-xs text-[#9A9A92]">
                Click any skill to expand or collapse its <span className="font-mono text-[#D5D5CC]">SKILL.md</span> instructions.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    for (const s of state.skills) next[s.id] = true;
                    setExpandedSkills(next);
                  }}
                  className="rounded-lg border border-[#2F2F2A] bg-[#1C1C1A] px-2.5 py-1 text-[11px] font-medium text-[#D5D5CC] hover:border-[#B3DF5B] hover:text-white"
                >
                  Expand All
                </button>
                <button
                  type="button"
                  onClick={() => setExpandedSkills({})}
                  className="rounded-lg border border-[#2F2F2A] bg-[#1C1C1A] px-2.5 py-1 text-[11px] font-medium text-[#9A9A92] hover:border-[#B3DF5B] hover:text-white"
                >
                  Collapse All
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {state.skills.map((skill) => {
                const isExpanded = Boolean(expandedSkills[skill.id]);
                return (
                  <div
                    key={skill.id}
                    className={`overflow-hidden rounded-xl border transition-colors ${
                      isExpanded
                        ? 'border-[#B3DF5B]/75 bg-[#191B15]'
                        : 'border-[#272723] bg-[#171715] hover:border-[#3A3A33]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 p-4">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSkills((prev) => ({
                            ...prev,
                            [skill.id]: !prev[skill.id],
                          }))
                        }
                        aria-expanded={isExpanded}
                        className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                      >
                        {isExpanded ? (
                          <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-[#B3DF5B]" />
                        ) : (
                          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[#84847C]" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-semibold text-[#F1F1EC]">
                            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#B3DF5B]" />
                            <span>{skill.name}</span>
                            <span className="font-sans text-[11px] font-normal text-[#84847C]">
                              {skill.category} · {skill.trustLevel}
                              {skill.version ? ` · v${skill.version}` : ''}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#9C9C94]">
                            {skill.description}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSkills((prev) => ({
                              ...prev,
                              [skill.id]: !prev[skill.id],
                            }))
                          }
                          className="rounded-lg border border-[#2F2F2A] bg-[#141413] px-2.5 py-1 text-[11px] font-medium text-[#B8B8AF] hover:border-[#B3DF5B] hover:text-white"
                        >
                          {isExpanded ? 'Collapse' : 'Expand'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleSkill(skill.id)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            skill.enabled
                              ? 'bg-[#B3DF5B] text-[#141413]'
                              : 'border border-[#32322C] text-[#8E8E86]'
                          }`}
                        >
                          {skill.enabled ? 'Active' : 'Off'}
                        </button>
                        {skill.source !== 'chimera-runbook' && (
                          <button
                            type="button"
                            onClick={() => onRemoveSkill(skill.id)}
                            aria-label={`Remove ${skill.name}`}
                            title="Uninstall skill"
                            className="p-1 text-[#6F6F67] hover:text-[#FCA5A5]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-[#252521] bg-[#131311]">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#22221E] px-4 py-2">
                          <span className="truncate font-mono text-[11px] text-[#B3DF5B]">
                            {skill.folder}
                          </span>
                          {skill.repoUrl && (
                            <a
                              href={skill.repoUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-[#9A9A92] hover:text-[#B3DF5B]"
                            >
                              <span>Source</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-[#D8D8CF]">
                          {skill.markdown}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* TAB 2: LIVE HERMES MARKETPLACE SYNC */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#272723] bg-[#171715] p-4">
              <div className="flex flex-1 flex-wrap items-center gap-3 min-w-[240px]">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#75756E]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      const next = e.target.value;
                      setSearchQuery(next);
                      void syncMarketplace(false, next, activeCategory);
                    }}
                    placeholder="Search Hermes Hub skills (e.g. debugging, github, mcp, dogfood, playwright)..."
                    aria-label="Search Hermes Marketplace skills"
                    className="w-full rounded-lg border border-[#2C2C27] bg-[#131312] py-2 pl-8 pr-3 text-xs text-[#F1F1EC] placeholder-[#73736B] focus:border-[#B3DF5B] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {['all', ...categories.slice(0, 6)].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setActiveCategory(cat);
                        void syncMarketplace(false, searchQuery, cat);
                      }}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        activeCategory === cat
                          ? 'bg-[#252D19] text-[#B3DF5B]'
                          : 'text-[#8E8E86] hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right text-[11px] text-[#8E8E86]">
                  <div className="font-mono text-[#D5D5CC]">
                    {syncSource} · {totalIndexed} indexed
                  </div>
                  {syncedAt && <div className="font-mono text-[10px]">Synced {syncedAt}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => void syncMarketplace(true)}
                  disabled={syncLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#B3DF5B] px-3 py-1.5 text-xs font-semibold text-[#141413] hover:bg-[#C3EC73] disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncLoading ? 'animate-spin' : ''}`} />
                  <span>{syncLoading ? 'Syncing...' : 'Sync Hermes Hub'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {marketEntries.map((entry) => {
                const isInstalled = state.skills.some(
                  (s) => s.name.toLowerCase() === entry.name.toLowerCase()
                );
                const busy = installingId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className="flex flex-col justify-between rounded-xl border border-[#272723] bg-[#171715] p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#F1F1EC]">
                          {entry.name}
                        </span>
                        <span className="font-mono text-[10.5px] text-[#B3DF5B]">
                          {entry.trustLevel} · {entry.category}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#9A9A92]">
                        {entry.description}
                      </p>
                      <div className="mt-2 font-mono text-[10.5px] text-[#77776F] truncate">
                        {entry.repo}/{entry.path}
                      </div>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between border-t border-[#242420] pt-3">
                      <span className="truncate font-mono text-[10.5px] text-[#8A8A82]">
                        {entry.tags.slice(0, 3).join(' · ') || entry.source}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleInstallFromEntry(entry)}
                        disabled={busy || isInstalled}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isInstalled
                            ? 'border border-[#344A1E] bg-[#1C2414] text-[#B3DF5B]'
                            : 'bg-[#B3DF5B] text-[#141413] hover:bg-[#C3EC73] disabled:opacity-50'
                        }`}
                      >
                        {isInstalled ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Installed</span>
                          </>
                        ) : (
                          <>
                            <Download className="h-3.5 w-3.5" />
                            <span>{busy ? 'Installing...' : 'Install SKILL.md'}</span>
                          </>
                        )}
                      </button>
                    </div>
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
