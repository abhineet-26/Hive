import React, { useState } from 'react';
import { InjectedFault, SwarmMetrics } from '../../types/simulation';
import { BridgeDataMode } from '../../types/protocol';
import { simulationEngine } from '../../simulation/engine';
import { hiveBridgeClient } from '../../transport/hiveBridgeClient';

interface FaultInjectionViewProps {
  activeFaults: InjectedFault[];
  dataMode?: BridgeDataMode;
  metrics?: SwarmMetrics;
  onRefresh: () => void;
}

export const FaultInjectionView: React.FC<FaultInjectionViewProps> = ({
  activeFaults,
  dataMode = 'MOCK',
  metrics,
  onRefresh
}) => {
  const [latencyVal, setLatencyVal] = useState(120);
  const [packetLossVal, setPacketLossVal] = useState(4.8);
  const [duplicateRateVal, setDuplicateRateVal] = useState(0);
  const [gpsNoiseVal, setGpsNoiseVal] = useState(1.2);
  const [yawDriftVal, setYawDriftVal] = useState(0);
  const [targetDroneId, setTargetDroneId] = useState(17);
  const [leaderConfirmModal, setLeaderConfirmModal] = useState(false);
  const [blackoutConfirmModal, setBlackoutConfirmModal] = useState(false);
  const [lastResultMsg, setLastResultMsg] = useState<string | null>(null);

  const isBlackoutActive = Boolean(simulationEngine.networkFault.blackout);
  const leaderChanges = metrics?.leaderReelections ?? 0;
  const collisionCount = metrics?.collisionCount ?? 0;
  const packetLossRate = metrics?.packetLossRate ?? simulationEngine.networkFault.packetLossPercent;
  const recoveryTimeMs = simulationEngine.recoveryTimeMs;
  const coverageRatio = metrics?.coverageRatio ?? 0;
  const avgBattery = metrics?.avgBattery ?? 0;

  const handleApplyNetworkFault = async () => {
    if (dataMode === 'LIVE') {
      const res = await hiveBridgeClient.sendCommand('inject_network_fault', {
        latencyMs: latencyVal,
        packetLossPercent: packetLossVal,
        duplicateRatePercent: duplicateRateVal,
        blackout: isBlackoutActive
      });
      setLastResultMsg(res.status === 'accepted' ? `ACCEPTED (${res.requestId}): inject_network_fault` : `REJECTED: ${res.error?.message || res.error?.code}`);
      onRefresh();
      return;
    }
    simulationEngine.networkFault = {
      latencyMs: latencyVal,
      packetLossPercent: packetLossVal,
      duplicateRatePercent: duplicateRateVal,
      blackout: isBlackoutActive
    };
    simulationEngine.injectNetworkLatency(latencyVal, packetLossVal);
    setLastResultMsg(`[MOCK] Applied network fault (+${latencyVal}ms, ${packetLossVal}% loss, ${duplicateRateVal}% dup).`);
    onRefresh();
  };

  const handleSetBlackout = async (enable: boolean) => {
    setBlackoutConfirmModal(false);
    if (dataMode === 'LIVE') {
      const res = await hiveBridgeClient.sendCommand('inject_network_fault', {
        latencyMs: latencyVal,
        packetLossPercent: enable ? 100 : packetLossVal,
        duplicateRatePercent: duplicateRateVal,
        blackout: enable
      });
      setLastResultMsg(
        res.status === 'accepted'
          ? `ACCEPTED (${res.requestId}): blackout=${enable}`
          : `REJECTED: ${res.error?.message || res.error?.code}`
      );
      onRefresh();
      return;
    }
    simulationEngine.networkFault = {
      latencyMs: latencyVal,
      packetLossPercent: enable ? 100 : packetLossVal,
      duplicateRatePercent: duplicateRateVal,
      blackout: enable
    };
    simulationEngine.addEvent(
      enable ? 'CRIT' : 'INFO',
      'MESH-UDP',
      'FLEET-ALL',
      enable ? '[MOCK] Network blackout enabled.' : '[MOCK] Network blackout cleared.'
    );
    setLastResultMsg(enable ? '[MOCK] Network blackout ENABLED.' : '[MOCK] Network blackout DISABLED.');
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
                id="fault-packet-loss"
                name="packetLoss"
                type="range"
                min="0"
                max="100"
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
                id="fault-latency-ms"
                name="latencyMs"
                type="range"
                min="0"
                max="500"
                step="10"
                value={latencyVal}
                onChange={(e) => setLatencyVal(parseInt(e.target.value))}
                className="accent-[#F5B84B] bg-[#101925] h-1.5 rounded cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-[#9BAABD]">DUPLICATE PACKET RATE</span>
                <span className="text-[#a855f7] font-bold">{duplicateRateVal}%</span>
              </div>
              <input
                id="fault-duplicate-rate"
                name="duplicateRate"
                type="range"
                min="0"
                max="100"
                step="1"
                value={duplicateRateVal}
                onChange={(e) => setDuplicateRateVal(parseInt(e.target.value))}
                className="accent-[#a855f7] bg-[#101925] h-1.5 rounded cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              onClick={handleApplyNetworkFault}
              className="w-full py-1.5 rounded bg-[#101925] border border-[#8ad2ff]/50 hover:bg-[#8ad2ff]/10 text-[#8ad2ff] font-mono text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[13px]">check_circle</span>
              Apply Network Fault
            </button>
            <button
              onClick={() => (isBlackoutActive ? void handleSetBlackout(false) : setBlackoutConfirmModal(true))}
              className={`w-full py-1.5 rounded border font-mono text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                isBlackoutActive
                  ? 'bg-[#F06B72] border-[#F06B72] text-[#690005]'
                  : 'bg-[#101925] border-[#F06B72]/50 hover:bg-[#F06B72]/10 text-[#F06B72]'
              }`}
            >
              <span className="material-symbols-outlined text-[13px]">
                {isBlackoutActive ? 'wifi' : 'signal_wifi_off'}
              </span>
              {isBlackoutActive ? 'DISABLE BLACKOUT' : 'ACTIVATE BLACKOUT'}
            </button>
          </div>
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
                id="fault-gps-noise"
                name="gpsNoise"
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
                id="fault-yaw-drift"
                name="yawDrift"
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
              <label htmlFor="fault-actuator-mode" className="font-mono text-[9px] text-[#9BAABD]">MOTOR / ESC FAILURE MODE</label>
              <select
                id="fault-actuator-mode"
                name="actuatorMode"
                className="w-full bg-[#101925] border border-[#2A384A] rounded px-2 py-1 font-mono text-[10px] text-[#EAF1F8] focus:outline-none"
              >
                <option>Single Rotor Degradation (-35%)</option>
                <option>Dual Rotor Asymmetric Thrust</option>
                <option>ESC High Frequency Jitter</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="fault-target-drone-id" className="font-mono text-[9px] text-[#9BAABD]">TARGET VEHICLE IDENTIFIER</label>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-[#9BAABD]">ID #</span>
                <input
                  id="fault-target-drone-id"
                  name="targetDroneId"
                  type="number"
                  min="1"
                  max="128"
                  value={targetDroneId}
                  onChange={(e) => setTargetDroneId(parseInt(e.target.value) || 1)}
                  className="w-16 bg-[#101925] border border-[#2A384A] rounded px-2 py-0.5 font-mono text-[11px] text-[#8ad2ff] focus:outline-none"
                />
                <span className="font-mono text-[9px] text-[#51dea3]">{simulationEngine.activeScenarioId || 'GRID-07'} LOCK</span>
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

        {/* Fault Impact & Recovery Metrics (5 cols) */}
        <div className="lg:col-span-5 bg-[#151F2D] rounded border border-[#2A384A] p-3 flex flex-col justify-between gap-2">
          <div className="flex flex-wrap items-center justify-between gap-1 pb-1 border-b border-[#2A384A]">
            <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#51dea3]">query_stats</span>
              Fault Impact &amp; Recovery Metrics
            </span>
            <span className={`font-mono text-[9px] font-bold ${dataMode === 'LIVE' ? 'text-[#51dea3]' : 'text-[#f59e0b]'}`}>
              {dataMode === 'LIVE' ? 'LIVE C++ BRIDGE' : 'MOCK MODE'}
            </span>
          </div>

          {lastResultMsg && (
            <div className="font-mono text-[9px] text-[#8ad2ff] bg-[#101925] px-2 py-1 rounded border border-[#2A384A]">
              {lastResultMsg}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A]">
              <div className="text-[8.5px] text-[#9BAABD]">LEADER CHANGES</div>
              <div className="text-[16px] font-bold text-[#F5B84B]">{leaderChanges}</div>
            </div>
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A]">
              <div className="text-[8.5px] text-[#9BAABD]">COLLISIONS</div>
              <div className={`text-[16px] font-bold ${collisionCount > 0 ? 'text-[#F06B72]' : 'text-[#51dea3]'}`}>
                {collisionCount}
              </div>
            </div>
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A]">
              <div className="text-[8.5px] text-[#9BAABD]">PACKET LOSS</div>
              <div className="text-[16px] font-bold text-[#8ad2ff]">{packetLossRate.toFixed(1)}%</div>
            </div>
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A]">
              <div className="text-[8.5px] text-[#9BAABD]">RECOVERY TIME</div>
              <div className="text-[16px] font-bold text-[#EAF1F8]">{recoveryTimeMs.toFixed(1)} ms</div>
            </div>
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A]">
              <div className="text-[8.5px] text-[#9BAABD]">COVERAGE RATIO</div>
              <div className="text-[16px] font-bold text-[#51dea3]">{coverageRatio.toFixed(1)}%</div>
            </div>
            <div className="p-2 bg-[#101925] rounded border border-[#2A384A]">
              <div className="text-[8.5px] text-[#9BAABD]">AVG BATTERY</div>
              <div className="text-[16px] font-bold text-[#EAF1F8]">{avgBattery.toFixed(1)}%</div>
            </div>
          </div>

          <div className="flex items-center justify-between font-mono text-[9px] text-[#9BAABD] pt-1 border-t border-[#2A384A]">
            <span>
              DUP RATE: <strong className="text-[#a855f7]">{(simulationEngine.networkFault.duplicateRatePercent ?? 0).toFixed(0)}%</strong>
            </span>
            <span>
              BLACKOUT: <strong className={isBlackoutActive ? 'text-[#F06B72]' : 'text-[#51dea3]'}>{isBlackoutActive ? 'ACTIVE' : 'OFF'}</strong>
            </span>
            <span>
              LATENCY: <strong className="text-[#F5B84B]">{simulationEngine.networkFault.latencyMs}ms</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Network Blackout */}
      {blackoutConfirmModal && (
        <div className="fixed inset-0 z-50 bg-[#0e141c]/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#151F2D] border border-[#F06B72] rounded-lg p-5 max-w-md w-full shadow-2xl flex flex-col gap-3">
            <div className="flex items-center gap-2 text-[#F06B72]">
              <span className="material-symbols-outlined text-[24px]">signal_wifi_off</span>
              <h3 className="font-sans font-bold text-[16px]">CONFIRM NETWORK BLACKOUT</h3>
            </div>
            <p className="font-sans text-[12px] text-[#EAF1F8] leading-relaxed">
              You are about to activate a total mesh network blackout (100% packet drop across all nodes). Confirm only if you intend to test disconnected swarm autonomy.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setBlackoutConfirmModal(false)}
                className="px-3 py-1.5 rounded bg-[#101925] border border-[#2A384A] text-[#9BAABD] hover:text-[#EAF1F8] font-mono text-[11px] cursor-pointer"
              >
                CANCEL
              </button>
              <button
                onClick={() => void handleSetBlackout(true)}
                className="px-4 py-1.5 rounded bg-[#F06B72] text-[#690005] hover:brightness-110 font-mono text-[11px] font-bold cursor-pointer"
              >
                ACTIVATE BLACKOUT
              </button>
            </div>
          </div>
        </div>
      )}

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
