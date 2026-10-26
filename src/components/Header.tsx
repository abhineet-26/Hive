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
}

export const Header: React.FC<HeaderProps> = ({
  metrics,
  controls,
  simTimeFormatted,
  activeScenarioName,
  llmModelName,
  onToggleView,
  onOpenSettings,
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
              AUTONOMOUS SWARM DIGITAL TWIN v1.4-RC2
            </span>
          </div>
        </div>

        <div className="h-6 w-px bg-[#2A384A]"></div>

        <div className="flex items-center gap-2 bg-[#151F2D] px-3 py-1 rounded border border-[#2A384A]">
          <span className="font-mono text-[10px] text-[#9BAABD] tracking-wider font-semibold">MISSION</span>
          <span className="font-mono text-[11px] text-[#8ad2ff] font-medium truncate max-w-[200px]">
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

      {/* Central Telemetry KPIs */}
      <div className="hidden xl:flex items-center gap-3 flex-shrink-0">
        <div className="flex items-center gap-3 bg-[#151F2D] px-3 py-1 rounded border border-[#2A384A]">
          <div className="flex flex-col">
            <span className="font-mono text-[10px] text-[#9BAABD] tracking-wider">SIM TICK</span>
            <span className="font-mono text-[11px] text-[#EAF1F8] font-medium">
              {simTimeFormatted} <span className="text-[#9BAABD]">({metrics.activeCount})</span>
            </span>
          </div>

          <div className="h-5 w-px bg-[#2A384A]"></div>

          <div className="flex flex-col">
            <span className="font-mono text-[10px] text-[#9BAABD] tracking-wider">AIRBORNE</span>
            <span className="font-mono text-[11px] text-[#51dea3] font-semibold">
              {metrics.activeCount} / {metrics.totalCount}
            </span>
          </div>

          <div className="h-5 w-px bg-[#2A384A]"></div>

          <div className="flex flex-col">
            <span className="font-mono text-[10px] text-[#9BAABD] tracking-wider">COVERAGE</span>
            <span className="font-mono text-[11px] text-[#8ad2ff] font-medium">
              {metrics.coverageRatio}%
            </span>
          </div>

          <div className="h-5 w-px bg-[#2A384A]"></div>

          <div className="flex flex-col">
            <span className="font-mono text-[10px] text-[#9BAABD] tracking-wider">COLLISIONS</span>
            <span className="font-mono text-[11px] text-[#51dea3] font-medium">
              {metrics.collisionCount}
            </span>
          </div>
        </div>

        {/* Bridge & LLM Engine Heartbeat */}
        <div className="flex items-center gap-3 bg-[#151F2D] px-3 py-1 rounded border border-[#2A384A]">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#51dea3]"></span>
            <span className="font-mono text-[10px] text-[#9BAABD] tracking-wider">C++ BRIDGE</span>
            <span className="font-mono text-[11px] text-[#EAF1F8]">9002/ws · 18ms</span>
          </div>

          <div className="h-4 w-px bg-[#2A384A]"></div>

          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#d2c1ff] animate-pulse"></span>
            <span className="font-mono text-[10px] text-[#d2c1ff] tracking-wider">LLM</span>
            <span className="font-mono text-[11px] text-[#d2c1ff] font-medium uppercase">
              {llmModelName}
            </span>
          </div>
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
