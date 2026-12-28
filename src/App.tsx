/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Header } from './components/Header';
import { Sidebar, NavTabId } from './components/Sidebar';
import { ThreeCanvas } from './scene/ThreeCanvas';
import { OverviewView } from './components/views/OverviewView';
import { Tactical2DMapView } from './components/views/Tactical2DMapView';
import { SwarmView } from './components/views/SwarmView';
import { ScenariosView } from './components/views/ScenariosView';
import { EnvironmentView } from './components/views/EnvironmentView';
import { FaultInjectionView } from './components/views/FaultInjectionView';
import { LlmControlView } from './components/views/LlmControlView';
import { ReplayView } from './components/views/ReplayView';
import { MetricsView } from './components/views/MetricsView';
import { EventsLogsView } from './components/views/EventsLogsView';
import { SettingsView } from './components/views/SettingsView';
import { simulationEngine } from './simulation/engine';
import { hiveBridgeClient } from './transport/hiveBridgeClient';
import { BridgeConnectionStatus, BridgeDataMode } from './types/protocol';
import { SCENARIO_CATALOG } from './simulation/scenarios';
import {
  DroneState,
  InjectedFault,
  MissionProposal,
  ScenarioConfig,
  ScenarioId,
  SimEvent,
  SimulationControlState,
  SwarmMetrics
} from './types/simulation';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [dataMode, setDataMode] = useState<BridgeDataMode>('MOCK');
  const [connectionStatus, setConnectionStatus] = useState<BridgeConnectionStatus>('disconnected');

  // Simulation controls state
  const [controls, setControls] = useState<SimulationControlState>({
    isRunning: true,
    timeDilation: 1.0,
    targetDroneCount: 64,
    activeScenarioId: 'GRID-07',
    topology: 'Hexagonal Lattice',
    commRadius: 60,
    maxVelocity: 25,
    avoidBuffer: 4.8,
    showTrails: true,
    showLinks: true,
    showDropLines: true,
    showCoverage: true,
    showObstacleBounds: true,
    showProximitySpheres: true,
    weather: 'clear',
    cameraMode: 'FREE_VIEW',
    selectedDroneId: null,
    viewportView: '3D WORLD',
  });

  // Local synced simulation state
  const [metrics, setMetrics] = useState<SwarmMetrics>(() => simulationEngine.getMetrics());
  const [drones, setDrones] = useState<DroneState[]>(() => [...simulationEngine.drones]);
  const [activeFaults, setActiveFaults] = useState<InjectedFault[]>(() => [...simulationEngine.activeFaults]);
  const [events, setEvents] = useState<SimEvent[]>(() => [...simulationEngine.events]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3800);
  }, []);

  // Connect to C++ Crow bridge (ws://localhost:9002/ws) with graceful MOCK fallback
  useEffect(() => {
    const offStatus = hiveBridgeClient.onStatusChange((status) => {
      setConnectionStatus(status);
      simulationEngine.setConnectionStatus(status);
      setDataMode(simulationEngine.dataMode);
    });
    const offSnapshot = hiveBridgeClient.onSnapshot((snapshot) => {
      simulationEngine.applyAuthoritativeSnapshot(snapshot);
      setDataMode('LIVE');
      setControls((prev) => ({
        ...prev,
        isRunning: snapshot.status === 'running',
        targetDroneCount: snapshot.drones.length
      }));
    });
    const offResult = hiveBridgeClient.onCommandResult((result) => {
      if (result.status === 'rejected') {
        showToast(`Bridge rejected ${result.command}: ${result.error?.code || 'ERROR'}`);
      }
    });

    hiveBridgeClient.connect();

    return () => {
      offStatus();
      offSnapshot();
      offResult();
      hiveBridgeClient.disconnect();
    };
  }, [showToast]);

  // Sync with simulation engine on state changes and heartbeat ticks
  useEffect(() => {
    const unsubscribe = simulationEngine.subscribe(() => {
      setMetrics({ ...simulationEngine.getMetrics() });
      setDrones([...simulationEngine.drones]);
      setActiveFaults([...simulationEngine.activeFaults]);
      setEvents([...simulationEngine.events]);
      setDataMode(simulationEngine.dataMode);
      setControls((prev) => {
        if (prev.activeScenarioId !== simulationEngine.activeScenarioId) {
          return { ...prev, activeScenarioId: simulationEngine.activeScenarioId as ScenarioId };
        }
        return prev;
      });
    });

    const interval = setInterval(() => {
      setMetrics({ ...simulationEngine.getMetrics() });
    }, 400);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, []);

  const handleUpdateControls = useCallback((updates: Partial<SimulationControlState>) => {
    setControls((prev) => {
      const next = { ...prev, ...updates };
      if (updates.isRunning !== undefined) {
        if (simulationEngine.dataMode === 'LIVE') {
          void hiveBridgeClient.sendCommand(updates.isRunning ? 'play' : 'pause', {});
        } else {
          simulationEngine.isRunning = updates.isRunning;
        }
      }
      if (updates.timeDilation !== undefined) {
        simulationEngine.timeDilation = updates.timeDilation;
      }
      if (updates.topology !== undefined && simulationEngine.dataMode !== 'LIVE') {
        simulationEngine.setFormationTopology(updates.topology);
      }
      if (updates.activeScenarioId !== undefined && simulationEngine.dataMode !== 'LIVE') {
        simulationEngine.initScenario(updates.activeScenarioId);
      }
      return next;
    });
  }, []);

  const handleSelectDrone = useCallback((id: number | null) => {
    setControls((prev) => ({
      ...prev,
      selectedDroneId: prev.selectedDroneId === id ? null : id
    }));
  }, []);

  const handleFocusDroneIn3D = useCallback((id: number) => {
    setControls((prev) => ({
      ...prev,
      selectedDroneId: id,
      cameraMode: 'FOLLOW_SELECTED'
    }));
    setActiveTab('overview');
  }, []);

  // Proposal execution (routes through validated C++ bridge in LIVE mode)
  const handleExecuteProposal = useCallback(
    (proposal: MissionProposal) => {
      if (simulationEngine.dataMode === 'LIVE') {
        if (proposal.tool === 'hive_cmd_spawn_drones') {
          const count = Math.max(1, Math.min(250, Number(proposal.parameters.count) || 16));
          void hiveBridgeClient.sendCommand('spawn_drones', { count }).then((res) => {
            showToast(res.status === 'accepted'
              ? `Bridge accepted spawn_drones (${count})`
              : `Rejected: ${res.error?.message || res.error?.code}`);
          });
          return;
        }
        if (proposal.tool === 'hive_cmd_kill_leader') {
          void hiveBridgeClient.sendCommand('kill_leader', {}).then((res) => {
            showToast(res.status === 'accepted'
              ? 'Bridge accepted kill_leader'
              : `Rejected: ${res.error?.message || res.error?.code}`);
          });
          return;
        }
        if (proposal.tool === 'hive_cmd_inject_fault' && proposal.parameters.fault_type === 'motor_degrade') {
          const droneId = proposal.parameters.target_drone_id;
          void hiveBridgeClient.sendCommand('fail_motor', droneId ? { droneId } : {}).then((res) => {
            showToast(res.status === 'accepted'
              ? 'Bridge accepted fail_motor'
              : `Rejected: ${res.error?.message || res.error?.code}`);
          });
          return;
        }
        showToast(`Tool "${proposal.tool}" is not yet supported by C++ bridge v1.`);
        return;
      }

      showToast(`[MOCK] Mission Proposal Applied: ${proposal.tool}`);

      if (proposal.tool === 'hive_cmd_spawn_drones') {
        const count = proposal.parameters.count || 16;
        simulationEngine.spawnDrones(count);
        showToast(`Dispatched ${count} reserve quadcopters into active flight envelope.`);
      } else if (proposal.tool === 'hive_cmd_set_formation') {
        const topo = proposal.parameters.topology;
        if (topo) {
          simulationEngine.setFormationTopology(topo);
          setControls((prev) => ({ ...prev, topology: topo }));
          showToast(`Swarm flocking formation restructured to ${topo}.`);
        }
      } else if (proposal.tool === 'hive_cmd_inject_fault') {
        if (proposal.parameters.fault_type === 'LEADER_FAILURE') {
          simulationEngine.injectLeaderFailure();
        } else if (proposal.parameters.fault_type === 'NETWORK_LATENCY') {
          simulationEngine.injectNetworkLatency(proposal.parameters.latency_ms || 120, proposal.parameters.packet_drop || 5.0);
        }
      } else if (proposal.tool === 'hive_cmd_configure_mission') {
        if (proposal.parameters.drone_count && proposal.parameters.drone_count !== drones.length) {
          simulationEngine.initDrones(proposal.parameters.drone_count);
        }
        showToast(`Strategic mission directives configured for ${proposal.parameters.scenario || 'Grid-07'}.`);
      }

      setEvents([...simulationEngine.events]);
      setDrones([...simulationEngine.drones]);
      setMetrics(simulationEngine.getMetrics());
    },
    [showToast, drones.length]
  );

  const handleSpawnSwarm = useCallback(
    (count: number) => {
      if (simulationEngine.dataMode === 'LIVE') {
        const bounded = Math.max(1, Math.min(250, count));
        void hiveBridgeClient.sendCommand('reset', { count: bounded }).then((res) => {
          showToast(res.status === 'accepted'
            ? `C++ SimEngine reset with ${bounded} drones.`
            : `Rejected: ${res.error?.message || res.error?.code}`);
        });
        return;
      }
      simulationEngine.initDrones(count);
      handleUpdateControls({ targetDroneCount: count });
      showToast(`[MOCK] Swarm re-deployed with ${count} aircraft units.`);
    },
    [handleUpdateControls, showToast]
  );

  const selectedDrone = useMemo(() => {
    return drones.find((d) => d.id === controls.selectedDroneId) || null;
  }, [drones, controls.selectedDroneId]);

  const activeScenarioConfig = SCENARIO_CATALOG[controls.activeScenarioId] || SCENARIO_CATALOG['GRID-07'];

  return (
    <div className="flex flex-col h-screen w-screen bg-[#080D14] overflow-hidden select-none font-sans antialiased text-[#E0E8F0]">
      {/* Toast Alert Floating Badge */}
      {toastMessage && (
        <div className="fixed top-16 right-6 z-50 flex items-center gap-2.5 px-4 py-2.5 bg-[#152335] border border-[#51dea3] rounded-lg shadow-2xl text-xs font-mono text-white animate-bounce">
          <span className="material-symbols-outlined text-[#51dea3] text-base">verified</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header */}
      <Header
        metrics={metrics}
        controls={controls}
        simTimeFormatted={`${Math.floor(simulationEngine.simTimeSeconds / 60)}:${(simulationEngine.simTimeSeconds % 60).toFixed(1).padStart(4, '0')}`}
        activeScenarioName={activeScenarioConfig.code}
        llmModelName="Gemini-Flash / High Think"
        onToggleView={(view: '3D WORLD' | 'SPLIT' | 'TACTICAL') => handleUpdateControls({ viewportView: view })}
        onOpenSettings={() => setActiveTab('settings')}
        onUpdateControls={handleUpdateControls}
        onSpawnDrones={handleSpawnSwarm}
        dataMode={dataMode}
        connectionStatus={connectionStatus}
      />

      {/* Body Area with Sidebar and Main Content */}
      <div className="flex-1 flex overflow-hidden pt-14">
        {/* Navigation Sidebar */}
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          airborneCount={metrics.activeCount}
          activeFaultsCount={activeFaults.length}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        />

        {/* Content Container (Offset dynamically: ml-16 when collapsed, ml-64 when expanded) */}
        <main className={`flex-1 ${isSidebarCollapsed ? 'ml-14' : 'ml-56'} flex flex-col overflow-hidden relative transition-all duration-300 ease-out`}>
          {/* TAB: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="relative w-full h-full overflow-hidden flex">
              {/* Three.js 3D Viewport (Active in 3D WORLD or SPLIT modes) */}
              <div
                className={`relative h-full transition-all duration-300 ${
                  controls.viewportView === 'SPLIT'
                    ? 'w-1/2 border-r border-[#2A384A]'
                    : controls.viewportView === 'TACTICAL'
                    ? 'hidden'
                    : 'w-full'
                }`}
              >
                <ThreeCanvas
                  controls={controls}
                  onSelectDrone={handleSelectDrone}
                  className="w-full h-full"
                  onCameraModeChange={(mode) => handleUpdateControls({ cameraMode: mode })}
                  onUpdateControls={handleUpdateControls}
                />
              </div>

              {/* Tactical 2D Radar Map Viewport (Active in TACTICAL or SPLIT modes) */}
              {(controls.viewportView === 'TACTICAL' || controls.viewportView === 'SPLIT') && (
                <div
                  className={`relative h-full transition-all duration-300 ${
                    controls.viewportView === 'SPLIT' ? 'w-1/2' : 'w-full'
                  }`}
                >
                  <Tactical2DMapView
                    controls={controls}
                    selectedDrone={selectedDrone}
                    onSelectDrone={handleSelectDrone}
                    onUpdateControls={handleUpdateControls}
                  />
                </div>
              )}

              {/* Overview Cockpit Overlays (Floats over both 3D & 2D views) */}
              <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
                <OverviewView
                  metrics={metrics}
                  controls={controls}
                  selectedDrone={selectedDrone}
                  onUpdateControls={handleUpdateControls}
                  onSelectDrone={handleSelectDrone}
                  onExecuteProposal={handleExecuteProposal}
                  onSpawnDrones={handleSpawnSwarm}
                />
              </div>
            </div>
          )}

          {/* TAB: SWARM EXPLORER */}
          {activeTab === 'swarm' && (
            <div className="flex w-full h-full">
              {controls.viewportView === 'SPLIT' && (
                <div className="w-1/3 h-full border-r border-[#2A384A]">
                  <ThreeCanvas
                    controls={controls}
                    onSelectDrone={handleSelectDrone}
                    className="w-full h-full"
                    onCameraModeChange={(mode) => handleUpdateControls({ cameraMode: mode })}
                    onUpdateControls={handleUpdateControls}
                  />
                </div>
              )}
              <div className="flex-1 h-full overflow-hidden flex flex-col">
                <SwarmView
                  metrics={metrics}
                  drones={drones}
                  selectedDrone={selectedDrone}
                  onSelectDrone={handleSelectDrone}
                  onFocusDroneIn3D={handleFocusDroneIn3D}
                />
              </div>
            </div>
          )}

          {/* TAB: SCENARIOS */}
          {activeTab === 'scenarios' && (
            <ScenariosView
              currentScenario={activeScenarioConfig}
              onSelectScenario={(scen: ScenarioConfig) => {
                simulationEngine.initScenario(scen.id);
                handleUpdateControls({ activeScenarioId: scen.id });
                showToast(`Loaded scenario: ${scen.name}`);
              }}
              onSpawnSwarm={(count: number) => {
                simulationEngine.initDrones(count);
                handleUpdateControls({ targetDroneCount: count });
                showToast(`Swarm re-initialized with ${count} units.`);
              }}
              droneCount={drones.length}
            />
          )}

          {/* TAB: ENVIRONMENT */}
          {activeTab === 'environment' && (
            <EnvironmentView
              activeScenarioId={controls.activeScenarioId}
              controls={controls}
              onUpdateControls={handleUpdateControls}
              onSelectScenario={(id: ScenarioId) => {
                simulationEngine.initScenario(id);
                handleUpdateControls({ activeScenarioId: id });
                showToast(`Atmospheric envelope synced with ${id}.`);
              }}
            />
          )}

          {/* TAB: FAULT INJECTION (CHAOS LABS) */}
          {activeTab === 'fault-injection' && (
            <FaultInjectionView
              activeFaults={activeFaults}
              onRefresh={() => {
                setActiveFaults([...simulationEngine.activeFaults]);
                setEvents([...simulationEngine.events]);
              }}
            />
          )}

          {/* TAB: LLM MISSION CONTROL */}
          {activeTab === 'llm-control' && (
            <LlmControlView onExecuteProposal={handleExecuteProposal} />
          )}

          {/* TAB: REPLAY */}
          {activeTab === 'replay' && (
            <ReplayView
              metrics={metrics}
              onExitToLive={() => {
                setActiveTab('overview');
                showToast('Returned to Live 60Hz Telemetry Stream.');
              }}
            />
          )}

          {/* TAB: METRICS & ANALYTICS */}
          {activeTab === 'metrics' && <MetricsView metrics={metrics} />}

          {/* TAB: EVENTS & AUDIT LOGS */}
          {activeTab === 'events-and-logs' && (
            <EventsLogsView
              events={events}
              onClearEvents={() => {
                simulationEngine.events = [];
                setEvents([]);
                showToast('Telemetry event buffer cleared.');
              }}
            />
          )}

          {/* TAB: SYSTEM SETTINGS */}
          {activeTab === 'settings' && <SettingsView />}
        </main>
      </div>
    </div>
  );
}
