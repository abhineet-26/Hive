import React, { useState } from 'react';
import { SCENARIO_CATALOG } from '../../simulation/scenarios';
import { ScenarioConfig } from '../../types/simulation';

interface ScenariosViewProps {
  currentScenario: ScenarioConfig;
  onSelectScenario: (scenario: ScenarioConfig) => void;
  onSpawnSwarm: (count: number) => void;
  droneCount: number;
}

export const ScenariosView: React.FC<ScenariosViewProps> = ({
  currentScenario,
  onSelectScenario,
  onSpawnSwarm,
  droneCount,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(currentScenario.id);
  const [customDroneCount, setCustomDroneCount] = useState<number>(droneCount);

  const activeScenario = SCENARIO_CATALOG[selectedPresetId] || currentScenario;

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B131E] p-6 space-y-6 text-[#E0E8F0]">
      {/* Header bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#2A384A] gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[#8ad2ff] text-2xl">map</span>
            <h1 className="text-xl font-bold font-mono tracking-tight text-white uppercase">
              Operational Scenarios & Proving Grounds
            </h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#8ad2ff]/10 text-[#8ad2ff] border border-[#8ad2ff]/30">
              5 ARCHETYPES
            </span>
          </div>
          <p className="text-xs font-mono text-[#9BAABD] mt-1">
            Deploy heterogeneous 3D environments, obstacle hulls, atmospheric turbulence & RF occlusion profiles.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => onSelectScenario(activeScenario)}
            className="flex items-center gap-2 px-4 py-2 bg-[#51dea3] hover:bg-[#43bd8a] text-[#0B131E] text-xs font-mono font-bold uppercase rounded shadow-lg shadow-[#51dea3]/10 transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm font-bold">check_circle</span>
            Load Scenario Into World
          </button>
        </div>
      </div>

      {/* Grid of Scenarios */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Object.values(SCENARIO_CATALOG).map((scen) => {
          const isCurrent = currentScenario.id === scen.id;
          const isSelected = selectedPresetId === scen.id;

          return (
            <div
              key={scen.id}
              onClick={() => setSelectedPresetId(scen.id)}
              className={`rounded-lg border p-4 cursor-pointer transition-all flex flex-col justify-between ${
                isSelected
                  ? 'bg-[#152335] border-[#8ad2ff] shadow-lg shadow-[#8ad2ff]/10'
                  : 'bg-[#101925] border-[#2A384A] hover:border-[#3d516b]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-xs font-bold text-[#8ad2ff] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#8ad2ff]"></span>
                    {scen.code}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#1C2C3F] text-[#9BAABD] border border-[#2A384A]">
                      {scen.difficulty}
                    </span>
                    {isCurrent && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#51dea3]/20 text-[#51dea3] border border-[#51dea3]/40">
                        ACTIVE
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="font-bold text-sm text-white mb-1.5">{scen.name}</h3>
                <p className="text-xs text-[#9BAABD] leading-relaxed line-clamp-2 mb-3">
                  {scen.description}
                </p>
              </div>

              <div className="pt-3 border-t border-[#2A384A]/60 grid grid-cols-3 gap-2 text-[10px] font-mono">
                <div>
                  <span className="text-[#64748B] block">OBSTACLES</span>
                  <span className="text-white font-bold">{scen.obstaclesCount} HULLS</span>
                </div>
                <div>
                  <span className="text-[#64748B] block">TERRAIN</span>
                  <span className="text-[#51dea3] font-bold uppercase">{scen.terrainType}</span>
                </div>
                <div>
                  <span className="text-[#64748B] block">RF NOISE</span>
                  <span className="text-[#F5B84B] font-bold">{scen.rfQuality}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Scenario Detailed Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
        {/* Left Column: Spec Sheet */}
        <div className="lg:col-span-2 bg-[#101925] border border-[#2A384A] rounded-lg p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-[#2A384A] pb-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#8ad2ff]">analytics</span>
              <h2 className="text-sm font-bold font-mono text-white uppercase tracking-wider">
                {activeScenario.name} — Technical Specification
              </h2>
            </div>
            <span className="text-xs font-mono text-[#51dea3]">SEED: 0x4F79A</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono">
            <div className="bg-[#152335] p-3 rounded border border-[#2A384A]">
              <span className="text-[#9BAABD] block text-[10px]">BOUNDS (X × Y × Z)</span>
              <span className="text-white font-bold text-sm">
                {activeScenario.bounds.x} × {activeScenario.bounds.y} × {activeScenario.bounds.z}m
              </span>
            </div>
            <div className="bg-[#152335] p-3 rounded border border-[#2A384A]">
              <span className="text-[#9BAABD] block text-[10px]">AVG WIND SPEED</span>
              <span className="text-[#F5B84B] font-bold text-sm">
                {activeScenario.windSpeed} m/s @ {activeScenario.windBearing}°
              </span>
            </div>
            <div className="bg-[#152335] p-3 rounded border border-[#2A384A]">
              <span className="text-[#9BAABD] block text-[10px]">FOG / OPTICAL EXTINCTION</span>
              <span className="text-white font-bold text-sm">
                {(activeScenario.fogDensity * 1000).toFixed(1)} km⁻¹
              </span>
            </div>
            <div className="bg-[#152335] p-3 rounded border border-[#2A384A]">
              <span className="text-[#9BAABD] block text-[10px]">SOLAR AMBIENT LUX</span>
              <span className="text-[#51dea3] font-bold text-sm">
                {activeScenario.ambientLux.toLocaleString()} lx
              </span>
            </div>
          </div>

          {/* Mission Objectives */}
          <div className="space-y-3">
            <h4 className="text-xs font-mono uppercase text-[#8ad2ff] font-bold tracking-wider">
              Autonomy Benchmarks & Primary Objectives
            </h4>
            <div className="space-y-2">
              <div className="flex items-start gap-3 p-3 bg-[#152335] rounded border border-[#2A384A]">
                <span className="material-symbols-outlined text-[#51dea3] text-base mt-0.5">verified</span>
                <div>
                  <span className="text-xs font-mono font-bold text-white block">
                    Primary: Volumetric Spatial Coverage ≥ 92.0%
                  </span>
                  <span className="text-[11px] text-[#9BAABD]">
                    Swarm must disperse across designated spatial octants without losing ad-hoc mesh connectivity.
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 bg-[#152335] rounded border border-[#2A384A]">
                <span className="material-symbols-outlined text-[#8ad2ff] text-base mt-0.5">radar</span>
                <div>
                  <span className="text-xs font-mono font-bold text-white block">
                    Secondary: Dynamic Obstacle Separation Margin ≥ 4.0m
                  </span>
                  <span className="text-[11px] text-[#9BAABD]">
                    Enforce RK4 repulsive potential vector fields against all {activeScenario.obstaclesCount} collision hulls.
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 bg-[#152335] rounded border border-[#2A384A]">
                <span className="material-symbols-outlined text-[#F06B72] text-base mt-0.5">crisis_alert</span>
                <div>
                  <span className="text-xs font-mono font-bold text-white block">
                    Tertiary: Autonomous Raft Leader Failover &lt; 250ms
                  </span>
                  <span className="text-[11px] text-[#9BAABD]">
                    Tolerate simulated chassis power cut and preserve follower cohesion via decentralized lowest-ID election.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Fleet Dispatch & Swarm Sizing */}
        <div className="bg-[#101925] border border-[#2A384A] rounded-lg p-5 space-y-5">
          <div className="flex items-center gap-2 border-b border-[#2A384A] pb-3">
            <span className="material-symbols-outlined text-[#51dea3]">flight_takeoff</span>
            <h2 className="text-sm font-bold font-mono text-white uppercase tracking-wider">
              Fleet Sizing & Injection
            </h2>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs font-mono mb-2">
                <span className="text-[#9BAABD]">AIRBORNE DRONES COUNT</span>
                <span className="text-[#8ad2ff] font-bold">{customDroneCount} UNITS</span>
              </div>
              <input
                type="range"
                min="4"
                max="64"
                step="4"
                value={customDroneCount}
                onChange={(e) => setCustomDroneCount(Number(e.target.value))}
                className="w-full accent-[#51dea3] bg-[#1C2C3F] rounded h-1.5 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-[#64748B] mt-1">
                <span>4 (Minimal)</span>
                <span>16 (Standard)</span>
                <span>32 (Dense)</span>
                <span>64 (Swarm Peak)</span>
              </div>
            </div>

            {/* Quick Sizing Buttons */}
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <button
                onClick={() => {
                  setCustomDroneCount(8);
                  onSpawnSwarm(8);
                }}
                className="p-2.5 bg-[#152335] hover:bg-[#1C2C3F] border border-[#2A384A] rounded text-left transition-colors cursor-pointer"
              >
                <span className="text-[#8ad2ff] font-bold block">8 Units</span>
                <span className="text-[10px] text-[#9BAABD]">Recon Patrol</span>
              </button>
              <button
                onClick={() => {
                  setCustomDroneCount(16);
                  onSpawnSwarm(16);
                }}
                className="p-2.5 bg-[#152335] hover:bg-[#1C2C3F] border border-[#2A384A] rounded text-left transition-colors cursor-pointer"
              >
                <span className="text-[#51dea3] font-bold block">16 Units</span>
                <span className="text-[10px] text-[#9BAABD]">Standard Mesh</span>
              </button>
              <button
                onClick={() => {
                  setCustomDroneCount(32);
                  onSpawnSwarm(32);
                }}
                className="p-2.5 bg-[#152335] hover:bg-[#1C2C3F] border border-[#2A384A] rounded text-left transition-colors cursor-pointer"
              >
                <span className="text-[#F5B84B] font-bold block">32 Units</span>
                <span className="text-[10px] text-[#9BAABD]">Heavy Grid</span>
              </button>
              <button
                onClick={() => {
                  setCustomDroneCount(48);
                  onSpawnSwarm(48);
                }}
                className="p-2.5 bg-[#152335] hover:bg-[#1C2C3F] border border-[#2A384A] rounded text-left transition-colors cursor-pointer"
              >
                <span className="text-[#F06B72] font-bold block">48 Units</span>
                <span className="text-[10px] text-[#9BAABD]">Stress Test</span>
              </button>
            </div>

            <button
              onClick={() => onSpawnSwarm(customDroneCount)}
              className="w-full py-2.5 bg-[#8ad2ff] hover:bg-[#72c3f8] text-[#0B131E] text-xs font-mono font-bold uppercase rounded transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md"
            >
              <span className="material-symbols-outlined text-sm font-bold">restart_alt</span>
              Apply Sizing & Re-Spawn Fleet
            </button>
          </div>

          <div className="p-3 bg-[#152335] rounded border border-[#2A384A] text-xs font-mono space-y-1.5">
            <div className="flex justify-between text-[#9BAABD]">
              <span>C++ PHYSICS RATE:</span>
              <span className="text-white">60 Hz FIXED RK4</span>
            </div>
            <div className="flex justify-between text-[#9BAABD]">
              <span>FLOCKING RADIUS:</span>
              <span className="text-white">45.0 METERS</span>
            </div>
            <div className="flex justify-between text-[#9BAABD]">
              <span>GEOFENCE ENVELOPE:</span>
              <span className="text-[#51dea3]">ACTIVE (HARD-WALL)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
