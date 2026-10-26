import React from 'react';
import { SwarmMetrics, SimulationControlState } from '../types/simulation';

interface HeaderProps {
  metrics: SwarmMetrics;
  controls: SimulationControlState;
  simTimeFormatted: string;
  activeScenarioName: string;
  llmModelName: string;
  onToggleView: (view: '3D WORLD' | 'SPLIT' | 'TACTICAL') => void;
  onOpenSettings: () => void;
  onUpdateControls?: (updates: Partial<SimulationControlState>) => void;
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
}) => {
  return (
    <header className="fixed top-0 left-0 right-0 h-14 bg-[#101925]/95 backdrop-blur-md z-50 flex items-center justify-between px-5 border-b border-[#2A384A] shadow-[0_4px_20px_rgba(0,0,0,0.5)] select-none">
      {/* Brand & Mission Status */}
      <div className="flex items-center gap-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          {/* Stylized Hex Drone Swarm Logo */}
          <div className="w-8 h-8 rounded bg-gradient-to-br from-[#45b9f4] to-[#51dea3] p-0.5 flex items-center justify-center shadow-sm">
            <div className="w-full h-full bg-[#101925] rounded flex items-center justify-center">
              <span className="material-symbols-outlined text-[19px] text-[#8ad2ff]">hub</span>
            </div>
          </div>
          <div className="flex flex-col">
            <span className="font-sans font-semibold text-[14px] text-[#EAF1F8] tracking-wider flex items-center gap-1.5 leading-tight">
              HIVE
              <span className="px-1.5 py-0.5 rounded bg-[#1a2028] text-[#8ad2ff] font-mono text-[10px] tracking-wider font-bold">
                SIM
              </span>
            </span>
            <span className="font-mono text-[9px] text-[#9BAABD] tracking-widest uppercase">
              AUTONOMOUS SWARM DIGITAL TWIN v1.4
            </span>
          </div>
        </div>

        <div className="h-6 w-px bg-[#2A384A]"></div>

        <div className="flex items-center gap-2 bg-[#151F2D] px-3 py-1 rounded border border-[#2A384A]">
          <span className="font-mono text-[10px] text-[#9BAABD] tracking-wider font-semibold">MISSION</span>
          <span className="font-mono text-[11px] text-[#8ad2ff] font-medium truncate max-w-[170px]">
            {activeScenarioName}
          </span>
        </div>

        <div className={`flex items-center gap-1.5 px-3 py-1 rounded border ${controls.isRunning ? 'bg-[#00b17a]/15 border-[#51dea3]' : 'bg-[#F5B84B]/15 border-[#F5B84B]'}`}>
          <span className={`w-2 h-2 rounded-full ${controls.isRunning ? 'bg-[#51dea3] animate-pulse' : 'bg-[#F5B84B]'}`}></span>
          <span className={`font-mono text-[10px] font-bold tracking-wider ${controls.isRunning ? 'text-[#51dea3]' : 'text-[#F5B84B]'}`}>
            {controls.isRunning ? 'RUNNING' : 'PAUSED'}
          </span>
        </div>
      </div>

      {/* Central Proximity Sensor & Collision Radar Hub (Placed prominently in header, clean & non-overlapping) */}
      <div className="hidden md:flex items-center gap-2 flex-shrink-0">
        <div className="bg-[#151F2D] px-3.5 py-1.5 rounded-lg border border-[#2A384A] flex items-center gap-3 font-mono text-[11px] shadow-sm">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              (metrics.nearMissesCount || 0) > 0 ? 'bg-[#F06B72] animate-ping' : 'bg-[#51dea3]'
            }`}
          ></span>
          <div className="flex items-center gap-1.5">
            <span className="text-[#9BAABD] font-bold tracking-wider">PROXIMITY RADAR:</span>
            <span className="text-[#EAF1F8] font-bold">{controls.avoidBuffer || 4.8}m BUFFER</span>
          </div>
          <span className="text-[#2A384A]">|</span>
          <span className={(metrics.nearMissesCount || 0) > 0 ? 'text-[#F06B72] font-bold' : 'text-[#51dea3] font-semibold'}>
            {(metrics.nearMissesCount || 0) > 0 ? `${metrics.nearMissesCount} BUFFER CONFLICTS ACTIVE` : 'CLEAR AIRSPACE'}
          </span>
          {onUpdateControls && (
            <>
              <span className="text-[#2A384A]">|</span>
              <button
                onClick={() => onUpdateControls({ showProximitySpheres: controls.showProximitySpheres === false ? true : false })}
                className={`px-2.5 py-0.5 rounded text-[10px] font-mono font-bold transition-all border flex items-center gap-1 cursor-pointer ${
                  controls.showProximitySpheres !== false
                    ? 'bg-[#ef4444]/20 border-[#ef4444]/60 text-[#ef4444]'
                    : 'bg-[#101925] border-[#2A384A] text-[#9BAABD] hover:text-white'
                }`}
                title="Toggle Red Proximity Collision Spheres in 3D scene"
              >
                <span className="material-symbols-outlined text-[13px]">
                  {controls.showProximitySpheres !== false ? 'shield' : 'shield_with_heart'}
                </span>
                <span>SPHERES: {controls.showProximitySpheres !== false ? 'ON' : 'OFF'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* View Switcher & Operator Station */}
      <div className="flex items-center gap-3 flex-shrink-0">
        <div className="flex items-center bg-[#1a2028] rounded p-0.5 border border-[#2A384A]">
          {(['3D WORLD', 'SPLIT', 'TACTICAL'] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => onToggleView(mode)}
              className={`px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider rounded transition-colors ${
                controls.viewportView === mode
                  ? 'bg-[#1B2838] text-[#8ad2ff] shadow-sm'
                  : 'text-[#9BAABD] hover:text-[#EAF1F8]'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        <button
          onClick={onOpenSettings}
          className="p-1.5 rounded bg-[#151F2D] border border-[#2A384A] text-[#9BAABD] hover:text-[#EAF1F8] hover:border-[#8ad2ff]/50 transition-colors flex items-center justify-center"
          title="System Settings"
        >
          <span className="material-symbols-outlined text-[18px]">settings</span>
        </button>

        <div className="flex items-center gap-2 pl-1">
          <div className="hidden md:flex flex-col text-right">
            <span className="font-mono text-[10px] text-[#8ad2ff] font-semibold tracking-wider">SIM-LEAD-01</span>
            <span className="font-mono text-[9px] text-[#9BAABD]">STATION #4</span>
          </div>
          <div className="w-8 h-8 rounded-full bg-[#8ad2ff] flex items-center justify-center text-[#00344b] font-bold shadow-sm">
            <span className="material-symbols-outlined text-[18px]">person</span>
          </div>
        </div>
      </div>
    </header>
  );
};
