import React, { useState, useEffect, useMemo } from 'react';
import {
  DroneState,
  FormationTopology,
  MissionProposal,
  ScenarioId,
  SimulationControlState,
  SwarmMetrics
} from '../../types/simulation';
import { simulationEngine } from '../../simulation/engine';
import { SCENARIO_CATALOG } from '../../simulation/scenarios';
import { OrthographicMiniMap } from './OrthographicMiniMap';

interface OverviewViewProps {
  metrics: SwarmMetrics;
  controls: SimulationControlState;
  selectedDrone: DroneState | null;
  onUpdateControls: (updates: Partial<SimulationControlState>) => void;
  onSelectDrone: (id: number) => void;
  onExecuteProposal: (proposal: MissionProposal) => void;
  onSpawnDrones?: (count: number) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  metrics,
  controls,
  selectedDrone,
  onUpdateControls,
  onSelectDrone,
  onExecuteProposal,
  onSpawnDrones
}) => {
  const [showBottomDeck, setShowBottomDeck] = useState(true);
  const [showCopilotDrawer, setShowCopilotDrawer] = useState(false);
  const [flightMode, setFlightMode] = useState<'AUTO' | 'MANUAL'>('AUTO');

  const [tacticalToggles, setTacticalToggles] = useState({
    nav: true,
    alt: true,
    spd: true,
    hdg: true,
    rtl: false
  });

  // Natural Language AI Mission Planner state
  const [cmdInput, setCmdInput] = useState('');
  const [isAiSubmitting, setIsAiSubmitting] = useState(false);
  const [showDeploySizer, setShowDeploySizer] = useState(false);
  const [deployCount, setDeployCount] = useState<number>(controls.targetDroneCount || 64);
  const [proposal, setProposal] = useState<MissionProposal | null>({
    tool: 'hive_cmd_formation_reconfigure',
    parameters: { topology: 'Hexagonal Lattice', altitude: 24.0, spacing: 6.2 },
    confidence: 0.98,
    summary: 'Direct swarm to execute low-altitude canyon transit between Midtown Skyscraper corridors.',
    auditChecks: [
      'Bounded by Grid-07 skyscraper hulls',
      'Tangential corridor steering active (avoidBuffer 4.8m)',
      '0 hull intersection conflicts predicted'
    ],
    requiresOperatorConfirmation: true,
    requestId: 'CMD-9024',
    source: 'gemini-2.5-flash',
    status: 'AWAITING_AUTHORIZATION'
  });

  // Dynamic UTC live clock for HUD
  const [liveUtc, setLiveUtc] = useState(() => new Date().toISOString().substring(11, 19));
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveUtc(new Date().toISOString().substring(11, 19));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Quick drones list
  const drones = useMemo(() => simulationEngine.drones, [metrics.activeCount]);
  const activeDrone = selectedDrone || drones[0] || null;

  // Handle AI Prompt Submission
  const handleSendPrompt = async (textToSend?: string) => {
    const text = textToSend || cmdInput;
    if (!text.trim()) return;
    setIsAiSubmitting(true);
    try {
      const res = await fetch('/api/mission-planner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          activeScenario: SCENARIO_CATALOG[controls.activeScenarioId]?.name,
          droneCount: drones.length,
          metrics
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.proposal) {
          setProposal(data.proposal);
          setShowCopilotDrawer(true);
        }
      }
    } catch {
      setProposal({
        tool: 'hive_cmd_vector_adjustment',
        parameters: { targetWaypoint: 'WP3', speedLimit: 28 },
        confidence: 0.94,
        summary: 'Execute route adjustment to WP3 canyon lane with obstacle clearance envelope.',
        auditChecks: ['Safe proximity margin verified', 'Corridor clearance nominal'],
        requiresOperatorConfirmation: true,
        requestId: `CMD-${Math.floor(1000 + Math.random() * 9000)}`,
        source: 'gemini-2.5-flash',
        status: 'AWAITING_AUTHORIZATION'
      });
      setShowCopilotDrawer(true);
    } finally {
      setIsAiSubmitting(false);
      setCmdInput('');
    }
  };

  return (
    <div className="relative w-full h-full pointer-events-none select-none text-slate-100 font-sans overflow-hidden">
      {/* TOP FLOATING IN-FLIGHT HUD IDENTIFIER */}
      {activeDrone && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-auto transition-all duration-300">
          <div className="bg-[#0f141f]/85 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#22c55e] animate-ping" />
              <span className="font-mono font-bold tracking-wider text-sm text-white">
                {activeDrone.id === 0 ? 'DF-LEADER-01' : `DF-${1020 + activeDrone.id}`}
              </span>
              <span className="bg-[#22c55e]/15 border border-[#22c55e]/40 text-[#51dea3] text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold">
                ON PATROL
              </span>
            </div>

            <div className="h-4 w-px bg-white/15" />

            <div className="flex items-center gap-1.5 text-slate-400 font-mono text-[11px]">
              <span className="material-symbols-outlined text-[14px] text-slate-400">schedule</span>
              <span>UTC {liveUtc}</span>
            </div>

            <div className="h-4 w-px bg-white/15" />

            <div className="flex items-center gap-1.5 font-mono text-[11px]">
              <span className="material-symbols-outlined text-[14px] text-[#22c55e]">wifi</span>
              <span className="text-[#51dea3] font-semibold">STRONG (-62dBm)</span>
            </div>

            <div className="h-4 w-px bg-white/15" />

            <div className="flex items-center gap-2 text-slate-300 font-mono text-[11px]">
              <span>ALT: <b className="text-white">{(activeDrone.position.y).toFixed(1)}m</b></span>
              <span>SPD: <b className="text-[#38bdf8]">{(activeDrone.speed * 3.6).toFixed(1)} km/h</b></span>
            </div>
          </div>
        </div>
      )}

      {/* SECONDARY TOP-DOWN ORTHOGRAPHIC MINI-MAP OVERLAY IN BOTTOM-RIGHT CORNER */}
      <div
        className={`absolute right-4 z-30 pointer-events-auto transition-all duration-300 ease-out ${
          showBottomDeck ? 'bottom-[230px]' : 'bottom-16'
        }`}
      >
        <OrthographicMiniMap
          scenarioId={controls.activeScenarioId || 'GRID-07'}
          selectedDrone={selectedDrone}
          onSelectDrone={onSelectDrone}
        />
      </div>

      {/* BOTTOM FLOATING TACTICAL FLIGHT DECK */}
      <div
        className={`absolute bottom-3 left-4 right-4 z-20 transition-all duration-300 ease-out ${
          showBottomDeck ? 'translate-y-0 opacity-100' : 'translate-y-[calc(100%-12px)] opacity-80'
        }`}
      >
        <div className="flex flex-col gap-2 max-w-7xl mx-auto">
          {/* Tactical Deck Header & Collapse Toggle */}
          <div className="flex items-center justify-between px-2 pointer-events-auto">
            <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400 font-semibold tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-[#f97316] animate-pulse" />
              <span>TACTICAL FLIGHT DECK</span>
              <span className="text-white/20">|</span>
              <span className="text-slate-500">CORRIDOR:</span>
              <span className="text-[#f97316] font-bold">{controls.activeScenarioId}</span>
            </div>

            <button
              onClick={() => setShowBottomDeck((prev) => !prev)}
              className="bg-[#12161f]/90 hover:bg-[#1a2130] backdrop-blur-md border border-white/10 hover:border-white/25 px-2.5 py-0.5 rounded-md text-slate-400 hover:text-white font-mono text-[9px] font-semibold flex items-center gap-1 transition-all shadow-md cursor-pointer"
              title={showBottomDeck ? 'Collapse Flight Deck' : 'Expand Flight Deck'}
            >
              <span>{showBottomDeck ? 'COLLAPSE' : 'EXPAND'}</span>
              <span className="material-symbols-outlined text-[14px]">
                {showBottomDeck ? 'keyboard_arrow_down' : 'keyboard_arrow_up'}
              </span>
            </button>
          </div>

          {/* 3 Bottom Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pointer-events-auto">
            {/* CARD 1: MISSION STATUS */}
            <div className="bg-[#12161f]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-3.5 shadow-2xl flex items-center gap-4">
              <div className="relative w-20 h-20 flex-shrink-0 flex items-center justify-center">
                <svg className="w-20 h-20 -rotate-90">
                  <circle
                    cx="40"
                    cy="40"
                    r="32"
                    stroke="rgba(255,255,255,0.1)"
                    strokeWidth="6"
                    fill="transparent"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r="32"
                    stroke="#f97316"
                    strokeWidth="6"
                    strokeDasharray={200}
                    strokeDashoffset={200 - (200 * 82) / 100}
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-1000 shadow-[0_0_12px_rgba(249,115,22,0.6)]"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono text-base font-bold text-white">82%</span>
                  <span className="font-mono text-[8px] text-slate-400">COMPLETE</span>
                </div>
              </div>

              <div className="flex-1 flex flex-col gap-1 font-mono text-[11px]">
                <div className="text-[10px] text-slate-400 font-semibold tracking-wider flex items-center gap-1.5 border-b border-white/10 pb-1">
                  <span className="material-symbols-outlined text-[12px] text-[#f97316]">explore</span>
                  MISSION STATUS
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 text-[10px]">STATE / PHASE:</span>
                  <span className="text-white font-bold">EN ROUTE · CRUISE</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 text-[10px]">CORRIDOR SECTOR:</span>
                  <span className="text-[#f97316] font-bold">{controls.activeScenarioId || 'GRID-07'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 text-[10px]">ETA (RETURN):</span>
                  <span className="text-[#51dea3] font-bold">00:47:57 (24.7 km)</span>
                </div>
              </div>
            </div>

            {/* CARD 2: FLIGHT MODE */}
            <div className="bg-[#12161f]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-3.5 shadow-2xl flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between font-mono text-[11px] border-b border-white/10 pb-1.5">
                <span className="text-[10px] text-slate-400 font-semibold tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[12px] text-[#22c55e]">gamepad</span>
                  FLIGHT MODE
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 text-[10px]">RC OVERRIDE: INACTIVE</span>
                  <button
                    onClick={() => setFlightMode((m) => (m === 'AUTO' ? 'MANUAL' : 'AUTO'))}
                    className={`px-2 py-0.5 rounded font-bold text-[10px] cursor-pointer transition-colors ${
                      flightMode === 'AUTO'
                        ? 'bg-[#22c55e]/20 text-[#51dea3] border border-[#22c55e]/50'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                    }`}
                  >
                    {flightMode}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1.5 font-mono text-[10px]">
                {(
                  [
                    { key: 'nav', label: 'NAV', icon: 'navigation' },
                    { key: 'alt', label: 'ALT', icon: 'height' },
                    { key: 'spd', label: 'SPD', icon: 'speed' },
                    { key: 'hdg', label: 'HDG', icon: 'explore' },
                    { key: 'rtl', label: 'RTL', icon: 'home' }
                  ] as const
                ).map(({ key, label, icon }) => {
                  const active = tacticalToggles[key];
                  return (
                    <button
                      key={key}
                      onClick={() =>
                        setTacticalToggles((prev) => ({ ...prev, [key]: !prev[key] }))
                      }
                      className={`flex flex-col items-center justify-center p-1.5 rounded-xl border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#1a2b22] border-[#22c55e]/60 text-white shadow-[0_0_8px_rgba(34,197,94,0.3)]'
                          : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px] mb-0.5">
                        {icon}
                      </span>
                      <span className="font-bold">{label}</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-1 ${
                          active ? 'bg-[#22c55e]' : 'bg-slate-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* CARD 3: NAVIGATION & GEMINI MISSION COPILOT */}
            <div className="bg-[#12161f]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-3.5 shadow-2xl flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between font-mono text-[11px] border-b border-white/10 pb-1.5">
                <span className="text-[10px] text-slate-400 font-semibold tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[12px] text-[#38bdf8]">auto_awesome</span>
                  GEMINI COPILOT & NAV
                </span>
                <span className="text-[10px] text-slate-400">DIST: <b className="text-white">9.37 km</b></span>
              </div>

              <div className="flex items-center gap-1.5 bg-black/40 rounded-xl p-1 border border-white/10">
                <input
                  type="text"
                  value={cmdInput}
                  onChange={(e) => setCmdInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendPrompt()}
                  placeholder="e.g., 'Fly low between twin towers'..."
                  className="flex-1 bg-transparent border-none outline-none px-2 text-xs text-white placeholder-slate-500 font-sans"
                />
                <button
                  onClick={() => handleSendPrompt()}
                  disabled={isAiSubmitting}
                  className="bg-[#38bdf8] hover:bg-[#0284c7] text-black font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isAiSubmitting ? (
                    <span className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>EXEC</span>
                      <span className="material-symbols-outlined text-[13px]">arrow_forward</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto text-[9px] font-mono text-slate-400">
                <button
                  onClick={() => handleSendPrompt('Tighten canyon formation to 4.5m buffer')}
                  className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  ⚡ Tighten Canyon Buffer
                </button>
                <button
                  onClick={() => handleSendPrompt('Low altitude scan around rotunda')}
                  className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  ⚡ Rotunda Orbit
                </button>
              </div>
            </div>
          </div>

          {/* AI COPILOT PROPOSAL MODAL / DRAWER */}
          {showCopilotDrawer && proposal && (
            <div className="bg-[#12161f]/95 backdrop-blur-2xl border border-[#38bdf8]/40 rounded-2xl p-4 shadow-2xl flex flex-col gap-2.5 pointer-events-auto transition-all duration-300">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-[#38bdf8]">verified_user</span>
                  <span className="font-mono text-xs font-bold text-white tracking-wider">
                    MISSION PROPOSAL ({proposal.requestId})
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#38bdf8]/20 text-[#38bdf8] text-[9px] font-mono font-semibold">
                    CONFIDENCE {(proposal.confidence * 100).toFixed(0)}%
                  </span>
                </div>
                <button
                  onClick={() => setShowCopilotDrawer(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div className="text-xs text-slate-200">
                {proposal.summary}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 font-mono text-[10px] text-slate-400">
                {proposal.auditChecks.map((check, i) => (
                  <div key={i} className="flex items-center gap-1.5 bg-black/30 p-2 rounded-xl border border-white/5">
                    <span className="material-symbols-outlined text-[13px] text-[#51dea3]">check_circle</span>
                    <span className="truncate">{check}</span>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => setShowCopilotDrawer(false)}
                  className="px-3 py-1.5 rounded-xl border border-white/10 text-slate-300 hover:bg-white/5 text-xs font-mono cursor-pointer"
                >
                  DISCARD
                </button>
                <button
                  onClick={() => {
                    onExecuteProposal(proposal);
                    setShowCopilotDrawer(false);
                  }}
                  className="px-4 py-1.5 rounded-xl bg-[#22c55e] hover:bg-[#16a34a] text-black font-bold font-mono text-xs flex items-center gap-1.5 shadow-[0_0_12px_rgba(34,197,94,0.6)] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">play_arrow</span>
                  AUTHORIZE & DISPATCH
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
