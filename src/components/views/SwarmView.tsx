import React, { useState } from 'react';
import { DroneState, SwarmMetrics } from '../../types/simulation';
import { simulationEngine } from '../../simulation/engine';

interface SwarmViewProps {
  metrics: SwarmMetrics;
  drones: DroneState[];
  selectedDrone: DroneState | null;
  onSelectDrone: (id: number) => void;
  onFocusDroneIn3D: (id: number) => void;
}

export const SwarmView: React.FC<SwarmViewProps> = ({
  metrics,
  drones,
  selectedDrone,
  onSelectDrone,
  onFocusDroneIn3D,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'LEADER' | 'FOLLOWER'>('ALL');
  const [stateFilter, setStateFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [sortBy, setSortBy] = useState<'id' | 'battery' | 'speed' | 'altitude'>('id');

  const filteredDrones = drones.filter((d) => {
    if (searchTerm) {
      const match = d.id.toString().includes(searchTerm.replace('#', ''));
      if (!match) return false;
    }
    if (roleFilter !== 'ALL' && d.role !== roleFilter) return false;
    if (stateFilter !== 'ALL' && d.state !== stateFilter) return false;
    return true;
  }).sort((a, b) => {
    if (sortBy === 'battery') return b.battery - a.battery;
    if (sortBy === 'speed') return b.speed - a.speed;
    if (sortBy === 'altitude') return b.altitude - a.altitude;
    return a.id - b.id;
  });

  const activeDrone = selectedDrone || drones[0] || null;

  return (
    <div className="flex flex-col w-full h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0e141c] text-[#EAF1F8] p-4 gap-3 select-none">
      {/* Sub-header Strip */}
      <div className="flex items-center justify-between pb-2 border-b border-[#2A384A] text-mono text-[11px] text-[#9BAABD]">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[13px] text-[#EAF1F8] font-bold">
            SWARM EXPLORER [ACTIVE MESH: {drones.length} NODES]
          </span>
          <span className="text-[#2A384A]">|</span>
          <span>SIMULATED TELEMETRY FEED · C++ BACKEND #9002</span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[10px]">
          <span className="text-[#51dea3] flex items-center gap-1 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#51dea3]"></span>
            GLOBAL SYNC LOCKED
          </span>
          <span>Δt = 0.04s</span>
          <span className="text-[#8ad2ff] bg-[#8ad2ff]/10 px-1.5 py-0.5 rounded">
            BUFFER {drones.length}/{drones.length} FLIGHT-READY
          </span>
        </div>
      </div>

      {/* Main 2-Column Split: Table on Left, Node Telemetry Radar on Right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-0">
        {/* Left Column: Explorer Filters & Table (8 cols) */}
        <div className="xl:col-span-8 flex flex-col gap-2.5 bg-[#151F2D] border border-[#2A384A] rounded p-3">
          {/* Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Filter ID (e.g. 17)..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-[#101925] border border-[#2A384A] rounded px-2.5 py-1 text-mono text-[11px] text-[#EAF1F8] placeholder-[#9BAABD]/60 focus:outline-none focus:border-[#8ad2ff] w-36"
                />
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-[#101925] border border-[#2A384A] rounded px-2 py-1 text-mono text-[11px] text-[#9BAABD] focus:outline-none"
              >
                <option value="id">SORT: ID (Ascending 01-64)</option>
                <option value="battery">SORT: Battery Level</option>
                <option value="speed">SORT: Velocity</option>
                <option value="altitude">SORT: Altitude</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex items-center bg-[#101925] rounded p-0.5 border border-[#2A384A]">
                <button
                  onClick={() => setViewMode('table')}
                  className={`px-2 py-1 font-mono text-[10px] rounded ${
                    viewMode === 'table' ? 'bg-[#1B2838] text-[#8ad2ff] font-bold' : 'text-[#9BAABD]'
                  }`}
                >
                  DENSE TABLE
                </button>
                <button
                  onClick={() => setViewMode('cards')}
                  className={`px-2 py-1 font-mono text-[10px] rounded ${
                    viewMode === 'cards' ? 'bg-[#1B2838] text-[#8ad2ff] font-bold' : 'text-[#9BAABD]'
                  }`}
                >
                  FLEET CARDS
                </button>
              </div>

              <button
                onClick={() => {
                  const data = JSON.stringify(drones, null, 2);
                  const blob = new Blob([data], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `hive_swarm_telemetry_${Date.now()}.json`;
                  a.click();
                }}
                className="px-2 py-1 bg-[#101925] border border-[#2A384A] hover:border-[#8ad2ff]/40 text-[#9BAABD] hover:text-[#EAF1F8] rounded font-mono text-[10px] flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[13px]">file_download</span>
                EXPORT JSON
              </button>
            </div>
          </div>

          {/* Filter Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#2A384A]/60 font-mono text-[10px]">
            <span className="text-[#9BAABD]">ROLE:</span>
            {(['ALL', 'LEADER', 'FOLLOWER'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRoleFilter(r)}
                className={`px-2 py-0.5 rounded transition-colors ${
                  roleFilter === r
                    ? 'bg-[#8ad2ff]/20 text-[#8ad2ff] border border-[#8ad2ff]/50 font-bold'
                    : 'bg-[#101925] text-[#9BAABD] hover:text-[#EAF1F8]'
                }`}
              >
                {r} ({r === 'ALL' ? drones.length : r === 'LEADER' ? 1 : drones.length - 1})
              </button>
            ))}

            <span className="text-[#2A384A] mx-1">|</span>
            <span className="text-[#9BAABD]">STATE:</span>
            {['ALL', 'FORMATION_HOLD', 'TRACKING', 'AVOIDING', 'FAULTED'].map((st) => (
              <button
                key={st}
                onClick={() => setStateFilter(st)}
                className={`px-2 py-0.5 rounded transition-colors ${
                  stateFilter === st
                    ? 'bg-[#51dea3]/20 text-[#51dea3] border border-[#51dea3]/50 font-bold'
                    : 'bg-[#101925] text-[#9BAABD] hover:text-[#EAF1F8]'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>

          {/* Dense Table View */}
          {viewMode === 'table' ? (
            <div className="flex-1 overflow-x-auto overflow-y-auto max-h-[calc(100vh-270px)]">
              <table className="w-full text-left font-mono text-[11px] border-collapse">
                <thead className="sticky top-0 bg-[#101925] text-[#9BAABD] text-[10px] border-b border-[#2A384A]">
                  <tr>
                    <th className="py-2 px-2.5">ID</th>
                    <th className="py-2 px-2.5">ROLE</th>
                    <th className="py-2 px-2.5">BEHAVIOR STATE</th>
                    <th className="py-2 px-2.5">WORLD COORD [X, Y, Z]</th>
                    <th className="py-2 px-2.5">VELOCITY</th>
                    <th className="py-2 px-2.5">ALTITUDE</th>
                    <th className="py-2 px-2.5">BATTERY</th>
                    <th className="py-2 px-2.5 text-right">LINKS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A384A]/40 text-[#EAF1F8]">
                  {filteredDrones.map((d) => {
                    const isSelected = activeDrone?.id === d.id;
                    return (
                      <tr
                        key={d.id}
                        onClick={() => onSelectDrone(d.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#1B2838] border-l-2 border-[#8ad2ff]'
                            : 'hover:bg-[#101925]/70'
                        }`}
                      >
                        <td className="py-2 px-2.5 font-bold text-[#8ad2ff]">
                          #{String(d.id).padStart(2, '0')}
                        </td>
                        <td className="py-2 px-2.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                              d.role === 'LEADER'
                                ? 'bg-[#51dea3]/20 text-[#51dea3] border border-[#51dea3]/40'
                                : 'bg-[#101925] text-[#9BAABD]'
                            }`}
                          >
                            {d.role}
                          </span>
                        </td>
                        <td className="py-2 px-2.5">
                          <span className="flex items-center gap-1.5">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                d.isFaulted
                                  ? 'bg-[#F06B72]'
                                  : d.state === 'AVOIDING'
                                  ? 'bg-[#F5B84B]'
                                  : 'bg-[#51dea3]'
                              }`}
                            ></span>
                            <span
                              className={
                                d.isFaulted
                                  ? 'text-[#F06B72]'
                                  : d.state === 'AVOIDING'
                                  ? 'text-[#F5B84B]'
                                  : 'text-[#EAF1F8]'
                              }
                            >
                              {d.state}
                            </span>
                          </span>
                        </td>
                        <td className="py-2 px-2.5 text-[#9BAABD]">
                          [{d.position.x > 0 ? `+${d.position.x.toFixed(1)}` : d.position.x.toFixed(1)},{' '}
                          {d.position.z.toFixed(1)}, +{d.position.y.toFixed(1)}]m
                        </td>
                        <td className="py-2 px-2.5 text-[#51dea3] font-semibold">
                          {d.speed.toFixed(1)} m/s
                        </td>
                        <td className="py-2 px-2.5">
                          <div className="flex items-center gap-2">
                            <div className="w-12 h-1 bg-[#101925] rounded overflow-hidden">
                              <div
                                className="h-full bg-[#8ad2ff]"
                                style={{ width: `${Math.min(100, (d.altitude / 100) * 100)}%` }}
                              ></div>
                            </div>
                            <span className="text-[#9BAABD]">{d.altitude.toFixed(1)}m</span>
                          </div>
                        </td>
                        <td className="py-2 px-2.5">
                          <span
                            className={`font-semibold ${
                              d.battery < 30
                                ? 'text-[#F06B72]'
                                : d.battery < 60
                                ? 'text-[#F5B84B]'
                                : 'text-[#51dea3]'
                            }`}
                          >
                            {d.battery.toFixed(0)}%
                          </span>
                        </td>
                        <td className="py-2 px-2.5 text-right text-[#9BAABD]">
                          {d.neighborsCount} / {drones.length - 1}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* Fleet Cards Grid */
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 overflow-y-auto max-h-[calc(100vh-270px)] pt-1">
              {filteredDrones.map((d) => (
                <div
                  key={d.id}
                  onClick={() => onSelectDrone(d.id)}
                  className={`p-2.5 rounded border cursor-pointer transition-all flex flex-col gap-1.5 ${
                    activeDrone?.id === d.id
                      ? 'bg-[#1B2838] border-[#8ad2ff]'
                      : 'bg-[#101925] border-[#2A384A] hover:border-[#8ad2ff]/40'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[12px] font-bold text-[#8ad2ff]">
                      #{String(d.id).padStart(2, '0')}
                    </span>
                    <span className={`font-mono text-[9px] px-1 py-0.5 rounded ${d.role === 'LEADER' ? 'bg-[#51dea3]/20 text-[#51dea3]' : 'text-[#9BAABD]'}`}>
                      {d.role}
                    </span>
                  </div>
                  <div className="flex justify-between font-mono text-[10px]">
                    <span className="text-[#9BAABD]">SPEED:</span>
                    <span className="text-[#51dea3]">{d.speed.toFixed(1)} m/s</span>
                  </div>
                  <div className="flex justify-between font-mono text-[10px]">
                    <span className="text-[#9BAABD]">ALTITUDE:</span>
                    <span className="text-[#EAF1F8]">{d.altitude.toFixed(1)}m</span>
                  </div>
                  <div className="flex justify-between font-mono text-[10px]">
                    <span className="text-[#9BAABD]">BATTERY:</span>
                    <span className={d.battery < 30 ? 'text-[#F06B72]' : 'text-[#51dea3]'}>{d.battery.toFixed(0)}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Single Node Inspector & Radar (4 cols) */}
        {activeDrone && (
          <div className="xl:col-span-4 flex flex-col gap-3 bg-[#151F2D] border border-[#2A384A] rounded p-3">
            {/* Inspector Header */}
            <div className="flex items-center justify-between pb-2 border-b border-[#2A384A]">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-[#8ad2ff]/20 text-[#8ad2ff] font-mono text-[12px] font-bold flex items-center justify-center border border-[#8ad2ff]/40">
                  {activeDrone.id}
                </div>
                <div className="flex flex-col">
                  <span className="font-mono text-[13px] font-bold text-[#EAF1F8]">
                    DRONE #{String(activeDrone.id).padStart(2, '0')}
                  </span>
                  <span className="font-mono text-[9px] text-[#9BAABD]">
                    UAV-HEX-MODEL-4 · SERIAL: 0x981A
                  </span>
                </div>
              </div>

              <button
                onClick={() => onFocusDroneIn3D(activeDrone.id)}
                className="px-2 py-1 rounded bg-[#101925] border border-[#8ad2ff]/50 text-[#8ad2ff] hover:bg-[#8ad2ff]/10 font-mono text-[10px] font-bold flex items-center gap-1 transition-colors"
              >
                <span className="material-symbols-outlined text-[14px]">center_focus_strong</span>
                FOCUS 3D
              </button>
            </div>

            {/* Spatial Relative Vector Radar Diagram */}
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] text-[#9BAABD] tracking-wider font-semibold">
                SPATIAL RELATIVE VECTOR (LEADER REFERENCE FRAME)
              </span>
              <div className="w-full h-44 bg-[#101925] rounded border border-[#2A384A] relative overflow-hidden flex items-center justify-center">
                {/* Concentric radar rings */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-36 h-36 rounded-full border border-[#2A384A]/60"></div>
                  <div className="w-24 h-24 rounded-full border border-[#2A384A]/60"></div>
                  <div className="w-12 h-12 rounded-full border border-[#2A384A]/60"></div>
                  <div className="w-full h-px bg-[#2A384A]/40"></div>
                  <div className="h-full w-px bg-[#2A384A]/40"></div>
                </div>

                {/* SVG vector from Leader to active drone */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none">
                  <line
                    x1="50%"
                    y1="50%"
                    x2="68%"
                    y2="38%"
                    stroke="#51dea3"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                  <line
                    x1="68%"
                    y1="38%"
                    x2="78%"
                    y2="48%"
                    stroke="#F5B84B"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                </svg>

                {/* Center Node (Leader) */}
                <div className="absolute left-[50%] top-[50%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10">
                  <div className="w-3 h-3 rounded-full bg-[#51dea3] ring-4 ring-[#51dea3]/20"></div>
                  <span className="font-mono text-[8px] text-[#51dea3] mt-0.5 font-bold">
                    #01 (LEADER)
                  </span>
                </div>

                {/* Active Target Node */}
                <div className="absolute left-[68%] top-[38%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10">
                  <div className="w-3.5 h-3.5 rounded-full bg-[#8ad2ff] ring-4 ring-[#8ad2ff]/30 animate-pulse"></div>
                  <span className="font-mono text-[8px] text-[#8ad2ff] mt-0.5 font-bold">
                    #{activeDrone.id} (ACTIVE)
                  </span>
                </div>

                {/* Neighbor Node */}
                <div className="absolute left-[78%] top-[48%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10">
                  <div className="w-2 h-2 rounded-full bg-[#F5B84B]"></div>
                  <span className="font-mono text-[8px] text-[#9BAABD] mt-0.5">#22 (18.4m)</span>
                </div>

                {/* Corner Radar Metric Readout */}
                <div className="absolute bottom-1.5 left-2 font-mono text-[9px] text-[#9BAABD] bg-[#151F2D]/80 px-1.5 py-0.5 rounded border border-[#2A384A]">
                  ΔD: <strong className="text-[#51dea3]">29.9m</strong> · AZ: <strong className="text-[#8ad2ff]">312°</strong>
                </div>
              </div>
            </div>

            {/* Relative Kinematics Details */}
            <div className="grid grid-cols-2 gap-2 font-mono text-[10px]">
              <div className="p-2 bg-[#101925] rounded border border-[#2A384A] flex flex-col gap-0.5">
                <span className="text-[#9BAABD] text-[9px]">OFFSET FROM #01</span>
                <span className="text-[#8ad2ff]">dx: +15.0m</span>
                <span className="text-[#8ad2ff]">dy: -25.9m</span>
                <span className="text-[#8ad2ff]">dz: 0.0m</span>
              </div>
              <div className="p-2 bg-[#101925] rounded border border-[#2A384A] flex flex-col gap-0.5">
                <span className="text-[#9BAABD] text-[9px]">ACCEL VECTOR</span>
                <span className="text-[#51dea3]">ax: 1.2 m/s²</span>
                <span className="text-[#51dea3]">ay: -0.8 m/s²</span>
                <span className="text-[#51dea3]">az: 0.0 m/s²</span>
              </div>
            </div>

            {/* Beacon & RF Telemetry */}
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A] flex flex-col gap-1.5 font-mono text-[10px]">
              <div className="flex items-center justify-between">
                <span className="text-[#9BAABD] text-[9px]">BEACON & RF TELEMETRY</span>
                <span className="text-[#51dea3] text-[9px] font-bold">MESH VERIFIED</span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-center">
                <div className="p-1 bg-[#151F2D] rounded">
                  <span className="text-[#9BAABD] text-[8px] block">PACKETS RX</span>
                  <span className="text-[#EAF1F8] font-bold text-[12px]">868</span>
                </div>
                <div className="p-1 bg-[#151F2D] rounded">
                  <span className="text-[#9BAABD] text-[8px] block">DROPPED</span>
                  <span className="text-[#51dea3] font-bold text-[12px]">0 (0%)</span>
                </div>
                <div className="p-1 bg-[#151F2D] rounded">
                  <span className="text-[#9BAABD] text-[8px] block">LATENCY</span>
                  <span className="text-[#8ad2ff] font-bold text-[12px]">18 ms</span>
                </div>
              </div>
            </div>

            {/* Direct Node Overrides */}
            <div className="flex flex-col gap-1.5 pt-1 border-t border-[#2A384A]">
              <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">DIRECT NODE OVERRIDES</span>
              <button
                onClick={() => simulationEngine.injectSensorDegradation(activeDrone.id, 3.5)}
                className="w-full py-1.5 px-2 rounded bg-[#101925] border border-[#2A384A] hover:border-[#8ad2ff] text-[#EAF1F8] font-mono text-[10px] text-left flex items-center justify-between transition-colors"
              >
                <span>Reroute to Coordinate Point...</span>
                <span className="material-symbols-outlined text-[14px] text-[#8ad2ff]">arrow_forward</span>
              </button>

              <button
                onClick={() => simulationEngine.injectLeaderFailure()}
                className="w-full py-1.5 px-2 rounded bg-[#101925] border border-[#2A384A] hover:border-[#F5B84B] text-[#EAF1F8] font-mono text-[10px] text-left flex items-center justify-between transition-colors"
              >
                <span>Force Swarm Role Re-election</span>
                <span className="font-mono text-[9px] text-[#F5B84B] bg-[#F5B84B]/10 px-1 py-0.5 rounded">P2P</span>
              </button>

              <button
                onClick={() => {
                  activeDrone.battery = Math.max(10, activeDrone.battery - 30);
                  simulationEngine.notify();
                }}
                className="w-full py-1.5 px-2 rounded bg-[#101925] border border-[#F06B72]/40 hover:bg-[#F06B72]/10 text-[#F06B72] font-mono text-[10px] text-left flex items-center justify-between transition-colors"
              >
                <span>Simulate Rapid Battery Drain (-30%)</span>
                <span className="material-symbols-outlined text-[14px]">battery_alert</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
