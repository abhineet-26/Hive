import React, { useState, useEffect } from 'react';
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
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  metrics,
  controls,
  selectedDrone,
  onUpdateControls,
  onSelectDrone,
  onExecuteProposal
}) => {
  const [cmdInput, setCmdInput] = useState('');
  const [isAiSubmitting, setIsAiSubmitting] = useState(false);
  const [useThinking, setUseThinking] = useState(false);

  // Collapsible overlay dock states
  const [isLeftDockCollapsed, setIsLeftDockCollapsed] = useState(false);
  const [isRightDockCollapsed, setIsRightDockCollapsed] = useState(false);
  const [isCopilotCollapsed, setIsCopilotCollapsed] = useState(false);
  const [isZenMode, setIsZenMode] = useState(false);

  // Global 'H' shortcut to toggle Zen View (collapse/expand all overlays)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key.toLowerCase() === 'h') {
        setIsZenMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Active or pending mission proposal
  const [proposal, setProposal] = useState<MissionProposal | null>({
    tool: 'hive_cmd_spawn_drones',
    parameters: { count: 16, sector: 'SECTOR_NORTH_BRAVO', initial_altitude: 65.0 },
    confidence: 0.98,
    summary: 'Deploy 16 reserve agent quadcopters to Sector North-Bravo in Hexagonal Lattice.',
    auditChecks: [
      'Bounded by Grid-07 barrier check',
      'Lock-free ring buffer slot allocation confirmed',
      '0 clearance conflicts predicted'
    ],
    requiresOperatorConfirmation: true,
    requestId: 'CMD-8492',
    source: 'gemini-3.8-flash',
    status: 'AWAITING_AUTHORIZATION'
  });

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
          droneCount: metrics.totalCount,
          useThinking
        })
      });
      const data = await res.json();
      if (data && data.proposal) {
        setProposal({
          ...data.proposal,
          requestId: data.requestId || `CMD-${Math.floor(Math.random() * 8000 + 1000)}`,
          source: data.source,
          status: 'AWAITING_AUTHORIZATION'
        });
      }
    } catch (e) {
      console.error('Mission planner call error:', e);
    } finally {
      setIsAiSubmitting(false);
      setCmdInput('');
    }
  };

  const handleApproveProposal = () => {
    if (!proposal) return;
    setProposal({ ...proposal, status: 'COMMITTED' });
    onExecuteProposal(proposal);
  };

  const handleDiscardProposal = () => {
    setProposal(null);
  };

  return (
    <div className="relative w-full h-[calc(100vh-3.5rem)] pointer-events-none flex flex-col justify-between p-3 select-none">
      {/* Master Zen View Restore Banner (Appears when all overlays are hidden) */}
      {isZenMode && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 pointer-events-auto z-30">
          <button
            onClick={() => setIsZenMode(false)}
            className="bg-[#101925]/95 hover:bg-[#152335] border border-[#51dea3]/80 text-[#51dea3] rounded-full px-4 py-2 shadow-2xl flex items-center gap-2 font-mono text-xs transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">visibility</span>
            <span className="font-bold">ZEN VIEW ACTIVE (ALL OVERLAYS HIDDEN)</span>
            <span className="text-[#9BAABD] text-[10px]">• Click or Press 'H' to Restore</span>
          </button>
        </div>
      )}

      {/* Top Floating Controls Row */}
      {!isZenMode && (
        <div className="flex items-start justify-between w-full gap-3 pointer-events-none">
          {/* Left Mission Controller Dock (Collapsible) */}
          {isLeftDockCollapsed ? (
            <button
              onClick={() => setIsLeftDockCollapsed(false)}
              className="pointer-events-auto bg-[#151F2D]/95 hover:bg-[#1C2C3F] border border-[#2A384A] hover:border-[#8ad2ff] rounded-lg px-2.5 py-2 font-mono text-xs text-[#8ad2ff] shadow-xl flex items-center gap-2 transition-all cursor-pointer"
              title="Expand Mission Controller Dock"
            >
              <span className="material-symbols-outlined text-[16px]">tune</span>
              <span className="font-bold text-[11px] hidden sm:inline">CONTROLLER</span>
              <span className="material-symbols-outlined text-[14px] text-[#9BAABD]">chevron_right</span>
            </button>
          ) : (
            <div className="pointer-events-auto w-[300px] bg-[#151F2D]/95 backdrop-blur-md rounded border border-[#2A384A] p-3 flex flex-col gap-2.5 shadow-xl max-h-[calc(100vh-140px)] overflow-y-auto">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#2A384A]">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-[#8ad2ff]">tune</span>
                  <span className="font-mono text-[12px] font-bold text-[#EAF1F8] tracking-wider">
                    MISSION CONTROLLER
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-mono text-[9px] text-[#51dea3] bg-[#51dea3]/15 px-1.5 py-0.5 rounded border border-[#51dea3]/30">
                    NODE 01
                  </span>
                  <button
                    onClick={() => setIsLeftDockCollapsed(true)}
                    className="p-0.5 rounded text-[#9BAABD] hover:text-white hover:bg-[#2A384A] transition-colors cursor-pointer"
                    title="Collapse Mission Controller"
                  >
                    <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                  </button>
                </div>
              </div>

              {/* Active Scenario Selector */}
              <div>
                <label className="font-mono text-[9px] text-[#9BAABD] tracking-wider block mb-1">
                  ACTIVE SCENARIO
                </label>
                <select
                  value={controls.activeScenarioId}
                  onChange={(e) => {
                    const id = e.target.value as ScenarioId;
                    onUpdateControls({ activeScenarioId: id });
                    simulationEngine.initScenario(id);
                  }}
                  className="w-full bg-[#101925] border border-[#2A384A] rounded px-2 py-1.5 font-mono text-[11px] text-[#8ad2ff] focus:outline-none focus:border-[#8ad2ff]"
                >
                  {Object.values(SCENARIO_CATALOG).map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Tactical Mesh Preset Card */}
              <div className="p-2 bg-[#101925] rounded border border-[#2A384A] flex items-center gap-2.5">
                <div className="w-8 h-8 rounded bg-[#1a2028] border border-[#2A384A] flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-[18px] text-[#8ad2ff]">apartment</span>
                </div>
                <div className="flex flex-col">
                  <span className="font-sans font-semibold text-[11px] text-[#EAF1F8]">
                    {SCENARIO_CATALOG[controls.activeScenarioId]?.name.split('(')[0] || 'Urban Core'}
                  </span>
                  <span className="font-mono text-[9px] text-[#9BAABD]">
                    1000m² · {SCENARIO_CATALOG[controls.activeScenarioId]?.obstaclesCount || 48} Obstacles
                  </span>
                </div>
              </div>

              {/* Execution State */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">EXECUTION STATE</span>
                  <span className="font-mono text-[9px] text-[#51dea3] flex items-center gap-1 font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#51dea3] animate-pulse"></span>
                    20.0 Hz
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  <button
                    onClick={() => onUpdateControls({ isRunning: !controls.isRunning })}
                    className={`py-1 rounded font-mono text-[10px] font-bold tracking-wider transition-colors flex items-center justify-center gap-1 ${
                      controls.isRunning
                        ? 'bg-[#101925] border border-[#F5B84B] text-[#F5B84B] hover:bg-[#F5B84B]/10'
                        : 'bg-[#51dea3] text-[#003824] hover:brightness-110'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[13px]">
                      {controls.isRunning ? 'pause' : 'play_arrow'}
                    </span>
                    {controls.isRunning ? 'PAUSE' : 'RESUME'}
                  </button>

                  <button
                    onClick={() => {
                      onUpdateControls({ isRunning: false });
                      simulationEngine.isRunning = false;
                    }}
                    className="py-1 rounded font-mono text-[10px] font-bold tracking-wider bg-[#101925] border border-[#F06B72]/60 text-[#F06B72] hover:bg-[#F06B72]/10 transition-colors flex items-center justify-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[13px]">stop</span>
                    HALT
                  </button>

                  <button
                    onClick={() => {
                      simulationEngine.initDrones(controls.targetDroneCount);
                      simulationEngine.clearAllFaults();
                    }}
                    className="py-1 rounded font-mono text-[10px] font-bold tracking-wider bg-[#101925] border border-[#2A384A] text-[#9BAABD] hover:text-[#EAF1F8] hover:border-[#8ad2ff]/40 transition-colors flex items-center justify-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[13px]">restart_alt</span>
                    RESET
                  </button>
                </div>

                {/* Time Dilation */}
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-[9px] text-[#9BAABD]">TIME DILATION</span>
                  <div className="flex items-center gap-1">
                    {[0.5, 1.0, 2.0, 5.0].map((rate) => (
                      <button
                        key={rate}
                        onClick={() => {
                          onUpdateControls({ timeDilation: rate });
                          simulationEngine.timeDilation = rate;
                        }}
                        className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-semibold transition-colors ${
                          controls.timeDilation === rate
                            ? 'bg-[#45b9f4] text-[#00344b]'
                            : 'bg-[#101925] border border-[#2A384A] text-[#9BAABD] hover:text-[#EAF1F8]'
                        }`}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Swarm Constraints & Sliders */}
              <div className="flex flex-col gap-1.5 pt-1 border-t border-[#2A384A]">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">DRONE COUNT</span>
                  <span className="font-mono text-[11px] text-[#8ad2ff] font-bold">
                    {controls.targetDroneCount} Agents
                  </span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="128"
                  step="2"
                  value={controls.targetDroneCount}
                  onChange={(e) => {
                    const count = parseInt(e.target.value);
                    onUpdateControls({ targetDroneCount: count });
                    simulationEngine.initDrones(count);
                  }}
                  className="w-full accent-[#8ad2ff] bg-[#101925] h-1.5 rounded cursor-pointer"
                />
                <div className="flex justify-between font-mono text-[8px] text-[#9BAABD]">
                  <span>MIN: 10</span>
                  <span>MAX: 250</span>
                </div>
              </div>

              {/* Target Topology */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">TARGET TOPOLOGY</span>
                  <span className="font-mono text-[9px] text-[#51dea3] font-semibold">Δ 15.0m</span>
                </div>
                <select
                  value={controls.topology}
                  onChange={(e) => {
                    const top = e.target.value as FormationTopology;
                    onUpdateControls({ topology: top });
                    simulationEngine.setTopology(top);
                  }}
                  className="w-full bg-[#101925] border border-[#2A384A] rounded px-2 py-1 font-mono text-[11px] text-[#EAF1F8] focus:outline-none focus:border-[#51dea3]"
                >
                  <option value="Hexagonal Lattice">Hexagonal Lattice</option>
                  <option value="Linear Perimeter">Linear Perimeter</option>
                  <option value="Concentric Vortex">Concentric Vortex</option>
                  <option value="Column Tactical">Column Tactical</option>
                </select>
              </div>

              {/* Dynamic Kinematic Limits */}
              <div className="grid grid-cols-2 gap-1.5 pt-1 font-mono text-[9px]">
                <div className="p-1.5 bg-[#101925] rounded border border-[#2A384A]">
                  <span className="text-[#9BAABD] block">COMM RADIUS</span>
                  <span className="text-[#8ad2ff] font-bold text-[11px]">60.0 m</span>
                </div>
                <div className="p-1.5 bg-[#101925] rounded border border-[#2A384A]">
                  <span className="text-[#9BAABD] block">MAX VELOCITY</span>
                  <span className="text-[#51dea3] font-bold text-[11px]">25.0 m/s</span>
                </div>
                <div className="p-1.5 bg-[#101925] rounded border border-[#2A384A]">
                  <span className="text-[#9BAABD] block">AVOID BUFFER</span>
                  <span className="text-[#F5B84B] font-bold text-[11px]">4.8 m</span>
                </div>
                <div className="p-1.5 bg-[#101925] rounded border border-[#2A384A]">
                  <span className="text-[#9BAABD] block">SUB-STEPS</span>
                  <span className="text-[#EAF1F8] font-bold text-[11px]">4 / tick</span>
                </div>
              </div>

              <div className="p-1.5 bg-[#1a2028] rounded border border-[#2A384A] flex items-center gap-1.5 font-mono text-[9px] text-[#9BAABD]">
                <span className="material-symbols-outlined text-[13px] text-[#51dea3]">verified</span>
                <span>C++ RK4 INTEGRATOR: Deterministic twin sync @ 50ms</span>
              </div>
            </div>
          )}

          {/* Center Top Camera Toolbar (Unified, non-overlapping) */}
          <div className="pointer-events-auto flex items-center gap-1 bg-[#151F2D]/90 backdrop-blur-md px-2.5 py-1 rounded border border-[#2A384A] font-mono text-[10px] text-[#9BAABD] shadow-lg">
            <span className="text-[10px] text-[#9BAABD] font-bold flex items-center gap-1 pr-1 border-r border-[#2A384A]">
              <span className="material-symbols-outlined text-[13px] text-[#8ad2ff]">videocam</span>
              <span className="hidden lg:inline">CAM</span>
            </span>

            <button
              onClick={() => onUpdateControls({ cameraMode: 'FREE_VIEW' })}
              className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                controls.cameraMode === 'FREE_VIEW' || controls.cameraMode === 'ORBIT_FREE' ? 'bg-[#1B2838] text-[#51dea3] font-bold' : 'hover:text-[#EAF1F8]'
              }`}
              title="Free View OrbitControls Mode (Drag to Orbit, Right-Click to Pan, Wheel to Zoom, WASD to Fly)"
            >
              FREE
            </button>
            <button
              onClick={() => onUpdateControls({ cameraMode: 'FOLLOW_LEADER' })}
              className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                controls.cameraMode === 'FOLLOW_LEADER' ? 'bg-[#1B2838] text-[#51dea3] font-bold' : 'hover:text-[#EAF1F8]'
              }`}
              title="Follow Leader Drone"
            >
              LDR #{String(metrics.currentLeaderId).padStart(2, '0')}
            </button>
            <button
              onClick={() => onUpdateControls({ cameraMode: 'FOLLOW_SELECTED' })}
              className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                controls.cameraMode === 'FOLLOW_SELECTED' ? 'bg-[#1B2838] text-[#8ad2ff] font-bold' : 'hover:text-[#EAF1F8]'
              }`}
              title="Follow Selected Drone"
            >
              SEL #{selectedDrone ? String(selectedDrone.id).padStart(2, '0') : '17'}
            </button>
            <button
              onClick={() => onUpdateControls({ cameraMode: 'TOP_DOWN' })}
              className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                controls.cameraMode === 'TOP_DOWN' ? 'bg-[#1B2838] text-[#8ad2ff] font-bold' : 'hover:text-[#EAF1F8]'
              }`}
              title="Top-Down Orthogonal View"
            >
              TOP-DOWN
            </button>
            <button
              onClick={() => onUpdateControls({ cameraMode: 'SIDE_PROFILE' })}
              className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                controls.cameraMode === 'SIDE_PROFILE' ? 'bg-[#1B2838] text-[#F5B84B] font-bold' : 'hover:text-[#EAF1F8]'
              }`}
              title="Side Profile View"
            >
              PROFILE
            </button>
            <button
              onClick={() => onUpdateControls({ cameraMode: 'ISOMETRIC' })}
              className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                controls.cameraMode === 'ISOMETRIC' ? 'bg-[#1B2838] text-[#d2c1ff] font-bold' : 'hover:text-[#EAF1F8]'
              }`}
              title="Isometric 45° Bird's Eye Tactical View"
            >
              ISO
            </button>

            <div className="h-4 w-px bg-[#2A384A] mx-0.5"></div>

            <button
              onClick={() => onUpdateControls({ showLinks: !controls.showLinks })}
              className={`px-2 py-0.5 rounded transition-colors flex items-center gap-1 cursor-pointer ${
                controls.showLinks ? 'bg-[#51dea3]/20 text-[#51dea3] font-bold' : 'text-[#9BAABD]'
              }`}
            >
              LINKS: {controls.showLinks ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => onUpdateControls({ showTrails: !controls.showTrails })}
              className={`px-2 py-0.5 rounded transition-colors flex items-center gap-1 cursor-pointer ${
                controls.showTrails ? 'bg-[#8ad2ff]/20 text-[#8ad2ff] font-bold' : 'text-[#9BAABD]'
              }`}
            >
              TRAILS: {controls.showTrails ? 'ON' : 'OFF'}
            </button>

            <div className="h-4 w-px bg-[#2A384A] mx-0.5"></div>

            <button
              onClick={() => setIsZenMode(true)}
              className="px-2 py-0.5 rounded bg-[#101925] hover:bg-[#1B2838] text-[#8ad2ff] hover:text-white font-bold transition-all flex items-center gap-1 cursor-pointer"
              title="Hide all UI overlays for full unobstructed 3D view (Shortcut: 'H')"
            >
              <span className="material-symbols-outlined text-[13px]">visibility_off</span>
              <span>ZEN VIEW</span>
            </button>
          </div>

          {/* Right Swarm Telemetry & Inspector Dock (Collapsible) */}
          {isRightDockCollapsed ? (
            <button
              onClick={() => setIsRightDockCollapsed(false)}
              className="pointer-events-auto bg-[#151F2D]/95 hover:bg-[#1C2C3F] border border-[#2A384A] hover:border-[#51dea3] rounded-lg px-2.5 py-2 font-mono text-xs text-[#51dea3] shadow-xl flex items-center gap-2 transition-all cursor-pointer"
              title="Expand Swarm Telemetry & Inspector Dock"
            >
              <span className="material-symbols-outlined text-[14px] text-[#9BAABD]">chevron_left</span>
              <span className="material-symbols-outlined text-[16px]">monitoring</span>
              <span className="font-bold text-[11px] hidden sm:inline">TELEMETRY</span>
            </button>
          ) : (
            <div className="pointer-events-auto w-[330px] bg-[#151F2D]/95 backdrop-blur-md rounded border border-[#2A384A] p-3 flex flex-col gap-2.5 shadow-xl max-h-[calc(100vh-140px)] overflow-y-auto">
              {/* Swarm Health Snapshot */}
              <div className="flex items-center justify-between pb-1.5 border-b border-[#2A384A]">
                <span className="font-mono text-[11px] font-bold text-[#EAF1F8] tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-[#51dea3]">health_and_safety</span>
                  SWARM HEALTH SNAPSHOT
                </span>
                <div className="flex items-center gap-1">
                  <span className="font-mono text-[9px] text-[#51dea3] bg-[#51dea3]/10 px-1.5 py-0.5 rounded font-bold">
                    ALL NOMINAL
                  </span>
                  <button
                    onClick={() => setIsRightDockCollapsed(true)}
                    className="p-0.5 rounded text-[#9BAABD] hover:text-white hover:bg-[#2A384A] transition-colors cursor-pointer"
                    title="Collapse Telemetry Dock"
                  >
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                  </button>
                </div>
              </div>

          <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A] flex flex-col">
              <span className="text-[#9BAABD] text-[9px]">ACTIVE AGENTS</span>
              <span className="text-[#51dea3] font-bold text-[16px] leading-tight">
                {metrics.activeCount} <span className="text-[#9BAABD] text-[11px]">/ {metrics.totalCount}</span>
              </span>
            </div>
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A] flex flex-col">
              <span className="text-[#9BAABD] text-[9px]">COLLISIONS</span>
              <span className="text-[#51dea3] font-bold text-[16px] leading-tight">
                0 <span className="text-[#9BAABD] text-[9px]">EVENT</span>
              </span>
            </div>
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A] flex flex-col">
              <span className="text-[#9BAABD] text-[9px]">AVG BATTERY</span>
              <span className="text-[#8ad2ff] font-bold text-[16px] leading-tight">
                {metrics.avgBattery}%
              </span>
            </div>
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A] flex flex-col">
              <span className="text-[#9BAABD] text-[9px]">PACKET LOSS</span>
              <span className="text-[#51dea3] font-bold text-[16px] leading-tight">
                {metrics.packetLossRate}%
              </span>
            </div>
          </div>

          {/* Elected Swarm Leader Card */}
          <div className="p-2 bg-[#101925] rounded border border-[#51dea3]/40 flex flex-col gap-1 font-mono text-[10px]">
            <div className="flex items-center justify-between">
              <span className="text-[#9BAABD] text-[9px]">ELECTED SWARM LEADER</span>
              <span className="text-[#51dea3] font-bold">
                DRONE #{String(metrics.currentLeaderId).padStart(2, '0')}
              </span>
            </div>
            <div className="flex items-center justify-between text-[9px] text-[#9BAABD]">
              <span>ELECTION RULE:</span>
              <span className="text-[#EAF1F8]">MIN_ID_DISTRIBUTED</span>
            </div>
            <div className="flex items-center justify-between text-[9px] text-[#9BAABD]">
              <span>BEACON INTERVAL:</span>
              <span className="text-[#51dea3]">50ms (20.0 Hz)</span>
            </div>
          </div>

          {/* Grid Coverage Ratio Circular Widget */}
          <div className="p-2 bg-[#101925] rounded border border-[#2A384A] flex items-center justify-between font-mono">
            <div className="flex flex-col">
              <span className="text-[#9BAABD] text-[9px] tracking-wider">GRID COVERAGE RATIO</span>
              <span className="text-[#8ad2ff] font-bold text-[18px] leading-tight">
                {metrics.coverageRatio}%
              </span>
              <span className="text-[#9BAABD] text-[9px]">
                {metrics.resolvedCells} / {metrics.totalCells} cells resolved
              </span>
            </div>

            {/* Circular Progress SVG */}
            <div className="relative w-12 h-12 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-[#2A384A]"
                  strokeWidth="3.5"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className="text-[#8ad2ff]"
                  strokeDasharray={`${metrics.coverageRatio}, 100`}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
              <span className="absolute font-mono text-[10px] text-[#8ad2ff] font-bold">
                {Math.round(metrics.coverageRatio)}%
              </span>
            </div>
          </div>

          {/* Selected Drone Inspection Panel */}
          {selectedDrone && (
            <div className="p-2.5 bg-[#101925] rounded border border-[#8ad2ff]/40 flex flex-col gap-1.5 font-mono text-[10px]">
              <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#8ad2ff] animate-pulse"></span>
                  <span className="text-[#8ad2ff] font-bold text-[12px]">
                    DRONE #{String(selectedDrone.id).padStart(2, '0')}
                  </span>
                </div>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#1a2028] text-[#9BAABD] uppercase">
                  {selectedDrone.role}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1 text-[9px]">
                <span className="text-[#9BAABD]">POSITION [X,Y,Z]:</span>
                <span className="text-[#EAF1F8] text-right font-medium">
                  {selectedDrone.position.x > 0 ? `+${selectedDrone.position.x.toFixed(1)}` : selectedDrone.position.x.toFixed(1)},{' '}
                  {selectedDrone.position.z.toFixed(1)}, {selectedDrone.position.y.toFixed(1)}m
                </span>

                <span className="text-[#9BAABD]">VELOCITY MAGNITUDE:</span>
                <span className="text-[#51dea3] text-right font-bold">
                  {selectedDrone.speed.toFixed(1)} m/s
                </span>

                <span className="text-[#9BAABD]">PEER LINKS (&lt;60m):</span>
                <span className="text-[#8ad2ff] text-right">
                  {selectedDrone.neighborsCount} Neighbors
                </span>

                <span className="text-[#9BAABD]">BATTERY SOC:</span>
                <span className={`text-right font-bold ${selectedDrone.battery < 30 ? 'text-[#F06B72]' : 'text-[#51dea3]'}`}>
                  {selectedDrone.battery.toFixed(1)}%
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  onClick={() => onUpdateControls({ cameraMode: 'FOLLOW_SELECTED' })}
                  className="py-1 rounded bg-[#1a2028] border border-[#8ad2ff]/50 text-[#8ad2ff] hover:bg-[#8ad2ff]/10 transition-colors font-bold text-[9px] flex items-center justify-center gap-1"
                >
                  <span className="material-symbols-outlined text-[13px]">center_focus_strong</span>
                  FOCUS 3D
                </button>
                <button
                  onClick={() => simulationEngine.injectSensorDegradation(selectedDrone.id, 2.5)}
                  className="py-1 rounded bg-[#101925] border border-[#F06B72]/50 text-[#F06B72] hover:bg-[#F06B72]/10 transition-colors font-bold text-[9px] flex items-center justify-center gap-1"
                >
                  <span className="material-symbols-outlined text-[13px]">bolt</span>
                  INJECT FAULT
                </button>
              </div>
            </div>
          )}

          {/* Event Audit Stream Snippet */}
          <div className="flex flex-col gap-1">
            <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">EVENT AUDIT STREAM</span>
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A] font-mono text-[9px] text-[#9BAABD] flex flex-col gap-1 max-h-[110px] overflow-y-auto">
              {simulationEngine.events.slice(0, 4).map((ev) => (
                <div key={ev.id} className="flex gap-1.5 leading-tight">
                  <span className={ev.severity === 'CRIT' ? 'text-[#F06B72]' : ev.severity === 'WARN' ? 'text-[#F5B84B]' : 'text-[#8ad2ff]'}>
                    [{ev.subsystem}]
                  </span>
                  <span className="text-[#EAF1F8] truncate">{ev.message}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      </div>
      )}

      {/* Bottom Mission Copilot Floating Dock (Collapsible) */}
      {!isZenMode && (
        <div className="w-full max-w-4xl mx-auto pointer-events-none flex flex-col items-center gap-2">
          {/* Active Proposal Card (if awaiting authorization and not copilot-collapsed) */}
          {proposal && proposal.status === 'AWAITING_AUTHORIZATION' && !isCopilotCollapsed && (
            <div className="w-full pointer-events-auto p-3 bg-[#151F2D]/95 backdrop-blur-md rounded border border-[#d2c1ff]/50 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded bg-[#d2c1ff]/15 border border-[#d2c1ff]/40 flex items-center justify-center flex-shrink-0 text-[#d2c1ff]">
                  <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[10px] text-[#d2c1ff] font-bold">
                      PROPOSAL #{proposal.requestId}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#F5B84B]/20 text-[#F5B84B] font-mono text-[9px] font-semibold border border-[#F5B84B]/40">
                      AWAITING AUTHORIZATION
                    </span>
                    <span className="font-mono text-[9px] text-[#9BAABD]">
                      TOOL: <strong className="text-[#8ad2ff]">{proposal.tool}</strong>
                    </span>
                  </div>
                  <p className="font-sans text-[12px] text-[#EAF1F8] mt-0.5 font-medium">
                    {proposal.summary}
                  </p>
                  <div className="flex items-center gap-2 mt-1 font-mono text-[9px] text-[#9BAABD]">
                    {proposal.auditChecks.map((check, i) => (
                      <span key={i} className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[12px] text-[#51dea3]">check_circle</span>
                        {check}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={handleDiscardProposal}
                  className="px-3 py-1.5 rounded bg-[#101925] border border-[#2A384A] text-[#9BAABD] hover:text-[#EAF1F8] font-mono text-[10px] font-semibold transition-colors cursor-pointer"
                >
                  DISCARD
                </button>
                <button
                  onClick={handleApproveProposal}
                  className="px-3.5 py-1.5 rounded bg-[#00b17a] text-[#003824] hover:brightness-110 font-mono text-[10px] font-bold shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">done_all</span>
                  APPROVE & TRANSMIT
                </button>
              </div>
            </div>
          )}

          {/* Command Input Dock Bar (Collapsible) */}
          {isCopilotCollapsed ? (
            <div className="flex justify-center w-full pointer-events-none">
              <button
                onClick={() => setIsCopilotCollapsed(false)}
                className="pointer-events-auto bg-[#101925]/95 hover:bg-[#152335] border border-[#2A384A] hover:border-[#d2c1ff] rounded-t-lg px-4 py-1.5 font-mono text-xs text-[#d2c1ff] shadow-2xl flex items-center gap-2 transition-all cursor-pointer"
                title="Expand Gemini Mission Copilot"
              >
                <span className="material-symbols-outlined text-[16px]">psychology</span>
                <span className="font-bold">MISSION COPILOT</span>
                <span className="text-[#9BAABD] text-[10px] hidden sm:inline">• TOOL-USE ENGINE ONLINE</span>
                <span className="material-symbols-outlined text-[14px] text-[#9BAABD]">expand_less</span>
              </button>
            </div>
          ) : (
            <div className="w-full pointer-events-auto bg-[#101925]/95 backdrop-blur-md rounded border border-[#2A384A] p-2 flex flex-col gap-1.5 shadow-2xl">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5 font-mono text-[9px] text-[#d2c1ff]">
                  <span className="material-symbols-outlined text-[13px]">psychology</span>
                  <span>GEMINI FLASH MISSION COPILOT</span>
                  <span className="text-[#9BAABD]">• TOOL-USE ENGINE ONLINE</span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[9px] text-[#9BAABD]">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useThinking}
                      onChange={(e) => setUseThinking(e.target.checked)}
                      className="accent-[#d2c1ff]"
                    />
                    <span className={useThinking ? 'text-[#d2c1ff] font-semibold' : ''}>High Thinking (Argon)</span>
                  </label>
                  <span>DISPATCH LATENCY: 142ms</span>
                  <button
                    type="button"
                    onClick={() => setIsCopilotCollapsed(true)}
                    className="p-0.5 rounded text-[#9BAABD] hover:text-white hover:bg-[#2A384A] transition-colors cursor-pointer ml-1"
                    title="Collapse Mission Copilot"
                  >
                    <span className="material-symbols-outlined text-[16px]">expand_more</span>
                  </button>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendPrompt();
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={cmdInput}
                    onChange={(e) => setCmdInput(e.target.value)}
                    placeholder="Instruct swarm: e.g. 'Deploy 16 reserve drones to North-Bravo', 'Tighten formation radius to 12m'..."
                    className="w-full bg-[#151F2D] border border-[#2A384A] px-3 py-1.5 rounded font-mono text-[12px] text-[#EAF1F8] placeholder-[#9BAABD]/60 focus:outline-none focus:border-[#d2c1ff]"
                  />
                  {isAiSubmitting && (
                    <div className="absolute right-3 top-2 flex items-center gap-1 text-[#d2c1ff] font-mono text-[10px]">
                      <span className="material-symbols-outlined text-[14px] animate-spin">sync</span>
                      <span>Synthesizing...</span>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isAiSubmitting || !cmdInput.trim()}
                  className="px-4 py-1.5 rounded bg-[#45b9f4] text-[#00344b] font-mono text-[11px] font-bold hover:brightness-110 active:scale-95 disabled:opacity-50 transition-all flex items-center gap-1 cursor-pointer"
                >
                  <span>SEND</span>
                  <span className="material-symbols-outlined text-[14px]">send</span>
                </button>
              </form>

              {/* Quick Ops Chips */}
              <div className="flex items-center gap-1.5 font-mono text-[9px] text-[#9BAABD] overflow-x-auto pt-0.5">
                <span className="text-[#9BAABD] font-semibold flex-shrink-0">QUICK OPS:</span>
                {[
                  'Tighten formation radius to 10m',
                  'Deploy 16 reserve agents',
                  'Simulate 15% Packet Loss',
                  'Trigger Leader Re-election',
                  'Switch to Mountain Valley'
                ].map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => handleSendPrompt(op)}
                    className="px-2 py-0.5 rounded bg-[#151F2D] border border-[#2A384A] text-[#9BAABD] hover:text-[#8ad2ff] hover:border-[#8ad2ff]/40 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    {op}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
