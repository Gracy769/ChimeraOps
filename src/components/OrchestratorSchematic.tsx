import {
  ArrowRight,
  CheckCircle2,
  Grid3X3,
  Hand,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  StepForward,
  Terminal,
  Users,
  Zap,
} from 'lucide-react';
import { useRef, useState, type MouseEvent, type ReactNode, type WheelEvent } from 'react';
import {
  BRAIN_JAR_STICKER_IMAGE,
  FRANKENSTEIN_STICKER_IMAGE,
  getKiroweenGhostAvatar,
  INCIDENTS,
  LAB_COIL_STICKER_IMAGE,
  PROVIDER_PROFILES,
  SKULL_PCB_STICKER_IMAGE,
  TESLA_HAND_STICKER_IMAGE,
} from '../warroom/incidents';
import { PERSONA_BY_ID } from '../warroom/personaCatalog';
import { useRuntimeStatus } from '../runtime/runtimeStatus';
import type {
  DepthMode,
  OrchestratorNodeId,
  RealWorkExecution,
  StageStatus,
  SwarmTaskNode,
  WarRoomState,
} from '../warroom/types';

interface OrchestratorSchematicProps {
  state: WarRoomState;
  isAutoPlaying: boolean;
  showIncidentSim: boolean;
  selectedNode: OrchestratorNodeId;
  onSelectNode: (node: OrchestratorNodeId) => void;
  onToggleAutoPlay: () => void;
  onStepNext: () => void;
  onResetOutage: () => void;
  onRunQuickPrompt: (prompt: string, mode?: DepthMode) => void;
  onOpenOutput: () => void;
  onLaunchIncidentDemo: () => void;
  onClearToBlank: () => void;
}

interface WireSpec {
  id: string;
  d: string;
  label: string;
  labelX: number;
  labelY: number;
  color: string;
  active: boolean;
  completed: boolean;
}

function statusBorder(status: StageStatus | 'live' | 'standby' | 'queued' | 'working' | 'done' | 'error', selected: boolean) {
  if (selected) return 'border-[#B3DF5B] shadow-[0_0_0_1px_rgba(179,223,91,0.5)]';
  if (status === 'active' || status === 'working') return 'border-[#B3DF5B] shadow-[0_0_24px_rgba(179,223,91,0.14)]';
  if (status === 'passed' || status === 'live' || status === 'done') return 'border-[#4D7C0F]';
  if (status === 'rejected' || status === 'error') return 'border-[#DC2626]';
  return 'border-[#2E2E2A] hover:border-[#494942]';
}

function statusTag(status: StageStatus | 'live' | 'standby' | 'queued' | 'working' | 'done' | 'error') {
  switch (status) {
    case 'active':
    case 'working':
      return { text: 'WORKING', cls: 'text-[#B3DF5B]' };
    case 'passed':
    case 'done':
      return { text: 'DONE', cls: 'text-[#86EFAC]' };
    case 'rejected':
    case 'error':
      return { text: 'ERROR', cls: 'text-[#FCA5A5]' };
    case 'live':
      return { text: 'ONLINE', cls: 'text-[#7DD3FC]' };
    case 'queued':
      return { text: 'QUEUED', cls: 'text-[#8E8E86]' };
      default:
      return { text: 'READY', cls: 'text-[#7D7D75]' };
  }
}

interface PanZoomViewportProps {
  zoom: number;
  pan: { x: number; y: number };
  onZoomChange: (nextZoom: number) => void;
  onPanChange: (nextPan: { x: number; y: number }) => void;
  canvasWidth: number;
  canvasHeight: number;
  children: ReactNode;
}

function PanZoomViewport({
  zoom,
  pan,
  onZoomChange,
  onPanChange,
  canvasWidth,
  canvasHeight,
  children,
}: PanZoomViewportProps) {
  const { status: runtime } = useRuntimeStatus();
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(
    null
  );

  const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, select, textarea')) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    onPanChange({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const stopDragging = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    const next = Math.min(1.8, Math.max(0.55, Number((zoom + delta).toFixed(2))));
    onZoomChange(next);
  };

  return (
    <div
      data-testid="pan-zoom-viewport"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={stopDragging}
      onMouseLeave={stopDragging}
      onWheel={handleWheel}
      className={`relative flex-1 overflow-hidden select-none p-4 ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-lg border border-[#2B2B26] bg-[#141413]/90 px-2.5 py-1 font-mono text-[10px] text-[#9A9A92] backdrop-blur">
        <Hand className="h-3 w-3 text-[#B3DF5B]" />
        <span>Drag to pan · Scroll to zoom ({Math.round(zoom * 100)}%)</span>
      </div>
      <div className="pointer-events-none absolute bottom-3 right-3 z-20 hidden sm:inline-flex items-center gap-2.5 rounded-lg border border-[#2C371C] bg-[#141811]/95 px-2.5 py-1 font-mono text-[10px] text-[#B3DF5B] backdrop-blur">
        <span className="inline-flex items-center gap-1">
          <Zap className="h-3 w-3" />
          <span>
            {runtime?.gemini.mode === 'recorded_replay'
              ? 'RECORDED REPLAY: no AI API key'
              : `Live: ${runtime?.ai?.provider === 'openrouter' ? 'OpenRouter' : 'Gemini'} · SSE Swarm · Hermes · Optimizers`}
          </span>
        </span>
        <span className="text-[#495338]">|</span>
        <span className="text-[#7DD3FC]">Runtime: KV cache · Neon · E2B</span>
      </div>
      <div
        className="relative mx-auto origin-center transition-transform duration-75"
        style={{
          width: `${canvasWidth}px`,
          height: `${canvasHeight}px`,
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function OrchestratorSchematic({
  state,
  isAutoPlaying,
  showIncidentSim,
  selectedNode,
  onSelectNode,
  onToggleAutoPlay,
  onStepNext,
  onResetOutage,
  onRunQuickPrompt,
  onOpenOutput,
  onLaunchIncidentDemo,
  onClearToBlank,
}: OrchestratorSchematicProps) {
  const { status: runtime } = useRuntimeStatus();
  const serviceTag = (configured: boolean | undefined) =>
    configured === undefined
      ? undefined
      : configured
        ? { text: 'LIVE', cls: 'text-[#B3DF5B]' }
        : { text: 'NOT CONFIGURED', cls: 'text-[#F5D06B]' };
  const [showGrid, setShowGrid] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selectedSwarmNodeId, setSelectedSwarmNodeId] = useState<string | null>(null);

  const activeWork = state.activeWork;

  // ── 1. BLANK INITIAL STATE (when nothing is being run yet) ────────────────
  if (!activeWork && !showIncidentSim) {
    return (
      <div
        data-testid="orchestrator-schematic"
        className={`relative flex h-full w-full flex-col overflow-hidden ${
          showGrid ? 'schematic-grid-bg' : 'bg-[#0E0E0D]'
        }`}
      >
        <div className="z-20 flex items-center justify-between gap-2 border-b border-[#22221E] bg-[#141413]/92 px-3.5 py-2 backdrop-blur">
          <div className="flex items-center gap-2 font-mono text-[11px] text-[#8E8E86]">
            <Users className="h-3.5 w-3.5 text-[#B3DF5B]" />
            <span>Swarm Standby · 14 Persona Bots Ready (@skill_bot + @common_people active)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onLaunchIncidentDemo}
              className="rounded-lg border border-[#2B2B26] bg-[#191917] px-2.5 py-1 text-[11px] font-medium text-[#B8B8AF] transition-colors hover:border-[#B3DF5B] hover:text-[#F1F1EC]"
            >
              3:00 AM Outage Demo
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              aria-label="Toggle schematic grid"
              className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                showGrid
                  ? 'border-[#4D7C0F] bg-[#212A16] text-[#B3DF5B]'
                  : 'border-[#2A2A26] bg-[#1A1A18] text-[#8E8E86]'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="relative flex flex-1 flex-col items-center justify-center p-8 text-center">
          {/* Decorative non-redirecting Kiroween ghost stickers (animated on hover) */}
          <img
            src={LAB_COIL_STICKER_IMAGE}
            alt=""
            aria-hidden="true"
            className="frankenstein-sticker sticker-delay-1 select-none absolute left-8 top-8 hidden h-16 w-16 -rotate-6 rounded-2xl border border-[#2F3329] object-cover opacity-90 lg:block"
          />
          <img
            src={TESLA_HAND_STICKER_IMAGE}
            alt=""
            aria-hidden="true"
            className="frankenstein-sticker sticker-delay-3 select-none absolute right-8 top-8 hidden h-16 w-16 rotate-6 rounded-2xl border border-[#2F3329] object-cover opacity-90 lg:block"
          />
          <img
            src={FRANKENSTEIN_STICKER_IMAGE}
            alt=""
            aria-hidden="true"
            className="frankenstein-sticker sticker-delay-2 select-none absolute bottom-8 right-8 hidden h-16 w-16 rotate-6 rounded-2xl border border-[#2F3329] object-cover opacity-90 lg:block"
          />

          <div className="max-w-lg rounded-2xl border border-[#2C3323] bg-[#141413]/95 p-8 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
            <div className="mx-auto flex items-center justify-center gap-3">
              <img
                src={BRAIN_JAR_STICKER_IMAGE}
                alt=""
                aria-hidden="true"
                className="frankenstein-sticker sticker-delay-1 select-none h-11 w-11 -rotate-6 rounded-xl border border-[#313B22] object-cover"
              />
              <img
                src={FRANKENSTEIN_STICKER_IMAGE}
                alt=""
                aria-hidden="true"
                className="frankenstein-sticker select-none h-14 w-14 rounded-2xl border border-[#B3DF5B]/50 object-cover shadow-[0_0_24px_rgba(179,223,91,0.22)]"
              />
              <img
                src={SKULL_PCB_STICKER_IMAGE}
                alt=""
                aria-hidden="true"
                className="frankenstein-sticker sticker-delay-2 select-none h-11 w-11 rotate-6 rounded-xl border border-[#313B22] object-cover"
              />
            </div>
            <h2 className="mt-4 text-xl font-bold tracking-tight text-[#F5F5F0]">
              Start a job to trigger team
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#95958D]">
              Type any task in the chat bar on the left — the Senior Manager Council breaks your topic into sub-parts, assigns only relevant bots (Frontend, Backend, Senior Dev, Common People Pulse, HR, Security, QA), and <span className="font-mono text-[#B3DF5B]">@skill_bot</span> monitors each bot&apos;s input to supply matching installed Hermes skills.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ── 2. REAL-TIME LIVE TOPIC BREAKDOWN SWARM GRAPH ─────────────────────────
  if (activeWork && !showIncidentSim) {
    return (
      <LiveTopicSwarmCanvas
        work={activeWork}
        showGrid={showGrid}
        zoom={zoom}
        pan={pan}
        selectedNodeId={selectedSwarmNodeId}
        onToggleGrid={() => setShowGrid((g) => !g)}
        onZoomChange={setZoom}
        onPanChange={setPan}
        onSelectNode={setSelectedSwarmNodeId}
        onOpenOutput={onOpenOutput}
        onClearToBlank={onClearToBlank}
      />
    );
  }

  // ── 3. CLASSIC 3:00 AM INCIDENT SIMULATION SCHEMATIC ──────────────────────
  const blueprint = INCIDENTS[state.incidentId];
  const provider =
    PROVIDER_PROFILES.find((p) => p.id === state.providerId) ?? PROVIDER_PROFILES[0];

  const invStatus = state.stageStatuses.investigator;
  const fixStatus = state.stageStatuses.fixer;
  const testStatus = state.stageStatuses.tester;
  const revStatus = state.stageStatuses.reviewer;

  const wires: WireSpec[] = [
    {
      id: 'orch->inv',
      d: 'M 418 242 H 344 V 80 H 264',
      label: 'TRACE',
      labelX: 344,
      labelY: 146,
      color: '#B3DF5B',
      active: state.activeWire === 'orch->inv' || invStatus === 'active',
      completed: invStatus === 'passed',
    },
    {
      id: 'inv->redis',
      d: 'M 264 54 H 322 V 88 H 418',
      label: 'CACHE',
      labelX: 354,
      labelY: 48,
      color: '#38BDF8',
      active: invStatus === 'active' || state.livePatched,
      completed: invStatus === 'passed' || state.livePatched,
    },
    {
      id: 'orch->fix',
      d: 'M 418 278 H 366 V 222 H 264',
      label: 'PATCH',
      labelX: 366,
      labelY: 250,
      color: '#B3DF5B',
      active: state.activeWire === 'orch->fix' || fixStatus === 'active',
      completed: fixStatus === 'passed',
    },
    {
      id: 'fix->redis',
      d: 'M 264 194 H 386 V 124 H 418',
      label: 'MUTEX',
      labelX: 386,
      labelY: 162,
      color: '#F59E0B',
      active: fixStatus === 'active',
      completed: fixStatus === 'passed',
    },
    {
      id: 'orch->test',
      d: 'M 418 320 H 366 V 364 H 264',
      label: 'SANDBOX',
      labelX: 366,
      labelY: 344,
      color: '#B3DF5B',
      active: state.activeWire === 'orch->test' || testStatus === 'active',
      completed: testStatus === 'passed',
    },
    {
      id: 'test->neon',
      d: 'M 264 396 H 344 V 512 H 418',
      label: 'DB_FORK',
      labelX: 344,
      labelY: 454,
      color: '#38BDF8',
      active: testStatus === 'active' || state.currentStage === 'deployed',
      completed: testStatus === 'passed',
    },
    {
      id: 'orch->rev',
      d: 'M 418 360 H 316 V 508 H 264',
      label: 'AUDIT',
      labelX: 316,
      labelY: 432,
      color: '#B3DF5B',
      active:
        state.activeWire === 'orch->rev' ||
        revStatus === 'active' ||
        state.currentStage === 'awaiting-human',
      completed: revStatus === 'passed',
    },
    {
      id: 'orch->neon',
      d: 'M 540 416 V 462',
      label: 'MERGE',
      labelX: 572,
      labelY: 440,
      color: '#38BDF8',
      active: state.currentStage === 'deployed',
      completed: state.livePatched,
    },
  ];

  const activeStageLabel =
    state.currentStage === 'deployed'
      ? 'Deployed live · 0 active alerts'
      : state.currentStage === 'awaiting-human'
        ? 'Verified in sandbox · Awaiting human sign-off'
        : `Distributing work → @${state.currentStage}`;

  return (
    <div
      data-testid="orchestrator-schematic"
      className={`relative flex h-full w-full flex-col overflow-hidden ${
        showGrid ? 'schematic-grid-bg' : 'bg-[#0E0E0D]'
      }`}
    >
      <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-[#22221E] bg-[#141413]/92 px-3.5 py-2 backdrop-blur">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onResetOutage}
            title="Reset outage & replay workflow"
            aria-label="Reset outage and replay workflow"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2A2A26] bg-[#1A1A18] text-[#B8B8AF] transition-colors hover:border-[#42423B] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleAutoPlay}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
              isAutoPlaying
                ? 'bg-[#292924] text-[#F1F1EC] border border-[#44443D]'
                : 'bg-[#B3DF5B] text-[#141413] hover:bg-[#C3EC73]'
            }`}
          >
            {isAutoPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause Flow</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
                  {state.currentStage === 'deployed' ? 'Replay Swarm' : 'Run Live Flow'}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStepNext}
            disabled={
              state.currentStage === 'awaiting-human' || state.currentStage === 'deployed'
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2A2A26] bg-[#1A1A18] px-2.5 text-xs font-medium text-[#D2D2C9] transition-colors hover:border-[#44443C] hover:text-white disabled:opacity-40 whitespace-nowrap"
          >
            <StepForward className="h-3.5 w-3.5" />
            <span>Step</span>
          </button>

          <button
            type="button"
            onClick={onClearToBlank}
            className="rounded-lg border border-[#2A2A26] bg-[#1A1A18] px-2.5 py-1.5 text-xs text-[#9A9A92] hover:text-white"
          >
            Clear Canvas
          </button>
        </div>

        <div className="hidden xl:flex items-center gap-2 font-mono text-[11px] text-[#9E9E95]">
          <Zap className="h-3.5 w-3.5 text-[#B3DF5B]" />
          <span>{activeStageLabel}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            aria-label="Toggle schematic grid"
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
              showGrid
                ? 'border-[#4D7C0F] bg-[#212A16] text-[#B3DF5B]'
                : 'border-[#2A2A26] bg-[#1A1A18] text-[#8E8E86]'
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <PanZoomViewport
        zoom={zoom}
        pan={pan}
        onZoomChange={setZoom}
        onPanChange={setPan}
        canvasWidth={680}
        canvasHeight={590}
      >
          <svg
            viewBox="0 0 680 590"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {wires.map((wire) => (
              <g key={wire.id}>
                <path
                  d={wire.d}
                  fill="none"
                  stroke={
                    wire.active
                      ? wire.color
                      : wire.completed
                        ? `${wire.color}99`
                        : '#2E2E29'
                  }
                  strokeWidth={wire.active ? 2.2 : 1.5}
                  strokeLinejoin="round"
                />
                {wire.active && (
                  <>
                    <path
                      d={wire.d}
                      fill="none"
                      stroke="#F7FEE7"
                      strokeWidth="2"
                      strokeLinecap="round"
                      className="wire-flow-active"
                    />
                    <circle r="4.5" fill={wire.color}>
                      <animateMotion dur="1.35s" repeatCount="indefinite" path={wire.d} />
                    </circle>
                  </>
                )}
                <rect
                  x={wire.labelX - 24}
                  y={wire.labelY - 8}
                  width="48"
                  height="15"
                  rx="3"
                  fill="#121210"
                  stroke={wire.active ? wire.color : '#2B2B26'}
                  strokeWidth="1"
                />
                <text
                  x={wire.labelX}
                  y={wire.labelY + 3}
                  textAnchor="middle"
                  fill={wire.active || wire.completed ? wire.color : '#7A7A72'}
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  {wire.label}
                </text>
              </g>
            ))}
          </svg>

          <SchematicNodeCard
            id="investigator"
            code="A1"
            title="@investigator"
            subtitle="OpenDots Watchdog · Hermes Skill"
            x={16}
            y={22}
            w={248}
            h={112}
            status={invStatus}
            selected={selectedNode === 'investigator'}
            onSelect={onSelectNode}
            leftPins={[
              { pin: 'ERR_500', net: 'ALERT', tone: 'amber' },
              { pin: 'SKILL_MD', net: 'LAZY', tone: 'lime' },
            ]}
            rightPins={[
              { pin: 'CACHE_Q', net: 'MEM_Q', tone: 'cyan' },
              { pin: 'ROOT_OUT', net: 'TRACE', tone: 'lime' },
            ]}
            footerLeft={blueprint.affectedFile.split('/').pop() ?? 'checkoutService.ts'}
            footerRight={`Line ${blueprint.affectedLine}`}
          />

          <SchematicNodeCard
            id="fixer"
            code="A2"
            title="@fixer"
            subtitle={`Rakazo BYOM · ${provider.name}`}
            x={16}
            y={164}
            w={248}
            h={112}
            status={fixStatus}
            selected={selectedNode === 'fixer'}
            onSelect={onSelectNode}
            leftPins={[
              { pin: 'ROOT_IN', net: 'AST', tone: 'lime' },
              { pin: 'BYOM_RT', net: 'PROXY', tone: 'cyan' },
            ]}
            rightPins={[
              { pin: 'FILE_LK', net: 'MUTEX', tone: 'amber' },
              { pin: 'DIFF_OUT', net: 'PATCH', tone: 'lime' },
            ]}
            footerLeft={`Attempt #${state.attemptNumber}`}
            footerRight="Scoped diff"
          />

          <SchematicNodeCard
            id="tester"
            code="A3"
            title="@tester"
            subtitle="E2B Container · Isolated Probes"
            x={16}
            y={306}
            w={248}
            h={112}
            status={testStatus}
            selected={selectedNode === 'tester'}
            onSelect={onSelectNode}
            leftPins={[
              { pin: 'DIFF_IN', net: 'SANDBOX', tone: 'lime' },
              { pin: 'AUTH_CHK', net: 'LOGIN', tone: 'cyan' },
            ]}
            rightPins={[
              { pin: 'SUITE_4', net: 'VERIFY', tone: 'lime' },
              { pin: 'COW_DB', net: 'DB_FORK', tone: 'cyan' },
            ]}
            footerLeft={
              state.sandboxTests.length > 0
                ? `${state.sandboxTests.filter((t) => t.passed).length}/${state.sandboxTests.length} tests green`
                : '0/4 pending'
            }
            footerRight="E2B VM"
            modeTag={serviceTag(runtime?.e2b.configured)}
          />

          <SchematicNodeCard
            id="reviewer"
            code="A4"
            title="@reviewer"
            subtitle="Peer Audit · OpenDots Human Gate"
            x={16}
            y={448}
            w={248}
            h={112}
            status={revStatus}
            selected={selectedNode === 'reviewer'}
            onSelect={onSelectNode}
            leftPins={[
              { pin: 'PROOF_IN', net: 'AUDIT', tone: 'lime' },
              { pin: 'GEMINI_4', net: 'LLM', tone: 'cyan' },
            ]}
            rightPins={[
              { pin: 'REPORT', net: 'PLAIN', tone: 'lime' },
              { pin: 'SIGN_OFF', net: 'GATE', tone: 'amber' },
            ]}
            footerLeft={state.livePatched ? 'Human approved' : 'Gate armed'}
            footerRight="OpenDots"
          />

          <SchematicNodeCard
            id="redis"
            code="M1"
            title="Prompt Cache"
            subtitle="Normalized-prompt exact match · KV"
            x={418}
            y={42}
            w={246}
            h={112}
            status={state.livePatched || invStatus === 'passed' ? 'live' : 'standby'}
            selected={selectedNode === 'redis'}
            onSelect={onSelectNode}
            leftPins={[
              { pin: 'LOOKUP', net: 'CACHE', tone: 'cyan' },
              { pin: 'LOCK_60', net: 'MUTEX', tone: 'amber' },
            ]}
            rightPins={[
              { pin: 'FINGERP', net: `${state.redisCache.length} KEYS`, tone: 'cyan' },
              { pin: 'TTL', net: '7D', tone: 'lime' },
            ]}
            footerLeft={`${state.redisCache.length} fingerprints`}
            footerRight={runtime?.cache.persistent ? 'Cloudflare KV' : 'Isolate memory'}
            modeTag={
              runtime
                ? { text: runtime.cache.persistent ? 'LIVE · KV' : 'LIVE · MEMORY', cls: 'text-[#B3DF5B]' }
                : undefined
            }
          />

          <button
            type="button"
            onClick={() => onSelectNode('orchestrator')}
            style={{ left: 418, top: 204, width: 246, height: 212 }}
            className={`absolute flex flex-col justify-between rounded-xl border bg-[#161614] p-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-[#B3DF5B] ${statusBorder(
              state.currentStage === 'deployed' ? 'passed' : 'active',
              selectedNode === 'orchestrator'
            )}`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[11px] font-semibold text-[#B3DF5B]">
                  O1 · Chimera Core
                </span>
                <span className="shrink-0 font-mono text-[10px] text-[#86EFAC]">
                  {state.currentStage === 'deployed' ? 'HEALED' : 'DISPATCH'}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[10.5px] text-[#8E8E86]">
                LangGraph · OpenDots · OpenMausBot
              </p>
            </div>
            <div className="my-1.5 grid grid-cols-2 gap-x-2 gap-y-1.5 border-y border-[#242420] py-2 font-mono text-[9.5px]">
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#B3DF5B]" />
                <span className="text-[#C8C8BF]">INV_OUT</span>
                <span className="rounded bg-[#222B17] px-1 text-[#B3DF5B]">A1</span>
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <span className="rounded bg-[#18262E] px-1 text-[#7DD3FC]">
                  {state.skills.filter((s) => s.enabled).length} SKL
                </span>
                <span className="text-[#C8C8BF]">HERMES</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#B3DF5B]" />
                <span className="text-[#C8C8BF]">FIX_OUT</span>
                <span className="rounded bg-[#222B17] px-1 text-[#B3DF5B]">A2</span>
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <span className="rounded bg-[#2B2415] px-1 text-[#FCD34D]">
                  {state.plugins.filter((p) => p.enabled).length} HKS
                </span>
                <span className="text-[#C8C8BF]">HOOKS</span>
              </div>
            </div>
            <div className="flex items-center justify-between font-mono text-[10px] text-[#8E8E86] tabular-nums">
              <span>{blueprint.code} · {blueprint.severity}</span>
              <span>${blueprint.revenueAtRiskPerMin}/min risk</span>
            </div>
          </button>

          <SchematicNodeCard
            id="neon"
            code="D1"
            title="Neon Postgres Branch"
            subtitle="Copy-on-Write Sandbox Database"
            x={418}
            y={462}
            w={246}
            h={102}
            status={state.neonBranches.length > 1 ? 'live' : 'standby'}
            selected={selectedNode === 'neon'}
            onSelect={onSelectNode}
            leftPins={[
              { pin: 'COW_FORK', net: 'DB_FORK', tone: 'cyan' },
              { pin: 'SQL_CHK', net: 'POOL', tone: 'lime' },
            ]}
            rightPins={[
              { pin: 'BRANCH', net: `${state.neonBranches.length} ACT`, tone: 'cyan' },
              { pin: 'PROMOTE', net: state.livePatched ? 'MERGED' : 'SAFE', tone: 'lime' },
            ]}
            footerLeft={state.neonBranches[0]?.branchName ?? 'main'}
            footerRight="Copy-on-write"
            modeTag={serviceTag(runtime?.neon.configured)}
          />
      </PanZoomViewport>
    </div>
  );
}

// ── LIVE REAL-TIME TOPIC BREAKDOWN SWARM GRAPH ──────────────────────────────
interface LiveTopicSwarmCanvasProps {
  work: RealWorkExecution;
  showGrid: boolean;
  zoom: number;
  pan: { x: number; y: number };
  selectedNodeId: string | null;
  onToggleGrid: () => void;
  onZoomChange: (nextZoom: number) => void;
  onPanChange: (nextPan: { x: number; y: number }) => void;
  onSelectNode: (id: string | null) => void;
  onOpenOutput: () => void;
  onClearToBlank: () => void;
}

function LiveTopicSwarmCanvas({
  work,
  showGrid,
  zoom,
  pan,
  selectedNodeId,
  onToggleGrid,
  onZoomChange,
  onPanChange,
  onSelectNode,
  onOpenOutput,
  onClearToBlank,
}: LiveTopicSwarmCanvasProps) {
  const plan = work.swarmPlan;
  const assignments: SwarmTaskNode[] = plan?.assignments ?? [];
  const managers = plan?.managers ?? ['senior_manager'];
  const rootTopic = plan?.rootTopic ?? 'ANALYZING';

  const isFastLane = work.route?.workflow === 'trivial' || assignments.length <= 1;

  // Dynamic vertical layout for 1-4 assigned specialist bots
  const canvasW = 860;
  const botH = 104;
  const botGap = 20;
  const totalBotsHeight =
    assignments.length > 0
      ? assignments.length * botH + (assignments.length - 1) * botGap
      : 140;
  const canvasH = Math.max(460, totalBotsHeight + 110);
  const centerY = Math.round(canvasH / 2);

  // Column coordinates
  const userBox = { x: 16, y: centerY - 64, w: 178, h: 128 };
  const mgrBox = { x: 256, y: centerY - 76, w: 190, h: 152 };
  const botX = 528;
  const botW = 200;
  const botStartY = Math.round((canvasH - totalBotsHeight) / 2);

  // Synthesis box sits below/right or right column
  // Keep 3-column + Synthesis bottom-right or clean 4-column fit inside 920px
  const synthW = 178;
  const synthH = 128;
  const fullCanvasW = isFastLane ? 760 : 968;
  const synthBox = {
    x: isFastLane ? 548 : 776,
    y: centerY - 64,
    w: synthW,
    h: synthH,
  };

  const selectedWorker = assignments.find((a) => a.id === selectedNodeId) ?? null;

  const anyWorking = assignments.some((a) => a.status === 'working');
  const allDone =
    assignments.length > 0 && assignments.every((a) => a.status === 'done');
  const managerStatus: 'working' | 'done' | 'queued' =
    !plan
      ? 'working'
      : work.status === 'completed'
        ? 'done'
        : anyWorking || work.synthesisStatus === 'working'
          ? 'working'
          : 'done';

  const synthState: 'queued' | 'working' | 'done' =
    work.status === 'completed'
      ? 'done'
      : work.synthesisStatus === 'working'
        ? 'working'
        : 'queued';

  const managerLabels = managers
    .map((m) => PERSONA_BY_ID[m]?.handle ?? `@${m}`)
    .join(' + ');

  return (
    <div
      data-testid="orchestrator-schematic"
      className={`relative flex h-full w-full flex-col overflow-hidden ${
        showGrid ? 'schematic-grid-bg' : 'bg-[#0E0E0D]'
      }`}
    >
      {/* Top Toolbar */}
      <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-[#22221E] bg-[#141413]/92 px-3.5 py-2 backdrop-blur">
        <div className="flex items-center gap-2 min-w-0">
          <Zap className="h-3.5 w-3.5 shrink-0 text-[#B3DF5B]" />
          <span className="truncate font-mono text-[11px] text-[#E8E8E0]">
            {work.status === 'running'
              ? plan
                ? `${managerLabels} distributing ${rootTopic} across ${assignments.length} bot${assignments.length === 1 ? '' : 's'}`
                : 'Manager Council decomposing topic & picking relevant bots...'
              : work.status === 'completed'
                ? `${rootTopic} completed by ${assignments.length} specialist${assignments.length === 1 ? '' : 's'} · ${((work.totalDurationMs ?? 0) / 1000).toFixed(1)}s`
                : `Job ${work.status}`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {work.status === 'completed' && (
            <button
              type="button"
              onClick={onOpenOutput}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#B3DF5B] px-3 text-xs font-semibold text-[#141413] hover:bg-[#C3EC73]"
            >
              <span>View Full Solution</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClearToBlank}
            className="rounded-lg border border-[#2A2A26] bg-[#1A1A18] px-2.5 py-1.5 text-xs text-[#9A9A92] hover:text-white"
          >
            New Blank Canvas
          </button>
          <button
            type="button"
            onClick={onToggleGrid}
            aria-label="Toggle schematic grid"
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
              showGrid
                ? 'border-[#4D7C0F] bg-[#212A16] text-[#B3DF5B]'
                : 'border-[#2A2A26] bg-[#1A1A18] text-[#8E8E86]'
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Orthogonal Graph Canvas (Draggable with Hand Cursor & Wheel Zoom) */}
      <PanZoomViewport
        zoom={zoom}
        pan={pan}
        onZoomChange={onZoomChange}
        onPanChange={onPanChange}
        canvasWidth={fullCanvasW}
        canvasHeight={canvasH}
      >
          {/* SVG Orthogonal Arrows with Crisp 1-Word Topic Badges */}
          <svg
            viewBox={`0 0 ${fullCanvasW} ${canvasH}`}
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <marker
                id="arrow-lime"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#B3DF5B" />
              </marker>
              <marker
                id="arrow-cyan"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#38BDF8" />
              </marker>
              <marker
                id="arrow-dim"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#44443E" />
              </marker>
            </defs>

            {/* Arrow 1: User Input -> Manager Council */}
            {(() => {
              const x1 = userBox.x + userBox.w;
              const y1 = centerY;
              const x2 = mgrBox.x - 4;
              const d = `M ${x1} ${y1} H ${x2}`;
              const active = !plan || work.status === 'running';
              const midX = Math.round((x1 + x2) / 2);
              return (
                <g>
                  <path
                    d={d}
                    fill="none"
                    stroke="#B3DF5B"
                    strokeWidth={active ? 2.2 : 1.7}
                    markerEnd="url(#arrow-lime)"
                  />
                  {active && (
                    <circle r="4" fill="#B3DF5B">
                      <animateMotion dur="1.1s" repeatCount="indefinite" path={d} />
                    </circle>
                  )}
                  <rect
                    x={midX - 30}
                    y={y1 - 21}
                    width="60"
                    height="15"
                    rx="3"
                    fill="#121210"
                    stroke="#B3DF5B"
                    strokeWidth="1"
                  />
                  <text
                    x={midX}
                    y={y1 - 11}
                    textAnchor="middle"
                    fill="#B3DF5B"
                    fontSize="8"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    {rootTopic.slice(0, 10)}
                  </text>
                </g>
              );
            })()}

            {/* Fan-Out Arrows: Manager Council -> ONLY Assigned Specialist Bots (with 1-word topic tag!) */}
            {assignments.map((node, idx) => {
              const targetY = botStartY + idx * (botH + botGap) + Math.round(botH / 2);
              const startX = mgrBox.x + mgrBox.w;
              const startY = centerY + (idx - (assignments.length - 1) / 2) * 22;
              const elbowX = startX + 32;
              const endX = (isFastLane ? synthBox.x : botX) - 4;
              const d = `M ${startX} ${startY} H ${elbowX} V ${targetY} H ${endX}`;
              const isActive = node.status === 'working';
              const isDone = node.status === 'done';
              const stroke = isActive
                ? '#B3DF5B'
                : isDone
                  ? '#84CC16'
                  : '#3B3B35';
              const labelX = Math.round((elbowX + endX) / 2);
              const labelY = targetY - 12;

              return (
                <g key={`fan-${node.id}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isActive ? 2.2 : 1.6}
                    strokeLinejoin="round"
                    markerEnd={isActive || isDone ? 'url(#arrow-lime)' : 'url(#arrow-dim)'}
                  />
                  {isActive && (
                    <>
                      <path
                        d={d}
                        fill="none"
                        stroke="#F7FEE7"
                        strokeWidth="1.8"
                        className="wire-flow-active"
                      />
                      <circle r="4" fill="#B3DF5B">
                        <animateMotion dur="1.25s" repeatCount="indefinite" path={d} />
                      </circle>
                    </>
                  )}
                  <rect
                    x={labelX - 31}
                    y={labelY - 8}
                    width="62"
                    height="15"
                    rx="3"
                    fill="#121210"
                    stroke={isActive || isDone ? '#B3DF5B' : '#2F2F2A'}
                    strokeWidth="1"
                  />
                  <text
                    x={labelX}
                    y={labelY + 2.5}
                    textAnchor="middle"
                    fill={isActive || isDone ? '#B3DF5B' : '#8A8A82'}
                    fontSize="8.5"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    {node.topicWord.slice(0, 10)}
                  </text>
                </g>
              );
            })}

            {/* Merge Arrows: Specialist Bots -> Final Council Synthesis */}
            {!isFastLane &&
              assignments.map((node, idx) => {
                const startX = botX + botW;
                const startY = botStartY + idx * (botH + botGap) + Math.round(botH / 2);
                const endX = synthBox.x - 4;
                const endY = centerY + (idx - (assignments.length - 1) / 2) * 18;
                const elbowX = startX + 24;
                const d = `M ${startX} ${startY} H ${elbowX} V ${endY} H ${endX}`;
                const active = work.synthesisStatus === 'working' && node.status === 'done';
                const done = work.status === 'completed';

                return (
                  <g key={`merge-${node.id}`}>
                    <path
                      d={d}
                      fill="none"
                      stroke={active ? '#38BDF8' : done ? '#38BDF8AA' : '#2E2E29'}
                      strokeWidth={active ? 2 : 1.4}
                      strokeLinejoin="round"
                      markerEnd={active || done ? 'url(#arrow-cyan)' : 'url(#arrow-dim)'}
                    />
                    {active && (
                      <circle r="3.5" fill="#38BDF8">
                        <animateMotion dur="1.15s" repeatCount="indefinite" path={d} />
                      </circle>
                    )}
                  </g>
                );
              })}
          </svg>

          {/* U0 · USER INPUT NODE BOX */}
          <div
            style={{
              left: userBox.x,
              top: userBox.y,
              width: userBox.w,
              height: userBox.h,
            }}
            className="absolute flex flex-col justify-between rounded-xl border border-[#B3DF5B]/80 bg-[#161813] p-3 text-left shadow-[0_0_24px_rgba(179,223,91,0.08)]"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[10.5px] font-semibold text-[#B3DF5B]">
                U0 · User Input
              </span>
              <span className="rounded bg-[#222B17] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#B3DF5B]">
                {rootTopic}
              </span>
            </div>
            <p className="line-clamp-3 text-[11px] leading-snug text-[#E8E8E0]">
              {work.prompt}
            </p>
            <div className="flex items-center justify-between border-t border-[#252A1D] pt-1.5 font-mono text-[9.5px] text-[#8E8E86]">
              <span>{work.route?.workflow ?? 'routing'}</span>
              <span>{work.route?.mode ?? 'balanced'}</span>
            </div>
          </div>

          {/* M1 · MANAGER COUNCIL BOX */}
          <div
            style={{
              left: mgrBox.x,
              top: mgrBox.y,
              width: mgrBox.w,
              height: mgrBox.h,
            }}
            className={`absolute flex flex-col justify-between rounded-xl border bg-[#161614] p-3 text-left transition-all ${statusBorder(
              managerStatus,
              false
            )}`}
          >
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold text-[#F5F5F0]">
                  <img
                    src={getKiroweenGhostAvatar(managers[0] ?? 'senior_manager')}
                    alt=""
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 rounded object-cover ${
                      managerStatus === 'working' ? 'kiroween-ghost-working' : ''
                    }`}
                  />
                  <span>M1 · Manager{managers.length > 1 ? ` Council (${managers.length})` : ''}</span>
                </span>
                <span className={`font-mono text-[9.5px] font-semibold ${statusTag(managerStatus).cls}`}>
                  {!plan ? 'SPLITTING' : statusTag(managerStatus).text}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {managers.map((mId) => (
                  <span
                    key={mId}
                    className="rounded bg-[#222B17] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#B3DF5B]"
                  >
                    {PERSONA_BY_ID[mId]?.handle ?? `@${mId}`}
                  </span>
                ))}
              </div>
            </div>

            <p className="line-clamp-3 text-[10.5px] leading-snug text-[#9C9C94]">
              {plan?.coordinationNote ??
                'Breaking topic into sub-parts and selecting only relevant specialist bots...'}
            </p>

            <div className="flex items-center justify-between border-t border-[#242420] pt-1.5 font-mono text-[9.5px] text-[#7F7F77]">
              <span>{assignments.length} assigned</span>
              <span className="text-[#B3DF5B]">@skill_bot active</span>
            </div>
          </div>

          {/* B1 · @SKILL_BOT DYNAMIC SKILL BROKER MONITOR BOX */}
          {!isFastLane && (plan?.skillSupplies?.length ?? 0) > 0 && (
            <div
              data-testid="skill-broker-schematic-node"
              style={{
                left: mgrBox.x,
                top: mgrBox.y + mgrBox.h + 14,
                width: mgrBox.w,
              }}
              className="absolute rounded-xl border border-[#324820] bg-[#141911]/95 p-2.5 text-left shadow-[0_0_20px_rgba(179,223,91,0.08)]"
            >
              <div className="flex items-center justify-between gap-1 font-mono text-[9.5px]">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#B3DF5B]">
                  <img
                    src={TESLA_HAND_STICKER_IMAGE}
                    alt=""
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 rounded object-cover"
                  />
                  <span>B1 · @skill_bot</span>
                </span>
                <span className="rounded bg-[#1F2B13] px-1.5 py-0.5 text-[8.5px] font-semibold text-[#86EFAC]">
                  SUPPLYING
                </span>
              </div>
              <p className="mt-1 text-[9.5px] leading-snug text-[#C8D6B0]">
                Monitored {plan?.skillSupplies?.length} bot inputs &amp; supplied installed skills:
              </p>
              <div className="mt-1 space-y-0.5 font-mono text-[8.5px] text-[#7DD3FC]">
                {(plan?.skillSupplies ?? []).slice(0, 3).map((s) => (
                  <div key={s.nodeId} className="truncate">
                    {s.targetHandle} ← {s.suppliedSkillName}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* S1..S4 · ONLY RELEVANT ASSIGNED SPECIALIST BOTS */}
          {!isFastLane &&
            assignments.map((node, idx) => {
              const top = botStartY + idx * (botH + botGap);
              const tag = statusTag(node.status);
              const selected = selectedNodeId === node.id;
              const suppliedSkill =
                node.skillApplied ??
                plan?.skillSupplies?.find((s) => s.nodeId === node.id)?.suppliedSkillName;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onSelectNode(selected ? null : node.id)}
                  style={{ left: botX, top, width: botW, height: botH }}
                  className={`absolute flex flex-col justify-between rounded-xl border bg-[#151513] px-3 py-2 text-left transition-all focus-visible:outline-2 focus-visible:outline-[#B3DF5B] ${statusBorder(
                    node.status,
                    selected
                  )}`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-mono text-[10.5px] font-semibold text-[#F5F5F0]">
                      <img
                        src={getKiroweenGhostAvatar(node.personaId)}
                        alt=""
                        aria-hidden="true"
                        className={`h-4 w-4 shrink-0 rounded object-cover ${
                          node.status === 'working' ? 'kiroween-ghost-working' : ''
                        }`}
                      />
                      <span className="truncate">
                        S{idx + 1} · {node.handle}
                      </span>
                    </span>
                    <span className={`shrink-0 font-mono text-[9.5px] font-semibold ${tag.cls}`}>
                      {tag.text}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[10px] text-[#8E8E86]">{node.name}</span>
                    <span className="shrink-0 rounded bg-[#1F2914] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#B3DF5B]">
                      {node.topicWord}
                    </span>
                  </div>

                  <p className="line-clamp-1 text-[10px] leading-snug text-[#A8A8A0]">
                    {node.subtask}
                  </p>

                  <div className="flex items-center justify-between border-t border-[#23231F] pt-1 font-mono text-[8.5px] text-[#7D7D75] tabular-nums">
                    <span className="truncate max-w-[135px] text-[#7DD3FC]">
                      {suppliedSkill
                        ? `⚡ @skill_bot: ${suppliedSkill}`
                        : node.managerId
                          ? `via @${node.managerId}`
                          : 'direct'}
                    </span>
                    <span>{node.durationMs ? `${node.durationMs}ms` : node.status}</span>
                  </div>
                </button>
              );
            })}

          {/* R1 · FINAL COUNCIL SYNTHESIS / DELIVERABLE BOX */}
          <button
            type="button"
            onClick={onOpenOutput}
            style={{
              left: synthBox.x,
              top: synthBox.y,
              width: synthBox.w,
              height: synthBox.h,
            }}
            className={`absolute flex flex-col justify-between rounded-xl border bg-[#161714] p-3 text-left transition-all ${statusBorder(
              synthState,
              false
            )}`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[10.5px] font-semibold text-[#7DD3FC]">
                R1 · {isFastLane ? 'Fast Output' : 'Full Solution'}
              </span>
              <span className={`font-mono text-[9.5px] font-semibold ${statusTag(synthState).cls}`}>
                {synthState === 'done'
                  ? 'VERIFIED'
                  : synthState === 'working'
                    ? 'MERGING'
                    : 'WAIT'}
              </span>
            </div>

            <div className="text-[11px] leading-snug text-[#D8D8CF]">
              {work.status === 'completed' ? (
                <span className="flex items-center gap-1.5 text-[#B3DF5B] font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Ready — Click to open deliverable</span>
                </span>
              ) : work.synthesisStatus === 'working' ? (
                'Manager Council merging & verifying all specialist slices...'
              ) : allDone ? (
                'Starting synthesis...'
              ) : (
                'Awaiting specialist deliverables...'
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#242420] pt-1.5 font-mono text-[9.5px] text-[#8E8E86]">
              <span>
                {work.verificationChecks.length > 0
                  ? `${work.verificationChecks.filter((c) => c.status === 'pass').length}/${work.verificationChecks.length} checks`
                  : 'Council Gate'}
              </span>
              <Sparkles className="h-3 w-3 text-[#B3DF5B]" />
            </div>
          </button>
      </PanZoomViewport>

      {/* Optional Selected Specialist Output Preview Bar */}
      {selectedWorker && (
        <div className="z-20 border-t border-[#282824] bg-[#151513] px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <Terminal className="h-3.5 w-3.5 text-[#B3DF5B]" />
              <span className="font-mono font-semibold text-[#F5F5F0]">
                {selectedWorker.handle}
              </span>
              <span className="rounded bg-[#1F2914] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#B3DF5B]">
                {selectedWorker.topicWord}
              </span>
              <span className="text-[#9A9A92]">{selectedWorker.subtask}</span>
            </div>
            <button
              type="button"
              onClick={() => onSelectNode(null)}
              className="text-xs text-[#8E8E86] hover:text-white"
            >
              Close
            </button>
          </div>
          {selectedWorker.output && (
            <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap rounded-lg border border-[#242420] bg-[#0F0F0E] p-2.5 font-mono text-[11px] leading-relaxed text-[#D8D8CF]">
              {selectedWorker.output}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

interface PinItem {
  pin: string;
  net: string;
  tone: 'lime' | 'cyan' | 'amber';
}

function pinBadgeClass(tone: PinItem['tone']) {
  if (tone === 'cyan') return 'bg-[#15252E] text-[#7DD3FC]';
  if (tone === 'amber') return 'bg-[#2B2314] text-[#FCD34D]';
  return 'bg-[#1F2914] text-[#B3DF5B]';
}

interface SchematicNodeCardProps {
  id: OrchestratorNodeId;
  code: string;
  title: string;
  subtitle: string;
  x: number;
  y: number;
  w: number;
  h: number;
  status: StageStatus | 'live' | 'standby';
  selected: boolean;
  onSelect: (id: OrchestratorNodeId) => void;
  leftPins: PinItem[];
  rightPins: PinItem[];
  footerLeft: string;
  footerRight: string;
  /** Overrides the status tag with an honest service mode (LIVE / NOT CONFIGURED). */
  modeTag?: { text: string; cls: string };
}

function SchematicNodeCard({
  id,
  code,
  title,
  subtitle,
  x,
  y,
  w,
  h,
  status,
  selected,
  onSelect,
  leftPins,
  rightPins,
  footerLeft,
  footerRight,
  modeTag,
}: SchematicNodeCardProps) {
  const tag = modeTag ?? statusTag(status);

  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      style={{ left: x, top: y, width: w, height: h }}
      className={`absolute flex flex-col justify-between rounded-xl border bg-[#151513] px-3 py-2 text-left transition-all focus-visible:outline-2 focus-visible:outline-[#B3DF5B] ${statusBorder(
        status,
        selected
      )}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 truncate">
          <img
            src={getKiroweenGhostAvatar(id)}
            alt=""
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 rounded object-cover ${
              status === 'active' ? 'kiroween-ghost-working' : ''
            }`}
          />
          <span className="truncate font-mono text-[11px] font-semibold text-[#F1F1EC]">
            {code} · {title}
          </span>
        </div>
        <span className={`font-mono text-[10px] font-semibold shrink-0 ${tag.cls}`}>
          {tag.text}
        </span>
      </div>

      <p className="truncate text-[10.5px] text-[#84847C]">{subtitle}</p>

      <div className="my-1 grid grid-cols-2 gap-x-2 gap-y-1 border-y border-[#23231F] py-1.5 font-mono text-[9.5px]">
        <div className="space-y-1">
          {leftPins.map((p) => (
            <div key={p.pin} className="flex items-center gap-1">
              <span className="text-[#9E9E96]">{p.pin}</span>
              <span className={`rounded px-1 ${pinBadgeClass(p.tone)}`}>{p.net}</span>
            </div>
          ))}
        </div>
        <div className="space-y-1">
          {rightPins.map((p) => (
            <div key={p.pin} className="flex items-center justify-end gap-1">
              <span className={`rounded px-1 ${pinBadgeClass(p.tone)}`}>{p.net}</span>
              <span className="text-[#9E9E96]">{p.pin}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between font-mono text-[10px] text-[#7E7E76] tabular-nums">
        <span className="truncate max-w-[165px]">{footerLeft}</span>
        <span className="shrink-0">{footerRight}</span>
      </div>
    </button>
  );
}
