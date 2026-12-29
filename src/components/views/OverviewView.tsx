import React, { useState, useEffect, useMemo } from 'react';
import {
  DroneState,
  MissionProposal,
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
  onSelectDrone: (id: number) => void;
  onExecuteProposal: (proposal: MissionProposal) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  metrics,
  controls,
  selectedDrone,
  onSelectDrone,
  onExecuteProposal,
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
  const [inputError, setInputError] = useState<string | null>(null);
  const [isAiSubmitting, setIsAiSubmitting] = useState(false);
  const [proposal, setProposal] = useState<MissionProposal | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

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
    const text = (textToSend ?? cmdInput).trim();
    if (text.length < 3) {
      setInputError('Enter at least 3 characters (e.g., "Switch to column formation").');
      return;
    }
    setInputError(null);
    setIsAiSubmitting(true);
    setAiError(null);
    try {
      const res = await fetch('/api/mission-planner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          activeScenario: SCENARIO_CATALOG[controls.activeScenarioId]?.name || controls.activeScenarioId,
          droneCount: drones.length,
          status: simulationEngine.isRunning ? 'running' : 'paused',
          metrics
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.proposal) {
        setProposal(null);
        setAiError(data?.error?.message || `Planner returned HTTP ${res.status}`);
        setShowCopilotDrawer(true);
        return;
      }
      setProposal({
        ...data.proposal,
        requestId: data.requestId,
        source: data.source,
        status: data.proposal.readOnly ? 'COMMITTED' : 'AWAITING_AUTHORIZATION'
      });
      setShowCopilotDrawer(true);
    } catch (err: any) {
      setProposal(null);
      setAiError(err?.message || 'Unable to reach /api/mission-planner');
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
        <div
          style={{ top: 'calc(1rem + var(--hive-drawer-offset, 0px))' }}
          className="absolute left-1/2 -translate-x-1/2 z-20 pointer-events-auto"
        >
          <div className="bg-[#0f141f]/85 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
              <span className="font-mono font-bold tracking-wider text-sm text-white">
                {activeDrone.id === 0 ? 'DF-LEADER-01' : `DF-${1020 + activeDrone.id}`}
              </span>
              <span className="bg-[#22c55e]/15 border border-[#22c55e]/40 text-[#51dea3] text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold">
                ON PATROL
              </span>
            </div>

            <div className="hidden sm:block h-4 w-px bg-white/15" />

            <div className="hidden sm:flex items-center gap-1.5 text-slate-400 font-mono text-[11px]">
              <span className="material-symbols-outlined text-[14px] text-slate-400">schedule</span>
              <span>UTC {liveUtc}</span>
            </div>

            <div className="hidden md:block h-4 w-px bg-white/15" />

            <div className="hidden md:flex items-center gap-1.5 font-mono text-[11px]">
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
          <div className="flex items-center justify-between px-1 pointer-events-auto">
            <div className="flex items-center gap-2 font-mono text-[10px] text-slate-200 font-semibold tracking-wider bg-[#0b0f17]/80 backdrop-blur-md border border-white/10 px-2.5 py-1 rounded-md shadow-md">
              <span className="w-1.5 h-1.5 rounded-full bg-[#f97316]" />
              <span>TACTICAL FLIGHT DECK</span>
              <span className="text-white/25">|</span>
              <span className="text-slate-400">CORRIDOR:</span>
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
                    className="transition-all duration-1000"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono text-base font-bold text-white">82%</span>
                  <span className="font-mono text-[8px] text-slate-400">COMPLETE</span>
                </div>
              </div>

              <div className="flex-1 flex flex-col gap-1 font-mono text-[11px]">
                <div className="text-[11px] text-slate-300 font-semibold border-b border-white/10 pb-1">
                  Mission Status
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 text-[10px]">STATE / PHASE:</span>
                  <span className="text-white font-bold">EN ROUTE (CRUISE)</span>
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
                <span className="text-[11px] text-slate-300 font-semibold">
                  Flight Mode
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
                          ? 'bg-[#1a2b22] border-[#22c55e]/60 text-white'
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
                <span className="text-[11px] text-slate-300 font-semibold">
                  Gemini Copilot & Nav
                </span>
                <span className="text-[10px] text-slate-400">DIST: <b className="text-white">9.37 km</b></span>
              </div>

              <div className={`flex items-center gap-1.5 bg-black/40 rounded-xl p-1 border ${inputError ? 'border-[#F06B72]/70' : 'border-white/10'}`}>
                <input
                  id="copilot-command-input"
                  name="copilotCommand"
                  type="text"
                  aria-invalid={Boolean(inputError)}
                  aria-describedby={inputError ? 'copilot-command-error' : undefined}
                  value={cmdInput}
                  onChange={(e) => {
                    setCmdInput(e.target.value);
                    if (inputError) setInputError(null);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendPrompt()}
                  placeholder={
                    controls.activeScenarioId === 'IND-TF3'
                      ? "e.g., 'Survey pipe rack at 30m'..."
                      : controls.activeScenarioId === 'VAL-B9'
                      ? "e.g., 'Grid search ridge sector'..."
                      : controls.activeScenarioId === 'MAR-16'
                      ? "e.g., 'Orbit offshore rig perimeter'..."
                      : controls.activeScenarioId === 'BENCH-01'
                      ? "e.g., 'Sweep runway approach'..."
                      : "e.g., 'Fly low between twin towers'..."
                  }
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
                    <span>EXEC</span>
                  )}
                </button>
              </div>
              {inputError && (
                <p id="copilot-command-error" role="alert" className="font-mono text-[10px] text-[#ffb4ab]">
                  {inputError}
                </p>
              )}

              <div className="flex items-center gap-1.5 overflow-x-auto text-[9px] font-mono text-slate-400">
                {(
                  controls.activeScenarioId === 'IND-TF3'
                    ? [
                        { label: 'Tank Farm Survey', prompt: 'High altitude perimeter survey of storage tanks' },
                        { label: 'Pipe Rack Scan', prompt: 'Low altitude scan along pipe rack corridor' },
                      ]
                    : controls.activeScenarioId === 'VAL-B9'
                    ? [
                        { label: 'Ridge Line Sweep', prompt: 'Switch to wide grid search along mountain ridge' },
                        { label: 'Basecamp Hold', prompt: 'Hold tight formation over basecamp helipad' },
                      ]
                    : controls.activeScenarioId === 'MAR-16'
                    ? [
                        { label: 'Rig Perimeter Orbit', prompt: 'Circular orbit around offshore platform' },
                        { label: 'Channel Buoy Check', prompt: 'Low altitude patrol between channel buoys' },
                      ]
                    : controls.activeScenarioId === 'BENCH-01'
                    ? [
                        { label: 'Runway Corridor', prompt: 'Line formation sweep along runway centerline' },
                        { label: 'ATC Tower Hold', prompt: 'Hold hovering perimeter near ATC tower' },
                      ]
                    : [
                        { label: 'Tighten Canyon Buffer', prompt: 'Tighten canyon formation to 4.5m buffer' },
                        { label: 'Rotunda Orbit', prompt: 'Low altitude scan around rotunda' },
                      ]
                ).map((chip) => (
                  <button
                    key={chip.label}
                    onClick={() => handleSendPrompt(chip.prompt)}
                    className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* AI COPILOT ERROR BANNER */}
          {showCopilotDrawer && aiError && !proposal && (
            <div className="bg-[#1f1215]/95 backdrop-blur-2xl border border-[#F06B72]/50 rounded-2xl p-4 shadow-2xl flex items-center justify-between gap-3 pointer-events-auto">
              <div className="flex items-center gap-2 font-mono text-xs text-[#ffb4ab]">
                <span className="material-symbols-outlined text-[18px] text-[#F06B72]">error</span>
                <span>Planner Error: {aiError}</span>
              </div>
              <button
                onClick={() => { setShowCopilotDrawer(false); setAiError(null); }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          )}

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
              {inputError && (
                <p id="copilot-command-error" role="alert" className="font-mono text-[10px] text-[#ffb4ab]">
                  {inputError}
                </p>
              )}

              <div className="text-xs text-slate-200">
                {proposal.summary}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 font-mono text-[10px] text-slate-400 border-t border-white/10 pt-2">
                {proposal.auditChecks.map((check, i) => (
                  <div key={i} className="flex items-center gap-1.5 py-1">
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
                  className="px-4 py-1.5 rounded-xl bg-[#22c55e] hover:bg-[#16a34a] text-black font-bold font-mono text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">play_arrow</span>
                  AUTHORIZE & DISPATCH
                </button>
              </div>
              {inputError && (
                <p id="copilot-command-error" role="alert" className="font-mono text-[10px] text-[#ffb4ab]">
                  {inputError}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
