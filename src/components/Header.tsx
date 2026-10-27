import React, { useState } from 'react';
import { SwarmMetrics, SimulationControlState, CameraMode, FormationTopology } from '../types/simulation';

interface HeaderProps {
  metrics: SwarmMetrics;
  controls: SimulationControlState;
  simTimeFormatted: string;
  activeScenarioName: string;
  llmModelName: string;
  onToggleView: (view: '3D WORLD' | 'SPLIT' | 'TACTICAL') => void;
  onOpenSettings: () => void;
  onUpdateControls?: (updates: Partial<SimulationControlState>) => void;
  onSpawnDrones?: (count: number) => void;
}

export const Header: React.FC<HeaderProps> = ({
  metrics,
  controls,
  simTimeFormatted,
  activeScenarioName,
  llmModelName,
  onToggleView,
  onOpenSettings,
  onUpdateControls,
  onSpawnDrones,
}) => {
  // Collapsible Control Bar Drawer state
  const [isControlsDrawerOpen, setIsControlsDrawerOpen] = useState(false);

  const activeCamera = controls.cameraMode || 'FREE_VIEW';
  const conflictCount = metrics.nearMissesCount || 0;

  return (
    <header className="fixed top-0 left-0 right-0 z-50 select-none">
      {/* Primary Top Bar (Matching Image 2 & 3: Ultra-sleek tactical cockpit bar) */}
      <div className="h-14 bg-[#0a0d14]/90 backdrop-blur-xl border-b border-white/[0.08] px-4 flex items-center justify-between shadow-[0_4px_24px_rgba(0,0,0,0.6)]">
        {/* Brand & Active Mission */}
        <div className="flex items-center gap-3.5 flex-shrink-0">
          {/* DF Stylized Flight Glyph Logo (matching reference images) */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#ff7849] via-[#ea580c] to-[#22c55e] p-[1.5px] shadow-[0_0_12px_rgba(255,120,73,0.35)] flex items-center justify-center">
              <div className="w-full h-full bg-[#0a0d14] rounded-[7px] flex items-center justify-center">
                <span className="font-sans font-black italic tracking-tighter text-white text-[15px]">
                  DF
                </span>
              </div>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-sans font-extrabold text-[13px] text-white tracking-wider">
                  DF-OPS-UAS
                </span>
                <span className="px-1 py-0.2 rounded bg-[#22c55e]/15 border border-[#22c55e]/40 text-[#22c55e] font-mono text-[9px] font-bold tracking-widest">
                  LIVE
                </span>
              </div>
              <span className="font-mono text-[8.5px] text-[#94a3b8] tracking-widest uppercase mt-0.5">
                SWARM DIGITAL TWIN v2.4
              </span>
            </div>
          </div>

          <div className="h-5 w-px bg-white/10 hidden sm:block"></div>

          {/* Mission Tag */}
          <div className="hidden md:flex items-center gap-2 bg-[#121620]/80 px-2.5 py-1 rounded-md border border-white/[0.08]">
            <span className="font-mono text-[9.5px] text-[#94a3b8] font-bold">MISSION:</span>
            <span className="font-mono text-[10.5px] text-[#ff7849] font-semibold truncate max-w-[150px]">
              {activeScenarioName}
            </span>
          </div>

          {/* Aircraft Airborne Count - Clickable to open controls & deploy */}
          <button
            onClick={() => setIsControlsDrawerOpen((prev) => !prev)}
            className="hidden lg:flex items-center gap-1.5 bg-[#121620]/80 hover:bg-[#1a2233] px-2.5 py-1 rounded-md border border-white/[0.08] hover:border-[#22c55e]/50 cursor-pointer transition-all"
            title="Click to configure and deploy swarm fleet size"
          >
            <span className="w-2 h-2 rounded-full bg-[#22c55e] animate-pulse"></span>
            <span className="font-mono text-[9.5px] text-[#94a3b8] font-bold">AIRCRAFT:</span>
            <span className="font-mono text-[10.5px] text-[#f1f5f9] font-bold">
              {metrics.activeCount} <span className="text-[#64748b]">/ {metrics.totalCount}</span>
            </span>
            <span className="material-symbols-outlined text-[13px] text-[#22c55e] ml-0.5">instant_mix</span>
          </button>

          {/* Autopilot Status */}
          <div className="hidden xl:flex items-center gap-1.5 bg-[#22c55e]/10 px-2 py-1 rounded-md border border-[#22c55e]/30">
            <span className="material-symbols-outlined text-[13px] text-[#22c55e]">navigation</span>
            <span className="font-mono text-[9px] text-[#22c55e] font-bold tracking-wider">
              AUTOPILOT: {controls.isRunning ? 'ACTIVE' : 'STANDBY'}
            </span>
          </div>
        </div>

        {/* Central Dedicated Collapsible Control Hub Toggle (Refactored to prevent UI overlap) */}
        <div className="flex items-center gap-2">
          {/* Quick View Switcher Pills */}
          <div className="flex items-center bg-[#121620]/90 rounded-lg p-0.5 border border-white/[0.08] shadow-inner">
            {(['3D WORLD', 'SPLIT', 'TACTICAL'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => onToggleView(mode)}
                className={`px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider rounded-md transition-all cursor-pointer ${
                  controls.viewportView === mode
                    ? 'bg-[#ff7849] text-white shadow-[0_0_12px_rgba(255,120,73,0.4)]'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {mode === 'TACTICAL' ? '2D MAP' : mode}
              </button>
            ))}
          </div>

          {/* Collapsible Drawer Trigger Button */}
          <button
            onClick={() => setIsControlsDrawerOpen((prev) => !prev)}
            className={`px-3 py-1 rounded-lg border font-mono text-[10.5px] font-bold tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
              isControlsDrawerOpen
                ? 'bg-[#ff7849]/20 border-[#ff7849] text-[#ff7849] shadow-[0_0_12px_rgba(255,120,73,0.25)]'
                : 'bg-[#121620]/90 border-white/[0.12] text-[#e2e8f0] hover:border-[#ff7849]/60 hover:text-white'
            }`}
            title="Toggle Centralized Flight Controls & Viewpoints Tray"
          >
            <span className="material-symbols-outlined text-[15px] text-[#ff7849]">
              {isControlsDrawerOpen ? 'tune' : 'instant_mix'}
            </span>
            <span className="hidden sm:inline">CONTROLS</span>
            <span className="text-[9px] text-[#94a3b8] uppercase font-normal hidden md:inline">
              ({activeCamera.replace('_', ' ')})
            </span>
            <span className={`material-symbols-outlined text-[14px] transition-transform duration-300 ${isControlsDrawerOpen ? 'rotate-180' : ''}`}>
              expand_more
            </span>
          </button>

          {/* Quick Weather Switcher Pill (Clear / Rain / Fog) */}
          <div className="hidden lg:flex items-center bg-[#121620]/90 rounded-lg p-0.5 border border-white/[0.08] shadow-inner font-mono text-[10px]">
            <span className="text-[#64748b] px-2 font-bold uppercase text-[9px] flex items-center gap-1">
              <span className="material-symbols-outlined text-[13px] text-[#38bdf8]">partly_cloudy_day</span>
              ENV:
            </span>
            {(['clear', 'rainy', 'foggy'] as const).map((w) => {
              const isCurrent = (controls.weather || 'clear') === w;
              const icon = w === 'clear' ? 'wb_sunny' : w === 'rainy' ? 'rainy' : 'cloud';
              const label = w === 'clear' ? 'CLEAR' : w === 'rainy' ? 'RAIN' : 'FOG';
              return (
                <button
                  key={w}
                  onClick={() => onUpdateControls?.({ weather: w })}
                  className={`px-2 py-0.8 rounded font-semibold tracking-wider transition-all cursor-pointer flex items-center gap-1 ${
                    isCurrent
                      ? w === 'clear'
                        ? 'bg-[#f59e0b] text-white shadow-[0_0_10px_rgba(245,158,11,0.35)]'
                        : w === 'rainy'
                        ? 'bg-[#38bdf8] text-white shadow-[0_0_10px_rgba(56,189,248,0.35)]'
                        : 'bg-[#94a3b8] text-[#0f172a] shadow-[0_0_10px_rgba(148,163,184,0.35)]'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                  title={`Switch environment weather condition to ${label}`}
                >
                  <span className="material-symbols-outlined text-[12px]">{icon}</span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Header Status Bar (matching Image 2 & 3: Clock, Link, Bandwidth, Settings) */}
        <div className="flex items-center gap-3 flex-shrink-0">
          {/* Collision Proximity Radar Badge */}
          <div
            className={`hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono text-[10px] transition-all ${
              conflictCount > 0
                ? 'bg-[#ef4444]/20 border-[#ef4444] text-[#ef4444] animate-pulse'
                : 'bg-[#121620]/80 border-white/[0.08] text-[#22c55e]'
            }`}
            title="Active Airspace Separation & Obstacle Clearance Radar"
          >
            <span className={`w-2 h-2 rounded-full ${conflictCount > 0 ? 'bg-[#ef4444]' : 'bg-[#22c55e]'}`}></span>
            <span className="font-bold">
              {conflictCount > 0 ? `${conflictCount} CONFLICTS` : 'AIRSPACE CLEAR'}
            </span>
          </div>

          {/* UTC Clock */}
          <div className="hidden sm:flex flex-col text-right font-mono leading-none">
            <span className="text-[11px] text-[#f1f5f9] font-bold tracking-wider">
              {simTimeFormatted || '14:04:01'}
            </span>
            <span className="text-[8.5px] text-[#64748b] tracking-widest mt-0.5">UTC TIME</span>
          </div>

          <div className="h-5 w-px bg-white/10 hidden sm:block"></div>

          {/* Telemetry Stream Bandwidth */}
          <div className="hidden md:flex items-center gap-1.5 bg-[#121620]/80 px-2 py-1 rounded-md border border-white/[0.08] font-mono text-[10px]">
            <span className="material-symbols-outlined text-[13px] text-[#38bdf8]">sensors</span>
            <span className="text-[#38bdf8] font-bold">2.3 Gbps</span>
          </div>

          {/* Settings Button */}
          <button
            onClick={onOpenSettings}
            className="p-1.5 rounded-lg bg-[#121620]/80 border border-white/[0.08] text-[#94a3b8] hover:text-white hover:border-white/20 transition-all cursor-pointer flex items-center justify-center"
            title="System Configuration & Diagnostics"
          >
            <span className="material-symbols-outlined text-[17px]">settings</span>
          </button>

          {/* Pilot / Station Profile Avatar */}
          <div className="flex items-center gap-2 pl-0.5">
            <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#1e293b] to-[#334155] border border-white/20 flex items-center justify-center text-white font-bold shadow-sm">
              <span className="material-symbols-outlined text-[15px] text-[#38bdf8]">person</span>
            </div>
          </div>
        </div>
      </div>

      {/* Centralized Collapsible Controls Drawer (Dedicated container with smooth CSS transition to prevent overlap) */}
      <div
        className={`w-full bg-[#0d111a]/95 backdrop-blur-2xl border-b border-white/[0.08] shadow-[0_16px_40px_rgba(0,0,0,0.8)] overflow-hidden transition-all duration-300 ease-out ${
          isControlsDrawerOpen ? 'max-h-64 opacity-100 py-3 px-6' : 'max-h-0 opacity-0 py-0 px-6 border-b-0 pointer-events-none'
        }`}
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 font-mono text-[11px]">
          {/* Group 1: 3D Camera Viewpoints */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[9px] text-[#94a3b8] font-bold tracking-widest uppercase flex items-center gap-1">
              <span className="material-symbols-outlined text-[12px] text-[#ff7849]">videocam</span>
              CAMERA VIEWPOINT
            </span>
            <div className="flex items-center gap-1 bg-[#141824] p-1 rounded-lg border border-white/[0.08]">
              {[
                { id: 'FREE_VIEW', label: 'FREE ORBIT', icon: 'orbit' },
                { id: 'FOLLOW_LEADER', label: `LEADER #${String(metrics.currentLeaderId).padStart(2, '0')}`, icon: 'flight' },
                { id: 'FOLLOW_SELECTED', label: `SEL #${controls.selectedDroneId ? String(controls.selectedDroneId).padStart(2, '0') : '17'}`, icon: 'gps_fixed' },
                { id: 'TOP_DOWN', label: 'TOP-DOWN', icon: 'north' },
                { id: 'SIDE_PROFILE', label: 'PROFILE', icon: 'crop_landscape' },
                { id: 'ISOMETRIC', label: 'ISO 45°', icon: 'view_in_ar' },
              ].map((cam) => (
                <button
                  key={cam.id}
                  onClick={() => onUpdateControls?.({ cameraMode: cam.id as CameraMode })}
                  className={`px-2.5 py-1 rounded text-[10px] font-bold tracking-wide transition-all cursor-pointer flex items-center gap-1 ${
                    activeCamera === cam.id
                      ? 'bg-[#ff7849] text-white shadow-sm'
                      : 'text-[#94a3b8] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="material-symbols-outlined text-[12px]">{cam.icon}</span>
                  <span>{cam.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Group 2: Simulation Execution & Time Dilation */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[9px] text-[#94a3b8] font-bold tracking-widest uppercase flex items-center gap-1">
              <span className="material-symbols-outlined text-[12px] text-[#22c55e]">speed</span>
              SIM SPEED & EXECUTION
            </span>
            <div className="flex items-center gap-1 bg-[#141824] p-1 rounded-lg border border-white/[0.08]">
              <button
                onClick={() => onUpdateControls?.({ isRunning: !controls.isRunning })}
                className={`px-2.5 py-1 rounded text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  controls.isRunning
                    ? 'bg-[#22c55e]/20 text-[#22c55e] border border-[#22c55e]/40'
                    : 'bg-[#f59e0b]/20 text-[#f59e0b] border border-[#f59e0b]/40'
                }`}
              >
                <span className="material-symbols-outlined text-[12px]">
                  {controls.isRunning ? 'pause' : 'play_arrow'}
                </span>
                <span>{controls.isRunning ? 'RUNNING' : 'PAUSED'}</span>
              </button>

              <div className="h-4 w-px bg-white/10 mx-0.5"></div>

              {[0.5, 1.0, 2.0, 5.0].map((rate) => (
                <button
                  key={rate}
                  onClick={() => onUpdateControls?.({ timeDilation: rate })}
                  className={`px-2 py-0.8 rounded text-[10px] font-semibold transition-all cursor-pointer ${
                    controls.timeDilation === rate
                      ? 'bg-white/15 text-white font-bold'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>

          {/* Group 3: Visual Layer Toggles */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[9px] text-[#94a3b8] font-bold tracking-widest uppercase flex items-center gap-1">
              <span className="material-symbols-outlined text-[12px] text-[#38bdf8]">layers</span>
              TACTICAL OVERLAYS
            </span>
            <div className="flex items-center gap-1 bg-[#141824] p-1 rounded-lg border border-white/[0.08]">
              <button
                onClick={() => onUpdateControls?.({ showLinks: !controls.showLinks })}
                className={`px-2 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                  controls.showLinks ? 'bg-[#38bdf8]/20 text-[#38bdf8] border border-[#38bdf8]/40' : 'text-[#64748b]'
                }`}
              >
                LINKS: {controls.showLinks ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() => onUpdateControls?.({ showTrails: !controls.showTrails })}
                className={`px-2 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                  controls.showTrails ? 'bg-[#22c55e]/20 text-[#22c55e] border border-[#22c55e]/40' : 'text-[#64748b]'
                }`}
              >
                TRAILS: {controls.showTrails ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() => onUpdateControls?.({ showProximitySpheres: controls.showProximitySpheres === false ? true : false })}
                className={`px-2 py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                  controls.showProximitySpheres !== false ? 'bg-[#ef4444]/20 text-[#ef4444] border border-[#ef4444]/40' : 'text-[#64748b]'
                }`}
              >
                SPHERES: {controls.showProximitySpheres !== false ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Group: Dynamic Weather & Atmosphere */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[9px] text-[#94a3b8] font-bold tracking-widest uppercase flex items-center gap-1">
              <span className="material-symbols-outlined text-[12px] text-[#38bdf8]">cloud_sync</span>
              WEATHER & ATMOSPHERE
            </span>
            <div className="flex items-center gap-1 bg-[#141824] p-1 rounded-lg border border-white/[0.08]">
              {(['clear', 'rainy', 'foggy'] as const).map((w) => {
                const isSelected = (controls.weather || 'clear') === w;
                const icon = w === 'clear' ? 'wb_sunny' : w === 'rainy' ? 'rainy' : 'cloud';
                const label = w === 'clear' ? 'CLEAR SKY' : w === 'rainy' ? 'RAIN & WET' : 'FOGGY HAZE';
                return (
                  <button
                    key={w}
                    onClick={() => onUpdateControls?.({ weather: w })}
                    className={`px-2 py-1 rounded text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                      isSelected
                        ? w === 'clear'
                          ? 'bg-[#f59e0b]/25 text-[#f59e0b] border border-[#f59e0b]/60'
                          : w === 'rainy'
                          ? 'bg-[#38bdf8]/25 text-[#38bdf8] border border-[#38bdf8]/60'
                          : 'bg-[#94a3b8]/25 text-[#cbd5e1] border border-[#94a3b8]/60'
                        : 'text-[#64748b] hover:text-[#94a3b8]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[12px]">{icon}</span>
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Group 5: Fleet Sizing & Active Deployment */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[9px] text-[#94a3b8] font-bold tracking-widest uppercase flex items-center gap-1">
              <span className="material-symbols-outlined text-[12px] text-[#22c55e]">flight</span>
              DEPLOY FLEET ({controls.targetDroneCount || metrics.totalCount} UNITS)
            </span>
            <div className="flex items-center gap-1 bg-[#141824] p-1 rounded-lg border border-white/[0.08]">
              {[8, 16, 32, 64, 96, 128].map((count) => {
                const isCurrent = (controls.targetDroneCount || metrics.totalCount) === count;
                return (
                  <button
                    key={count}
                    onClick={() => onSpawnDrones?.(count)}
                    className={`px-2 py-0.8 rounded text-[10px] font-bold transition-all cursor-pointer ${
                      isCurrent
                        ? 'bg-[#22c55e] text-[#052e16] shadow-sm font-extrabold'
                        : 'text-[#94a3b8] hover:text-white hover:bg-white/5'
                    }`}
                    title={`Deploy ${count} autonomous drones`}
                  >
                    {count}
                  </button>
                );
              })}

              <div className="h-4 w-px bg-white/10 mx-0.5"></div>

              <button
                onClick={() => onSpawnDrones?.(Math.max(4, (controls.targetDroneCount || metrics.totalCount) - 4))}
                className="w-5 h-5 rounded bg-white/5 hover:bg-white/10 text-white flex items-center justify-center font-bold text-xs cursor-pointer"
                title="Decrease fleet by 4 drones"
              >
                -
              </button>
              <button
                onClick={() => onSpawnDrones?.(Math.min(128, (controls.targetDroneCount || metrics.totalCount) + 4))}
                className="w-5 h-5 rounded bg-white/5 hover:bg-white/10 text-white flex items-center justify-center font-bold text-xs cursor-pointer"
                title="Increase fleet by 4 drones"
              >
                +
              </button>
            </div>
          </div>

          {/* Group 4: Topology & Buffer Clearance */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[9px] text-[#94a3b8] font-bold tracking-widest uppercase flex items-center gap-1">
              <span className="material-symbols-outlined text-[12px] text-[#a855f7]">hub</span>
              TOPOLOGY & CLEARANCE
            </span>
            <div className="flex items-center gap-2 bg-[#141824] px-2.5 py-1 rounded-lg border border-white/[0.08]">
              <select
                value={controls.topology}
                onChange={(e) => onUpdateControls?.({ topology: e.target.value as FormationTopology })}
                className="bg-transparent text-white font-mono text-[10px] focus:outline-none cursor-pointer"
              >
                <option value="Hexagonal Lattice" className="bg-[#121620]">Hexagonal Lattice</option>
                <option value="Linear Perimeter" className="bg-[#121620]">Linear Perimeter</option>
                <option value="Concentric Vortex" className="bg-[#121620]">Concentric Vortex</option>
                <option value="Column Tactical" className="bg-[#121620]">Column Tactical</option>
              </select>

              <span className="text-white/20">|</span>

              <div className="flex items-center gap-1 text-[10px] text-[#94a3b8]">
                <span>BUFFER:</span>
                <span className="text-[#ff7849] font-bold">{controls.avoidBuffer || 4.8}m</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
