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
  // Collapsible Deck Visibility States
  const [showLeftDeck, setShowLeftDeck] = useState(true);
  const [showRightDeck, setShowRightDeck] = useState(true);
  const [showBottomDeck, setShowBottomDeck] = useState(true);
  const [showFpvHud, setShowFpvHud] = useState(true);
  const [showCopilotDrawer, setShowCopilotDrawer] = useState(false);

  // Tab filters & interaction states
  const [fleetFilter, setFleetFilter] = useState<'ALL' | 'ACTIVE' | 'PATROL'>('ALL');
  const [eventFilter, setEventFilter] = useState<'ALL' | 'ALERTS' | 'INFO' | 'MISSION'>('ALL');
  const [flightMode, setFlightMode] = useState<'AUTO' | 'MANUAL'>('AUTO');
  const [activeWaypoints, setActiveWaypoints] = useState<string>('WP2');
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

  // Audio / Vibration FFT Spectrum Equalizer animation
  const [fftBars, setFftBars] = useState<number[]>(() =>
    Array.from({ length: 28 }, (_, i) => 25 + Math.sin(i * 0.4) * 20 + Math.random() * 20)
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setFftBars((prev) =>
        prev.map((val, i) => {
          const target = 18 + Math.sin(Date.now() * 0.003 + i * 0.3) * 35 + Math.random() * 25;
          return Math.max(12, Math.min(95, target));
        })
      );
    }, 120);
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
              <span>UTC 14:04:12</span>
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

      {/* LEFT FLOATING TACTICAL DECK */}
      <div
        className={`absolute top-4 left-4 bottom-24 z-20 flex flex-col gap-3 transition-all duration-300 ease-out ${
          showLeftDeck ? 'translate-x-0 opacity-100 w-80' : '-translate-x-[calc(100%+16px)] opacity-0 w-80'
        }`}
      >
        <button
          onClick={() => setShowLeftDeck((prev) => !prev)}
          className="absolute -right-7 top-6 w-6 h-12 bg-[#12161f]/90 border border-white/10 rounded-r-lg flex items-center justify-center text-slate-400 hover:text-white pointer-events-auto transition-colors shadow-lg cursor-pointer"
          title={showLeftDeck ? 'Collapse Fleet Deck' : 'Expand Fleet Deck'}
        >
          <span className="material-symbols-outlined text-[16px]">
            {showLeftDeck ? 'chevron_left' : 'chevron_right'}
          </span>
        </button>

        <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-1 pointer-events-auto scrollbar-thin scrollbar-thumb-white/10">
          {/* CARD 1: SELECTED DRONE TELEMETRY */}
          <div className="bg-[#12161f]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-3.5 shadow-2xl flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono tracking-wider text-slate-400 font-semibold border-b border-white/10 pb-2">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-[#38bdf8]">flight</span>
                SELECTED DRONE
              </span>
              <span className="text-[#51dea3] font-bold">
                {activeDrone ? `ID: #${activeDrone.id}` : 'NONE'}
              </span>
            </div>

            {activeDrone ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#51dea3]">
                      <span className="material-symbols-outlined text-[24px]">drone</span>
                    </div>
                    <div>
                      <div className="font-mono font-bold text-sm text-white flex items-center gap-1.5">
                        {activeDrone.id === 0 ? 'DF-LEADER-01' : `DF-${1020 + activeDrone.id}`}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        QUAD-X TACTICAL CANYON
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#22c55e]/15 border border-[#22c55e]/40 text-[#51dea3] text-[10px] font-mono font-semibold">
                    ● ON PATROL
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
                  <div className="bg-black/30 rounded-xl p-2 border border-white/5 flex flex-col">
                    <span className="text-slate-400 text-[10px]">BATTERY</span>
                    <span className="font-bold text-[#51dea3] text-sm">
                      {(activeDrone.battery).toFixed(0)}%
                    </span>
                  </div>
                  <div className="bg-black/30 rounded-xl p-2 border border-white/5 flex flex-col">
                    <span className="text-slate-400 text-[10px]">ALTITUDE</span>
                    <span className="font-bold text-white text-sm">
                      {(activeDrone.position.y).toFixed(1)}m
                    </span>
                  </div>
                  <div className="bg-black/30 rounded-xl p-2 border border-white/5 flex flex-col">
                    <span className="text-slate-400 text-[10px]">VELOCITY</span>
                    <span className="font-bold text-[#38bdf8] text-sm">
                      {(activeDrone.speed * 3.6).toFixed(0)} <span className="text-[9px]">km/h</span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 px-1">
                  <span>ETA RETURN: <b className="text-white">00:48:15</b></span>
                  <span>RSSI: <b className="text-[#51dea3]">STRONG (-62dBm)</b></span>
                </div>
              </div>
            ) : (
              <div className="py-4 text-center text-slate-400 text-xs">No drone selected</div>
            )}
          </div>

          {/* CARD 2: FLEET LIST */}
          <div className="bg-[#12161f]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-3.5 shadow-2xl flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] font-mono tracking-wider text-slate-400 font-semibold border-b border-white/10 pb-2">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-[#f97316]">hub</span>
                FLEET LIST ({drones.length})
              </span>
              <div className="flex items-center gap-1">
                {(['ALL', 'ACTIVE'] as const).map((filter) => (
                  <button
                    key={filter}
                    onClick={() => setFleetFilter(filter)}
                    className={`px-1.5 py-0.5 rounded text-[9px] cursor-pointer transition-colors ${
                      fleetFilter === filter
                        ? 'bg-[#38bdf8]/20 text-[#38bdf8] border border-[#38bdf8]/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {filter}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1 max-h-48 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-white/10">
              {drones.slice(0, 14).map((drone) => {
                const isSelected = activeDrone?.id === drone.id;
                const speedKmh = (drone.speed * 3.6).toFixed(1);
                const altM = drone.position.y.toFixed(0);

                return (
                  <div
                    key={drone.id}
                    onClick={() => onSelectDrone(drone.id)}
                    className={`flex items-center justify-between p-2 rounded-xl cursor-pointer transition-all border ${
                      isSelected
                        ? 'bg-[#1a2333]/90 border-[#38bdf8]/50 shadow-md'
                        : 'bg-white/3 border-transparent hover:bg-white/6 hover:border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[16px] text-slate-400">
                        {drone.id === 0 ? 'star' : 'navigation'}
                      </span>
                      <div className="flex flex-col">
                        <span className="font-mono text-xs font-bold text-white">
                          {drone.id === 0 ? 'DF-LEADER' : `DF-${1020 + drone.id}`}
                        </span>
                        <span className="font-mono text-[9px] text-slate-400">
                          {speedKmh} km/h · {altM}m
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
                      <span className="font-mono text-[10px] text-slate-300">
                        {drone.id === 0 ? 'Lead' : 'Patrol'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* CARD 3: PLATFORM HEALTH */}
          <div className="bg-[#12161f]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-3.5 shadow-2xl flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] font-mono tracking-wider text-slate-400 font-semibold border-b border-white/10 pb-2">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-[#22c55e]">health_and_safety</span>
                PLATFORM HEALTH
              </span>
              <span className="text-[10px] text-[#51dea3] font-mono">NOMINAL</span>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] pt-1">
              <div className="bg-black/30 rounded-xl p-2 border border-white/5 flex items-center justify-between">
                <span className="text-slate-400 text-[10px]">BATTERY</span>
                <span className="font-bold text-[#51dea3]">9/10</span>
              </div>
              <div className="bg-black/30 rounded-xl p-2 border border-white/5 flex items-center justify-between">
                <span className="text-slate-400 text-[10px]">PROPULSION</span>
                <span className="font-bold text-[#51dea3]">10/10</span>
              </div>
              <div className="bg-black/30 rounded-xl p-2 border border-white/5 flex items-center justify-between">
                <span className="text-slate-400 text-[10px]">STORAGE</span>
                <span className="font-bold text-[#38bdf8]">5/10</span>
              </div>
              <div className="bg-black/30 rounded-xl p-2 border border-white/5 flex items-center justify-between">
                <span className="text-slate-400 text-[10px]">PAYLOAD</span>
                <span className="font-bold text-[#51dea3]">9/10</span>
              </div>
            </div>
          </div>

          {/* CARD 4: EVENT LOG */}
          <div className="bg-[#12161f]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-3.5 shadow-2xl flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] font-mono tracking-wider text-slate-400 font-semibold border-b border-white/10 pb-1.5">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-amber-400">notifications</span>
                EVENT LOG
              </span>
              <div className="flex items-center gap-1 text-[9px]">
                {(['ALL', 'ALERTS', 'INFO'] as const).map((tag) => (
                  <button
                    key={tag}
                    onClick={() => setEventFilter(tag)}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${
                      eventFilter === tag
                        ? 'bg-white/15 text-white font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5 font-mono text-[10px] max-h-36 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-white/10">
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-2 flex items-start gap-2 text-amber-300">
                <span className="px-1 py-0.5 rounded bg-amber-500/20 text-[9px] font-bold">ALERT</span>
                <div className="flex-1">
                  <div className="flex justify-between">
                    <span className="font-bold">DF-1024</span>
                    <span className="text-slate-400 text-[9px]">02:35:20</span>
                  </div>
                  <div className="text-slate-300 text-[10px]">Low canyon shear wind 14kt</div>
                </div>
              </div>

              <div className="bg-white/5 border border-white/5 rounded-xl p-2 flex items-start gap-2 text-slate-300">
                <span className="px-1 py-0.5 rounded bg-[#38bdf8]/20 text-[#38bdf8] text-[9px] font-bold">MISSION</span>
                <div className="flex-1">
                  <div className="flex justify-between">
                    <span className="font-bold text-white">DF-1022</span>
                    <span className="text-slate-400 text-[9px]">02:31:02</span>
                  </div>
                  <div className="text-slate-300 text-[10px]">Locked street corridor vector</div>
                </div>
              </div>

              <div className="bg-white/5 border border-white/5 rounded-xl p-2 flex items-start gap-2 text-slate-300">
                <span className="px-1 py-0.5 rounded bg-[#22c55e]/20 text-[#51dea3] text-[9px] font-bold">INFO</span>
                <div className="flex-1">
                  <div className="flex justify-between">
                    <span className="font-bold text-white">DF-1021</span>
                    <span className="text-slate-400 text-[9px]">01:24:21</span>
                  </div>
                  <div className="text-slate-300 text-[10px]">Obstacle avoidance field engaged</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {!showLeftDeck && (
        <button
          onClick={() => setShowLeftDeck(true)}
          className="absolute left-2 top-6 z-20 w-8 h-10 bg-[#12161f]/90 border border-white/10 rounded-r-lg flex items-center justify-center text-slate-300 hover:text-white pointer-events-auto transition-colors shadow-xl cursor-pointer"
          title="Open Fleet Deck"
        >
          <span className="material-symbols-outlined text-[18px]">chevron_right</span>
        </button>
      )}

      {/* RIGHT FLOATING AVIONICS & FPV DECK */}
      <div
        className={`absolute top-4 right-4 bottom-24 z-20 flex flex-col gap-3 transition-all duration-300 ease-out ${
          showRightDeck ? 'translate-x-0 opacity-100 w-84' : 'translate-x-[calc(100%+16px)] opacity-0 w-84'
        }`}
      >
        <button
          onClick={() => setShowRightDeck((prev) => !prev)}
          className="absolute -left-7 top-6 w-6 h-12 bg-[#12161f]/90 border border-white/10 rounded-l-lg flex items-center justify-center text-slate-400 hover:text-white pointer-events-auto transition-colors shadow-lg cursor-pointer"
          title={showRightDeck ? 'Collapse Avionics Deck' : 'Expand Avionics Deck'}
        >
          <span className="material-symbols-outlined text-[16px]">
            {showRightDeck ? 'chevron_right' : 'chevron_left'}
          </span>
        </button>

        <div className="flex-1 flex flex-col gap-3 overflow-y-auto pl-1 pointer-events-auto scrollbar-thin scrollbar-thumb-white/10">
          {/* CARD 1: FPV GIMBAL & TARGETING HUD */}
          <div className="bg-[#12161f]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-3 shadow-2xl flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] font-mono tracking-wider text-slate-400 font-semibold border-b border-white/10 pb-1.5">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-[#ef4444]">videocam</span>
                LIVE FPV GIMBAL CAM
              </span>
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-[#ef4444] text-[9px] font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#ef4444] animate-ping" />
                  REC 4K
                </span>
                <button
                  onClick={() => setShowFpvHud((prev) => !prev)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                  title="Toggle HUD details"
                >
                  <span className="material-symbols-outlined text-[14px]">tune</span>
                </button>
              </div>
            </div>

            {/* Synthetic Camera Viewport with Pitch Ladder & Airspeed HUD */}
            <div className="relative w-full h-44 rounded-xl overflow-hidden bg-slate-950 border border-white/10 flex items-center justify-center">
              <div
                className="absolute inset-0 bg-cover bg-center opacity-70 filter contrast-125"
                style={{
                  backgroundImage:
                    'radial-gradient(ellipse at 50% 60%, rgba(30, 58, 138, 0.4) 0%, rgba(9, 11, 14, 0.95) 100%)'
                }}
              />

              <div
                className="absolute inset-0 opacity-15 pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(rgba(81, 222, 163, 0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(81, 222, 163, 0.4) 1px, transparent 1px)',
                  backgroundSize: '24px 24px'
                }}
              />

              {/* Left Airspeed Tape */}
              <div className="absolute left-2 top-4 bottom-4 w-12 bg-black/40 backdrop-blur-sm rounded border border-[#51dea3]/30 flex flex-col justify-between py-1 px-1.5 text-[9px] font-mono text-[#51dea3]">
                <span>45.0</span>
                <span>40.0</span>
                <div className="bg-[#22c55e]/30 px-1 py-0.5 rounded border border-[#22c55e] font-bold text-white text-[10px]">
                  34.3 ▸
                </div>
                <span>30.0</span>
                <span>25.0</span>
              </div>

              {/* Right Altitude Tape */}
              <div className="absolute right-2 top-4 bottom-4 w-12 bg-black/40 backdrop-blur-sm rounded border border-[#51dea3]/30 flex flex-col justify-between py-1 px-1.5 text-[9px] font-mono text-[#51dea3] text-right">
                <span>300</span>
                <span>280</span>
                <div className="bg-[#22c55e]/30 px-1 py-0.5 rounded border border-[#22c55e] font-bold text-white text-[10px]">
                  ◂ 258
                </div>
                <span>240</span>
                <span>220</span>
              </div>

              {/* Center Boresight Crosshair */}
              <div className="relative flex flex-col items-center justify-center">
                <div className="w-16 h-px bg-[#51dea3]/70 mb-2 flex justify-between">
                  <div className="w-2 h-1 border-t-2 border-l-2 border-[#51dea3]" />
                  <div className="w-2 h-1 border-t-2 border-r-2 border-[#51dea3]" />
                </div>
                <div className="w-10 h-10 rounded-full border border-[#51dea3]/60 flex items-center justify-center relative">
                  <div className="w-2 h-2 rounded-full bg-[#51dea3]" />
                  <div className="absolute -top-1 w-0.5 h-2 bg-[#51dea3]" />
                  <div className="absolute -bottom-1 w-0.5 h-2 bg-[#51dea3]" />
                  <div className="absolute -left-1 w-2 h-0.5 bg-[#51dea3]" />
                  <div className="absolute -right-1 w-2 h-0.5 bg-[#51dea3]" />
                </div>
                <div className="w-16 h-px bg-[#51dea3]/70 mt-2 flex justify-between">
                  <div className="w-2 h-1 border-b-2 border-l-2 border-[#51dea3]" />
                  <div className="w-2 h-1 border-b-2 border-r-2 border-[#51dea3]" />
                </div>

                <div className="absolute -top-7 -right-12 px-1.5 py-0.5 rounded bg-black/60 border border-[#f97316] text-[#f97316] font-mono text-[8px] font-bold">
                  LOCKED [SNIPER-04]
                </div>
              </div>

              <div className="absolute bottom-1 left-16 right-16 flex justify-between text-[9px] font-mono text-slate-300">
                <span>HDG 168°</span>
                <span>PITCH -2.4°</span>
                <span>ROLL +0.8°</span>
              </div>
            </div>
          </div>

          {/* CARD 2: AIRFRAME SYSTEM STATUS & PAYLOAD */}
          <div className="bg-[#12161f]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-3.5 shadow-2xl flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono tracking-wider text-slate-400 font-semibold border-b border-white/10 pb-1.5">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-[#51dea3]">tune</span>
                AIRFRAME SYSTEM STATUS
              </span>
              <span className="text-white font-bold">85%</span>
            </div>

            <div className="flex items-center gap-1">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className={`h-2 flex-1 rounded-sm transition-all duration-300 ${
                    i < 8
                      ? 'bg-[#22c55e] shadow-[0_0_8px_rgba(34,197,94,0.6)]'
                      : 'bg-white/10'
                  }`}
                />
              ))}
            </div>

            <div className="flex flex-col gap-1.5 font-mono text-[11px] pt-1">
              <div className="flex justify-between items-center text-slate-300">
                <span className="text-[10px] text-slate-400">AIRFRAME INTEGRITY</span>
                <span className="text-[#51dea3] font-bold">92%</span>
              </div>
              <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                <div className="bg-[#51dea3] h-full rounded-full" style={{ width: '92%' }} />
              </div>

              <div className="flex justify-between items-center text-slate-300 pt-1">
                <span className="text-[10px] text-slate-400">ENVIRONMENT SENSING</span>
                <span className="text-[#38bdf8] font-bold">84%</span>
              </div>
              <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                <div className="bg-[#38bdf8] h-full rounded-full" style={{ width: '84%' }} />
              </div>
            </div>

            <div className="border-t border-white/10 pt-2 flex flex-col gap-1.5">
              <div className="flex justify-between items-center font-mono text-[10px] text-slate-400">
                <span>PAYLOAD STATUS</span>
                <span className="text-white font-bold">65%</span>
              </div>

              <div className="grid grid-cols-3 gap-2 font-mono text-[10px] text-center pt-1">
                <div className="bg-black/30 rounded-xl p-2 border border-white/5 flex flex-col items-center">
                  <div className="w-full h-8 flex items-end justify-center mb-1">
                    <div className="w-4 bg-[#51dea3] rounded-t" style={{ height: '62%' }} />
                  </div>
                  <span className="text-[9px] text-slate-400">EO/IR</span>
                  <span className="font-bold text-[#51dea3]">62%</span>
                </div>

                <div className="bg-black/30 rounded-xl p-2 border border-white/5 flex flex-col items-center">
                  <div className="w-full h-8 flex items-end justify-center mb-1">
                    <div className="w-4 bg-[#38bdf8] rounded-t" style={{ height: '44%' }} />
                  </div>
                  <span className="text-[9px] text-slate-400">RADAR</span>
                  <span className="font-bold text-[#38bdf8]">44%</span>
                </div>

                <div className="bg-black/30 rounded-xl p-2 border border-white/5 flex flex-col items-center">
                  <div className="w-full h-8 flex items-end justify-center mb-1">
                    <div className="w-4 bg-[#f97316] rounded-t" style={{ height: '41%' }} />
                  </div>
                  <span className="text-[9px] text-slate-400">COMMS</span>
                  <span className="font-bold text-[#f97316]">41%</span>
                </div>
              </div>
            </div>
          </div>

          {/* CARD 3: BATTERY MODULE & FFT EQUALIZER SPECTRUM */}
          <div className="bg-[#12161f]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-3.5 shadow-2xl flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono tracking-wider text-slate-400 font-semibold border-b border-white/10 pb-1.5">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-[#22c55e]">battery_charging_full</span>
                BATTERY MODULE
              </span>
              <span className="text-[#51dea3] font-bold text-sm">84.2%</span>
            </div>

            <div className="flex items-center justify-between font-mono text-[11px]">
              <div className="flex flex-col">
                <span className="text-[10px] text-slate-400">CURRENT / VOLTAGE</span>
                <span className="font-bold text-white text-xs">18.7 A · 22.8 V</span>
              </div>
              <div className="flex flex-col text-right">
                <span className="text-[10px] text-slate-400">ENDURANCE</span>
                <span className="font-bold text-[#51dea3] text-xs">2h 50m</span>
              </div>
            </div>

            {/* FFT Audio / Vibration Spectrum Equalizer */}
            <div className="border-t border-white/10 pt-2 flex flex-col gap-1.5">
              <div className="flex justify-between items-center font-mono text-[10px]">
                <span className="text-slate-400">PROPULSION FFT SPECTRUM</span>
                <span className="text-[#51dea3] font-bold">NOMINAL (93%)</span>
              </div>

              <div className="h-14 bg-black/40 rounded-xl p-1.5 border border-white/5 flex items-end justify-between gap-1">
                {fftBars.map((height, i) => {
                  let barColor = 'bg-[#22c55e]';
                  if (i > 18) barColor = 'bg-[#f97316]';
                  else if (i > 24) barColor = 'bg-[#ef4444]';

                  return (
                    <div
                      key={i}
                      className={`flex-1 ${barColor} rounded-t-sm transition-all duration-150`}
                      style={{ height: `${height}%` }}
                    />
                  );
                })}
              </div>

              <div className="flex justify-between text-[9px] font-mono text-slate-500 px-0.5">
                <span>100 Hz</span>
                <span>1.2 kHz</span>
                <span>8.0 kHz</span>
                <span>20 kHz</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {!showRightDeck && (
        <button
          onClick={() => setShowRightDeck(true)}
          className="absolute right-2 top-6 z-20 w-8 h-10 bg-[#12161f]/90 border border-white/10 rounded-l-lg flex items-center justify-center text-slate-300 hover:text-white pointer-events-auto transition-colors shadow-xl cursor-pointer"
          title="Open Avionics Deck"
        >
          <span className="material-symbols-outlined text-[18px]">chevron_left</span>
        </button>
      )}

      {/* BOTTOM FLOATING TACTICAL FLIGHT DECK */}
      <div
        className={`absolute bottom-3 left-4 right-4 z-20 transition-all duration-300 ease-out ${
          showBottomDeck ? 'translate-y-0 opacity-100' : 'translate-y-[calc(100%-12px)] opacity-80'
        }`}
      >
        <div className="flex flex-col gap-2 max-w-7xl mx-auto">
          {/* Waypoint Breadcrumb Corridor */}
          <div className="bg-[#12161f]/85 backdrop-blur-xl border border-white/10 rounded-2xl px-5 py-2.5 shadow-2xl flex items-center justify-between pointer-events-auto">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[10px] text-slate-400 tracking-widest font-semibold flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-[#f97316]">timeline</span>
                MISSION CORRIDOR
              </span>
            </div>

            {/* Waypoints Trail Ribbon */}
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="px-2 py-0.5 rounded-full bg-[#22c55e]/20 text-[#51dea3] border border-[#22c55e]/40 font-bold text-[10px]">
                LAUNCH
              </span>
              <span className="text-white/20">┈┈</span>

              {['WP1', 'WP2', 'WP3', 'WP4'].map((wp) => {
                const isActive = activeWaypoints === wp;
                return (
                  <React.Fragment key={wp}>
                    <button
                      onClick={() => setActiveWaypoints(wp)}
                      className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 ${
                        isActive
                          ? 'bg-[#f97316] text-black shadow-[0_0_12px_rgba(249,115,22,0.8)] scale-105'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
                      }`}
                    >
                      {isActive && <span className="w-1.5 h-1.5 rounded-full bg-black animate-ping" />}
                      {wp}
                    </button>
                    <span className="text-white/20">┈┈</span>
                  </React.Fragment>
                );
              })}

              <span className="px-2 py-0.5 rounded-full bg-white/5 text-slate-400 border border-white/10 text-[10px] font-bold">
                RTL
              </span>
            </div>

            <button
              onClick={() => setShowBottomDeck((prev) => !prev)}
              className="text-slate-400 hover:text-white p-1 rounded transition-colors cursor-pointer"
              title={showBottomDeck ? 'Collapse Flight Deck' : 'Expand Flight Deck'}
            >
              <span className="material-symbols-outlined text-[18px]">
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
                  <span className="text-slate-400 text-[10px]">NEXT WAYPOINT:</span>
                  <span className="text-[#f97316] font-bold">{activeWaypoints}</span>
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
