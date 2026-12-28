import React, { useState } from 'react';
import { InjectedFault } from '../../types/simulation';
import { BridgeDataMode } from '../../types/protocol';
import { simulationEngine } from '../../simulation/engine';
import { hiveBridgeClient } from '../../transport/hiveBridgeClient';

interface FaultInjectionViewProps {
  activeFaults: InjectedFault[];
  dataMode?: BridgeDataMode;
  onRefresh: () => void;
}

export const FaultInjectionView: React.FC<FaultInjectionViewProps> = ({
  activeFaults,
  dataMode = 'MOCK',
  onRefresh
}) => {
  const [latencyVal, setLatencyVal] = useState(120);
  const [packetLossVal, setPacketLossVal] = useState(4.8);
  const [gpsNoiseVal, setGpsNoiseVal] = useState(1.2);
  const [yawDriftVal, setYawDriftVal] = useState(0);
  const [targetDroneId, setTargetDroneId] = useState(17);
  const [leaderConfirmModal, setLeaderConfirmModal] = useState(false);
  const [lastResultMsg, setLastResultMsg] = useState<string | null>(null);

  const handleApplyNetworkFault = async () => {
    if (dataMode === 'LIVE') {
      const res = await hiveBridgeClient.sendCommand('inject_network_fault', {
        latencyMs: latencyVal,
        packetLossPercent: packetLossVal
      });
      setLastResultMsg(res.status === 'accepted' ? `ACCEPTED (${res.requestId}): inject_network_fault` : `REJECTED: ${res.error?.message || res.error?.code}`);
      onRefresh();
      return;
    }
    simulationEngine.injectNetworkLatency(latencyVal, packetLossVal);
    setLastResultMsg('[MOCK] Applied network fault locally.');
    onRefresh();
  };

  const handleApplyLeaderFailure = async () => {
    setLeaderConfirmModal(false);
    if (dataMode === 'LIVE') {
      const res = await hiveBridgeClient.sendCommand('kill_leader', {});
      setLastResultMsg(res.status === 'accepted' ? `ACCEPTED (${res.requestId}): kill_leader` : `REJECTED: ${res.error?.message || res.error?.code}`);
      onRefresh();
      return;
    }
    simulationEngine.injectLeaderFailure();
    setLastResultMsg('[MOCK] Injected kill_leader locally.');
    onRefresh();
  };

  const handleApplySensorDegradation = async () => {
    if (dataMode === 'LIVE') {
      const res = await hiveBridgeClient.sendCommand('fail_gps', { droneId: targetDroneId });
      setLastResultMsg(res.status === 'accepted' ? `ACCEPTED (${res.requestId}): fail_gps #${targetDroneId}` : `REJECTED: ${res.error?.message || res.error?.code}`);
      onRefresh();
      return;
    }
    simulationEngine.injectSensorDegradation(targetDroneId, gpsNoiseVal);
    setLastResultMsg(`[MOCK] Applied GPS degradation on #${targetDroneId}.`);
    onRefresh();
  };

  const handleApplyActuatorFault = async () => {
    if (dataMode === 'LIVE') {
      const res = await hiveBridgeClient.sendCommand('fail_motor', { droneId: targetDroneId });
      setLastResultMsg(res.status === 'accepted' ? `ACCEPTED (${res.requestId}): fail_motor #${targetDroneId}` : `REJECTED: ${res.error?.message || res.error?.code}`);
      onRefresh();
      return;
    }
    const drone = simulationEngine.drones.find((d) => d.id === targetDroneId);
    if (drone) {
      drone.speed = Math.max(2, drone.speed * 0.65);
      drone.isFaulted = true;
      drone.faultType = 'ROTOR_DEGRADATION_35%';
      simulationEngine.addEvent('WARN', 'SIM-CORE', `#${String(targetDroneId).padStart(2, '0')}-FLWR`, `Single rotor thrust degraded (-35%) on Drone #${targetDroneId}. Aerodynamic torque compensated.`);
      setLastResultMsg(`[MOCK] Applied motor fault on #${targetDroneId}.`);
      onRefresh();
    }
  };

  const handleClearAll = async () => {
    if (dataMode === 'LIVE') {
      const res = await hiveBridgeClient.sendCommand('clear_faults', {});
      setLastResultMsg(res.status === 'accepted' ? `ACCEPTED (${res.requestId}): clear_faults` : `REJECTED: ${res.error?.message || res.error?.code}`);
      onRefresh();
      return;
    }
    simulationEngine.clearAllFaults();
    setLastResultMsg('[MOCK] Cleared all local faults.');
    onRefresh();
  };

  return (
    <div className="flex flex-col w-full h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0e141c] text-[#EAF1F8] p-4 gap-3 select-none">
      {/* Top Banner & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-2 border-b border-[#2A384A]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-sans font-bold text-[18px] text-[#EAF1F8]">
              Fault Injection & Resilience Testing
            </h1>
            {activeFaults.length > 0 && (
              <span className="font-mono text-[10px] text-[#F5B84B] flex items-center gap-1 font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#F5B84B]"></span>
                {activeFaults.length} active
              </span>
            )}
          </div>
          <span className="font-mono text-[10px] text-[#9BAABD]">
            Profile: ADAPTIVE-DECENTRALIZED-09
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleClearAll}
            className="px-3 py-1.5 rounded bg-[#101925] border border-[#2A384A] hover:border-[#51dea3] text-[#51dea3] font-mono text-[10px] font-bold flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[14px]">auto_fix_high</span>
            CLEAR ALL FAULTS
          </button>
          <button
            onClick={() => {
              handleApplyNetworkFault();
              handleApplySensorDegradation();
            }}
            className="px-3 py-1.5 rounded bg-[#151F2D] border border-[#8ad2ff]/50 hover:bg-[#8ad2ff]/10 text-[#8ad2ff] font-mono text-[10px] font-bold flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[14px]">bolt</span>
            RUN STRESS SUITE
          </button>
        </div>
      </div>

      {/* 4 Quadrants Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* Quadrant 1: Network Faults */}
        <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col justify-between gap-2.5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#8ad2ff]">wifi_off</span>
                Network Faults
              </span>
              <span className="font-mono text-[9px] text-[#9BAABD] bg-[#101925] px-1.5 py-0.5 rounded">LAYER 2/3</span>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-[#9BAABD]">PACKET LOSS RATE</span>
                <span className="text-[#8ad2ff] font-bold">{packetLossVal.toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="25"
                step="0.5"
                value={packetLossVal}
                onChange={(e) => setPacketLossVal(parseFloat(e.target.value))}
                className="accent-[#8ad2ff] bg-[#101925] h-1.5 rounded cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-[#9BAABD]">TRANSMISSION LATENCY</span>
                <span className="text-[#F5B84B] font-bold">+{latencyVal}ms</span>
              </div>
              <input
                type="range"
                min="0"
                max="500"
                step="10"
                value={latencyVal}
                onChange={(e) => setLatencyVal(parseInt(e.target.value))}
                className="accent-[#F5B84B] bg-[#101925] h-1.5 rounded cursor-pointer"
              />
            </div>
          </div>

          <button
            onClick={handleApplyNetworkFault}
            className="w-full py-1.5 rounded bg-[#101925] border border-[#8ad2ff]/50 hover:bg-[#8ad2ff]/10 text-[#8ad2ff] font-mono text-[10px] font-bold flex items-center justify-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[13px]">check_circle</span>
            Apply Network Fault
          </button>
        </div>

        {/* Quadrant 2: Leader Resilience (High-Impact Raft Failover) */}
        <div className="p-3 bg-[#151F2D] rounded border border-[#F06B72]/40 flex flex-col justify-between gap-2.5 relative">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#F06B72]">military_tech</span>
                Leader Resilience
              </span>
              <span className="font-mono text-[9px] text-[#51dea3] bg-[#51dea3]/10 px-1.5 py-0.5 rounded font-bold">
                FAILOVER READY
              </span>
            </div>

            <div className="p-2 bg-[#101925] rounded border border-[#2A384A] font-mono text-[10px] flex justify-between">
              <span className="text-[#9BAABD]">ACTIVE LEADER:</span>
              <span className="text-[#51dea3] font-bold">DRONE #{String(simulationEngine.currentLeaderId).padStart(2, '0')}</span>
            </div>

            <div className="p-2 bg-[#F06B72]/10 rounded border border-[#F06B72]/30 flex flex-col gap-1">
              <span className="font-mono text-[9px] text-[#F06B72] font-bold flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px]">warning</span>
                HIGH-IMPACT SIMULATION
              </span>
              <p className="font-sans text-[11px] text-[#EAF1F8] leading-tight">
                Triggers a 1.0s heartbeat dropout and initiates decentralized peer consensus election under the Lowest-ID arbitration rule.
              </p>
            </div>
          </div>

          <button
            onClick={() => setLeaderConfirmModal(true)}
            className="w-full py-1.5 rounded bg-[#F06B72] text-[#690005] hover:brightness-110 font-mono text-[10px] font-bold flex items-center justify-center gap-1 shadow-md transition-all"
          >
            <span className="material-symbols-outlined text-[14px]">power_off</span>
            Simulate Catastrophic Leader Failure
          </button>
        </div>

        {/* Quadrant 3: Sensor Degradation */}
        <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col justify-between gap-2.5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#F5B84B]">sensors_off</span>
                Sensor Degradation
              </span>
              <span className="font-mono text-[9px] text-[#9BAABD] bg-[#101925] px-1.5 py-0.5 rounded">ESTIMATOR</span>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-[#9BAABD]">GPS POSITION NOISE (σ)</span>
                <span className="text-[#F5B84B] font-bold">{gpsNoiseVal.toFixed(1)}m</span>
              </div>
              <input
                type="range"
                min="0"
                max="10"
                step="0.2"
                value={gpsNoiseVal}
                onChange={(e) => setGpsNoiseVal(parseFloat(e.target.value))}
                className="accent-[#F5B84B] bg-[#101925] h-1.5 rounded cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-[#9BAABD]">COMPASS / YAW DRIFT</span>
                <span className="text-[#EAF1F8] font-bold">{yawDriftVal}°</span>
              </div>
              <input
                type="range"
                min="0"
                max="45"
                step="5"
                value={yawDriftVal}
                onChange={(e) => setYawDriftVal(parseInt(e.target.value))}
                className="accent-[#8ad2ff] bg-[#101925] h-1.5 rounded cursor-pointer"
              />
            </div>
          </div>

          <button
            onClick={handleApplySensorDegradation}
            className="w-full py-1.5 rounded bg-[#101925] border border-[#F5B84B]/50 hover:bg-[#F5B84B]/10 text-[#F5B84B] font-mono text-[10px] font-bold flex items-center justify-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[13px]">tune</span>
            Inject Sensor Degradation
          </button>
        </div>

        {/* Quadrant 4: Actuator & Power */}
        <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col justify-between gap-2.5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#51dea3]">electric_bolt</span>
                Actuator & Power
              </span>
              <span className="font-mono text-[9px] text-[#51dea3] bg-[#51dea3]/10 px-1.5 py-0.5 rounded">PHYSICS ENGINE</span>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[9px] text-[#9BAABD]">MOTOR / ESC FAILURE MODE</label>
              <select className="w-full bg-[#101925] border border-[#2A384A] rounded px-2 py-1 font-mono text-[10px] text-[#EAF1F8] focus:outline-none">
                <option>Single Rotor Degradation (-35%)</option>
                <option>Dual Rotor Asymmetric Thrust</option>
                <option>ESC High Frequency Jitter</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[9px] text-[#9BAABD]">TARGET VEHICLE IDENTIFIER</label>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-[#9BAABD]">ID #</span>
                <input
                  type="number"
                  min="1"
                  max="64"
                  value={targetDroneId}
                  onChange={(e) => setTargetDroneId(parseInt(e.target.value) || 1)}
                  className="w-16 bg-[#101925] border border-[#2A384A] rounded px-2 py-0.5 font-mono text-[11px] text-[#8ad2ff] focus:outline-none"
                />
                <span className="font-mono text-[9px] text-[#51dea3]">GRID-07 LOCK</span>
              </div>
            </div>
          </div>

          <button
            onClick={handleApplyActuatorFault}
            className="w-full py-1.5 rounded bg-[#101925] border border-[#51dea3]/50 hover:bg-[#51dea3]/10 text-[#51dea3] font-mono text-[10px] font-bold flex items-center justify-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[13px]">build</span>
            Apply Actuator Fault
          </button>
        </div>
      </div>

      {/* Lower Row: Active Injected Faults Registry & Live Recovery Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 min-h-0">
        {/* Active Registry Table (7 cols) */}
        <div className="lg:col-span-7 bg-[#151F2D] rounded border border-[#2A384A] p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
            <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#8ad2ff]">receipt_long</span>
              Active Injected Faults Registry
            </span>
            <span className="font-mono text-[9px] text-[#51dea3]">
              {activeFaults.length} registered | C++ daemon validated
            </span>
          </div>

          <div className="overflow-x-auto flex-1 max-h-48">
            <table className="w-full text-left font-mono text-[10px] border-collapse">
              <thead className="bg-[#101925] text-[#9BAABD] text-[9px]">
                <tr>
                  <th className="p-1.5">FAULT ID</th>
                  <th className="p-1.5">CATEGORY</th>
                  <th className="p-1.5">TARGET</th>
                  <th className="p-1.5">PARAMETER</th>
                  <th className="p-1.5">SWARM IMPACT</th>
                  <th className="p-1.5">STATUS</th>
                  <th className="p-1.5 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A384A]/40 text-[#EAF1F8]">
                {activeFaults.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-4 text-center text-[#9BAABD]">
                      No active faults injected. Telemetry bus operating at nominal baseline.
                    </td>
                  </tr>
                ) : (
                  activeFaults.map((f) => (
                    <tr key={f.id}>
                      <td className="p-1.5 font-bold text-[#F5B84B]">#{f.id}</td>
                      <td className="p-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-[#101925] text-[#8ad2ff] text-[9px]">
                          {f.category}
                        </span>
                      </td>
                      <td className="p-1.5 text-[#EAF1F8]">{f.target}</td>
                      <td className="p-1.5 text-[#F5B84B]">{f.parameter}</td>
                      <td className="p-1.5 text-[#51dea3]">{f.swarmImpact}</td>
                      <td className="p-1.5 font-bold text-[#51dea3]">ACTIVE</td>
                      <td className="p-1.5 text-right">
                        <button
                          onClick={() => {
                            simulationEngine.removeFault(f.id);
                            onRefresh();
                          }}
                          className="px-2 py-0.5 rounded bg-[#101925] hover:bg-[#F06B72]/20 text-[#F06B72] border border-[#F06B72]/40 font-bold text-[9px] transition-colors"
                        >
                          TERMINATE
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live Recovery Telemetry (5 cols) */}
        <div className="lg:col-span-5 bg-[#151F2D] rounded border border-[#2A384A] p-3 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
            <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#51dea3]">query_stats</span>
              Live Recovery Telemetry
            </span>
            <span className={`font-mono text-[9px] font-bold ${dataMode === 'LIVE' ? 'text-[#51dea3]' : 'text-[#f59e0b]'}`}>
              {dataMode === 'LIVE' ? 'LIVE C++ BRIDGE' : 'MOCK MODE'}
            </span>
            {lastResultMsg && (
              <span className="ml-2 font-mono text-[9px] text-[#8ad2ff]">{lastResultMsg}</span>
            )}
          </div>

          <div className="flex flex-col gap-1 font-mono text-[9px]">
            <div className="flex justify-between">
              <span className="text-[#9BAABD]">FORMATION DEVIATION VS TIME</span>
              <span className="text-[#F5B84B] font-bold">+1.82m peak</span>
            </div>

            {/* SVG Waveform Curve */}
            <div className="w-full h-16 bg-[#101925] rounded border border-[#2A384A] relative flex items-end px-2 pb-1">
              <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 300 60">
                <path
                  d="M 0 50 Q 80 50 110 12 T 160 48 T 240 50 L 300 50"
                  fill="none"
                  stroke="#45b9f4"
                  strokeWidth="2"
                />
                <circle cx="110" cy="12" r="3" fill="#F5B84B" />
              </svg>
              <div className="absolute bottom-1 left-2 text-[8px] text-[#9BAABD]">T -30s Fault Injected</div>
              <div className="absolute bottom-1 right-2 text-[8px] text-[#51dea3]">Now (Stabilized)</div>
            </div>
          </div>

          {/* Packet Loss vs Message Rate Bar Chart */}
          <div className="flex flex-col gap-1 font-mono text-[9px]">
            <div className="flex justify-between">
              <span className="text-[#9BAABD]">PACKET LOSS VS MESSAGE RATE</span>
              <span className="text-[#51dea3]">0.0% loss | 4.8 kpps</span>
            </div>
            <div className="h-10 flex items-end gap-1 bg-[#101925] p-1.5 rounded border border-[#2A384A]">
              {[35, 45, 50, 60, 48, 55, 30, 20, 65, 70, 75, 80].map((h, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-t bg-[#51dea3]"
                  style={{ height: `${h}%` }}
                ></div>
              ))}
            </div>
            <div className="flex justify-between text-[8px] text-[#9BAABD]">
              <span>Gossip Buffer 12%</span>
              <span className="text-[#51dea3]">Zero Collisions</span>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Leader Failure */}
      {leaderConfirmModal && (
        <div className="fixed inset-0 z-50 bg-[#0e141c]/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#151F2D] border border-[#F06B72] rounded-lg p-5 max-w-md w-full shadow-2xl flex flex-col gap-3">
            <div className="flex items-center gap-2 text-[#F06B72]">
              <span className="material-symbols-outlined text-[24px]">warning</span>
              <h3 className="font-sans font-bold text-[16px]">CONFIRM CATASTROPHIC LEADER CUT</h3>
            </div>
            <p className="font-sans text-[12px] text-[#EAF1F8] leading-relaxed">
              You are about to sever Drone #01's telemetry and propulsion. The swarm will undergo an emergency Raft consensus ballot to designate a new leader.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setLeaderConfirmModal(false)}
                className="px-3 py-1.5 rounded bg-[#101925] border border-[#2A384A] text-[#9BAABD] hover:text-[#EAF1F8] font-mono text-[11px]"
              >
                CANCEL
              </button>
              <button
                onClick={handleApplyLeaderFailure}
                className="px-4 py-1.5 rounded bg-[#F06B72] text-[#690005] hover:brightness-110 font-mono text-[11px] font-bold"
              >
                EXECUTE LEADER FAULT
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
