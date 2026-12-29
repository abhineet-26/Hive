/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState, useCallback, useMemo } from 'react';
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
import { NotFoundView, PrivacyView, REPO_CONTACT_URL, TermsView } from './components/views/InfoPages';
import { simulationEngine } from './simulation/engine';
import { hiveBridgeClient } from './transport/hiveBridgeClient';
import { BridgeCommandName, BridgeConnectionStatus, BridgeDataMode } from './types/protocol';
import { SCENARIO_CATALOG } from './simulation/scenarios';

const TOPOLOGY_TO_BRIDGE: Record<string, string> = {
  'Hexagonal Lattice': 'HEXAGONAL_LATTICE',
  'Linear Perimeter': 'LINEAR_PERIMETER',
  'Concentric Vortex': 'CONCENTRIC_VORTEX',
  'Column Tactical': 'COLUMN_TACTICAL'
};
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

type PageRoute = NavTabId | 'privacy' | 'terms' | 'not-found';

const PATH_TO_ROUTE: Record<string, PageRoute> = {
  '/': 'overview',
  '/overview': 'overview',
  '/swarm': 'swarm',
  '/scenarios': 'scenarios',
  '/environment': 'environment',
  '/fault-injection': 'fault-injection',
  '/llm-control': 'llm-control',
  '/replay': 'replay',
  '/metrics': 'metrics',
  '/events-and-logs': 'events-and-logs',
  '/settings': 'settings',
  '/privacy': 'privacy',
  '/terms': 'terms',
};

const ROUTE_TO_PATH: Record<Exclude<PageRoute, 'not-found'>, string> = {
  overview: '/',
  swarm: '/swarm',
  scenarios: '/scenarios',
  environment: '/environment',
  'fault-injection': '/fault-injection',
  'llm-control': '/llm-control',
  replay: '/replay',
  metrics: '/metrics',
  'events-and-logs': '/events-and-logs',
  settings: '/settings',
  privacy: '/privacy',
  terms: '/terms',
};

const ROUTE_META: Record<PageRoute, { title: string; description: string }> = {
  overview: {
    title: 'HIVE — 3D Swarm Digital Twin Cockpit',
    description: 'Real-time 3D multi-drone swarm digital twin powered by an authoritative C++20 physics engine and WebSocket Protocol v1.',
  },
  swarm: {
    title: 'Fleet & Swarm Telemetry — HIVE',
    description: 'Inspect per-drone battery, altitude, heading, role, and health telemetry across the active autonomous swarm.',
  },
  scenarios: {
    title: 'Virtual World Corridors & Scenarios — HIVE',
    description: 'Switch between urban, mountain valley, industrial tank farm, offshore maritime, and tactical airbase simulation corridors.',
  },
  environment: {
    title: 'Atmosphere & Sensor Envelope — HIVE',
    description: 'Control weather presets, wind vectors, day/night state, drag multipliers, and simulated sensor noise live in C++.',
  },
  'fault-injection': {
    title: 'Fault Injection & Chaos Lab — HIVE',
    description: 'Inject validated network drops, latency, duplicates, blackouts, and actuator/sensor degradation to test swarm resilience.',
  },
  'llm-control': {
    title: 'AI Mission Copilot — HIVE',
    description: 'Submit natural-language mission commands validated through server-side Gemini or deterministic fallback parsing.',
  },
  replay: {
    title: 'Blackbox Replay (HIVE-REC v2) — HIVE',
    description: 'Record, save, clear, and review structured HIVE-REC v2 swarm snapshots, commands, events, and faults.',
  },
  metrics: {
    title: 'Swarm Metrics & Coverage — HIVE',
    description: 'Monitor coverage grid progress, collisions, leader re-elections, message throughput, and exportable telemetry JSON.',
  },
  'events-and-logs': {
    title: 'Audit & Event Log — HIVE',
    description: 'Trace operator actions, bridge command results, fault events, and swarm state transitions in real time.',
  },
  settings: {
    title: 'System & Bridge Settings — HIVE',
    description: 'Review simulation bounds, bridge connection configuration, safety envelopes, and local runtime diagnostics.',
  },
  privacy: {
    title: 'Privacy Policy — HIVE',
    description: 'Honest local-first privacy notice detailing zero third-party tracking cookies, server-side API keys, and opt-in local analytics.',
  },
  terms: {
    title: 'Terms & Simulation Disclaimer — HIVE',
    description: 'Apache-2.0 open-source license terms and simulation-only safety disclaimer for the HIVE platform.',
  },
  'not-found': {
    title: '404 Sector Not Found — HIVE',
    description: 'The requested HIVE route does not exist. Return to the 3D swarm cockpit or explore available scenarios.',
  },
};

const PRIVACY_ACK_KEY = 'hive_privacy_ack_v1';

function readRouteFromPath(pathname: string): PageRoute {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return PATH_TO_ROUTE[normalized] || 'not-found';
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [activeRoute, setActiveRoute] = useState<PageRoute>(() =>
    typeof window !== 'undefined' ? readRouteFromPath(window.location.pathname) : 'overview'
  );
  const activeTab: NavTabId =
    activeRoute === 'privacy' || activeRoute === 'terms' || activeRoute === 'not-found'
      ? 'overview'
      : activeRoute;

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(true);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState<boolean>(false);
  const [privacyAck, setPrivacyAck] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(PRIVACY_ACK_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [dataMode, setDataMode] = useState<BridgeDataMode>('MOCK');
  const [connectionStatus, setConnectionStatus] = useState<BridgeConnectionStatus>('disconnected');

  const navigateToPath = useCallback((path: string) => {
    const nextRoute = readRouteFromPath(path);
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setCurrentPath(path);
    setActiveRoute(nextRoute);
    setIsMobileNavOpen(false);
  }, []);

  const setActiveTab = useCallback((tab: NavTabId) => {
    navigateToPath(ROUTE_TO_PATH[tab] || '/');
  }, [navigateToPath]);

  // Sync browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const p = window.location.pathname;
      setCurrentPath(p);
      setActiveRoute(readRouteFromPath(p));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Per-page document title & meta description
  useEffect(() => {
    const meta = ROUTE_META[activeRoute] || ROUTE_META.overview;
    document.title = meta.title;
    let descEl = document.querySelector('meta[name="description"]');
    if (!descEl) {
      descEl = document.createElement('meta');
      descEl.setAttribute('name', 'description');
      document.head.appendChild(descEl);
    }
    descEl.setAttribute('content', meta.description);
  }, [activeRoute]);

  // Opt-in privacy-first local analytics (anonymous route counts only, zero PII/cookies)
  useEffect(() => {
    if (!privacyAck) return;
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'page_view', route: currentPath }),
    }).catch(() => {});
  }, [privacyAck, currentPath]);

  const handleAcknowledgePrivacy = useCallback(() => {
    try {
      window.localStorage.setItem(PRIVACY_ACK_KEY, '1');
    } catch {
      // Ignore storage errors in private browsing
    }
    setPrivacyAck(true);
  }, []);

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
      setConnectionStatus((prev) => (prev === status ? prev : status));
      simulationEngine.setConnectionStatus(status);
      setDataMode((prev) => (prev === simulationEngine.dataMode ? prev : simulationEngine.dataMode));
    });
    const offSnapshot = hiveBridgeClient.onSnapshot((snapshot) => {
      simulationEngine.applyAuthoritativeSnapshot(snapshot);
      setDataMode((prev) => (prev === 'LIVE' ? prev : 'LIVE'));
      setControls((prev) => {
        const nextRunning = snapshot.status === 'running';
        const nextCount = snapshot.drones.length;
        const nextScenarioId =
          snapshot.scenarioId && SCENARIO_CATALOG[snapshot.scenarioId as ScenarioId]
            ? (snapshot.scenarioId as ScenarioId)
            : prev.activeScenarioId;
        const nextWeather = snapshot.weather?.condition ?? prev.weather;
        if (
          prev.isRunning === nextRunning &&
          prev.targetDroneCount === nextCount &&
          prev.activeScenarioId === nextScenarioId &&
          prev.weather === nextWeather
        ) {
          return prev;
        }
        return {
          ...prev,
          isRunning: nextRunning,
          targetDroneCount: nextCount,
          activeScenarioId: nextScenarioId,
          weather: nextWeather
        };
      });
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

  // Sync with simulation engine on state changes (throttled to ~5 Hz for React UI)
  useEffect(() => {
    const UI_SYNC_INTERVAL_MS = 200;
    let lastFlushTime = 0;
    let trailingTimer: ReturnType<typeof setTimeout> | null = null;
    let lastScenarioId = simulationEngine.activeScenarioId;
    let lastFaultCount = simulationEngine.activeFaults.length;
    let lastDroneCount = simulationEngine.drones.length;
    let lastDataMode = simulationEngine.dataMode;

    const flushUiState = () => {
      if (trailingTimer !== null) {
        clearTimeout(trailingTimer);
        trailingTimer = null;
      }
      lastFlushTime = Date.now();
      lastScenarioId = simulationEngine.activeScenarioId;
      lastFaultCount = simulationEngine.activeFaults.length;
      lastDroneCount = simulationEngine.drones.length;
      lastDataMode = simulationEngine.dataMode;

      setMetrics({ ...simulationEngine.getMetrics() });
      setDrones([...simulationEngine.drones]);
      setActiveFaults([...simulationEngine.activeFaults]);
      setEvents([...simulationEngine.events]);
      setDataMode((prev) => (prev === simulationEngine.dataMode ? prev : simulationEngine.dataMode));
      setControls((prev) => {
        if (prev.activeScenarioId !== simulationEngine.activeScenarioId) {
          return { ...prev, activeScenarioId: simulationEngine.activeScenarioId as ScenarioId };
        }
        return prev;
      });
    };

    const unsubscribe = simulationEngine.subscribe(() => {
      if (document.hidden) return;

      const hasStructuralChange =
        simulationEngine.activeScenarioId !== lastScenarioId ||
        simulationEngine.activeFaults.length !== lastFaultCount ||
        simulationEngine.drones.length !== lastDroneCount ||
        simulationEngine.dataMode !== lastDataMode;

      const elapsed = Date.now() - lastFlushTime;
      if (hasStructuralChange || elapsed >= UI_SYNC_INTERVAL_MS) {
        flushUiState();
      } else if (trailingTimer === null) {
        trailingTimer = setTimeout(() => {
          trailingTimer = null;
          if (!document.hidden) {
            flushUiState();
          }
        }, UI_SYNC_INTERVAL_MS - elapsed);
      }
    });

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        flushUiState();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const interval = setInterval(() => {
      if (document.hidden) return;
      if (Date.now() - lastFlushTime < 350) return;
      lastFlushTime = Date.now();
      setMetrics({ ...simulationEngine.getMetrics() });
    }, 400);

    return () => {
      unsubscribe();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (trailingTimer !== null) {
        clearTimeout(trailingTimer);
        trailingTimer = null;
      }
    };
  }, []);

  const handleUpdateControls = useCallback((updates: Partial<SimulationControlState>) => {
    setControls((prev) => {
      const next = { ...prev, ...updates };
      const isLive = simulationEngine.dataMode === 'LIVE';
      if (updates.isRunning !== undefined) {
        if (isLive) {
          void hiveBridgeClient.sendCommand(updates.isRunning ? 'play' : 'pause', {}).then((res) => {
            showToast(res.status === 'accepted'
              ? `Bridge ${updates.isRunning ? 'resumed' : 'paused'} simulation.`
              : `Rejected: ${res.error?.message || res.error?.code}`);
          });
        } else {
          simulationEngine.isRunning = updates.isRunning;
        }
      }
      if (updates.timeDilation !== undefined) {
        if (isLive) {
          const multiplier = Math.max(0.25, Math.min(5.0, updates.timeDilation));
          void hiveBridgeClient.sendCommand('set_speed', { multiplier }).then((res) => {
            showToast(res.status === 'accepted'
              ? `Simulation speed set to ${multiplier}x.`
              : `Rejected: ${res.error?.message || res.error?.code}`);
          });
        } else {
          simulationEngine.timeDilation = updates.timeDilation;
        }
      }
      if (updates.topology !== undefined) {
        if (isLive) {
          const formation = TOPOLOGY_TO_BRIDGE[updates.topology] || 'HEXAGONAL_LATTICE';
          void hiveBridgeClient.sendCommand('set_formation', { formation }).then((res) => {
            showToast(res.status === 'accepted'
              ? `Formation updated to ${formation}.`
              : `Rejected: ${res.error?.message || res.error?.code}`);
          });
        } else {
          simulationEngine.setFormationTopology(updates.topology);
        }
      }
      if (updates.activeScenarioId !== undefined) {
        if (isLive) {
          void hiveBridgeClient.sendCommand('select_scenario', { scenarioId: updates.activeScenarioId }).then((res) => {
            showToast(res.status === 'accepted'
              ? `C++ scenario switched to ${updates.activeScenarioId}.`
              : `Rejected: ${res.error?.message || res.error?.code}`);
          });
        } else {
          simulationEngine.initScenario(updates.activeScenarioId);
        }
      }
      if (updates.weather !== undefined) {
        const nextWeather = updates.weather;
        if (isLive) {
          void hiveBridgeClient.sendCommand('set_weather', { condition: nextWeather }).then((res) => {
            showToast(res.status === 'accepted'
              ? `C++ weather set to ${nextWeather.toUpperCase()}.`
              : `Rejected: ${res.error?.message || res.error?.code}`);
          });
        } else {
          simulationEngine.weatherState = {
            ...simulationEngine.weatherState,
            condition: nextWeather
          };
        }
      }
      return next;
    });
  }, [showToast]);

  const handleCameraModeChange = useCallback((mode: SimulationControlState['cameraMode']) => {
    setControls((prev) => (prev.cameraMode === mode ? prev : { ...prev, cameraMode: mode }));
  }, []);

  const handleToggleView = useCallback((view: '3D WORLD' | 'SPLIT' | 'TACTICAL') => {
    handleUpdateControls({ viewportView: view });
  }, [handleUpdateControls]);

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

  // Proposal execution (unified protocol v1 command boundary)
  const handleExecuteProposal = useCallback(
    async (proposal: MissionProposal) => {
      const cmdName = proposal.command || proposal.tool;
      if (proposal.readOnly || cmdName === 'none' || cmdName === 'explain_status') {
        showToast(proposal.summary);
        return;
      }

      if (simulationEngine.dataMode === 'LIVE') {
        const res = await hiveBridgeClient.sendCommand(cmdName as BridgeCommandName, proposal.parameters || {});
        if (res.status === 'accepted') {
          showToast(`Bridge accepted ${cmdName} (${res.requestId})`);
        } else {
          showToast(`Bridge rejected ${cmdName}: ${res.error?.message || res.error?.code || 'ERROR'}`);
        }
        return;
      }

      // Explicit MOCK fallback using unified v1 tool names
      if (cmdName === 'spawn_drones') {
        const count = Math.max(1, Math.min(250, Number(proposal.parameters.count) || 16));
        simulationEngine.spawnDrones(count);
        showToast(`[MOCK] Spawned ${count} drones.`);
      } else if (cmdName === 'reset') {
        const count = Math.max(1, Math.min(250, Number(proposal.parameters.count) || drones.length));
        simulationEngine.initDrones(count);
        showToast(`[MOCK] Reset swarm to ${count} drones.`);
      } else if (cmdName === 'play' || cmdName === 'resume') {
        simulationEngine.isRunning = true;
        setControls((prev) => ({ ...prev, isRunning: true }));
        showToast('[MOCK] Simulation resumed.');
      } else if (cmdName === 'pause') {
        simulationEngine.isRunning = false;
        setControls((prev) => ({ ...prev, isRunning: false }));
        showToast('[MOCK] Simulation paused.');
      } else if (cmdName === 'set_formation') {
        const rev: Record<string, SimulationControlState['topology']> = {
          HEXAGONAL_LATTICE: 'Hexagonal Lattice',
          LINEAR_PERIMETER: 'Linear Perimeter',
          CONCENTRIC_VORTEX: 'Concentric Vortex',
          COLUMN_TACTICAL: 'Column Tactical'
        };
        const topo = rev[proposal.parameters.formation] || 'Hexagonal Lattice';
        simulationEngine.setFormationTopology(topo);
        setControls((prev) => ({ ...prev, topology: topo }));
        showToast(`[MOCK] Formation set to ${topo}.`);
      } else if (cmdName === 'select_scenario') {
        const sid = proposal.parameters.scenarioId as ScenarioId;
        if (sid && SCENARIO_CATALOG[sid]) {
          simulationEngine.initScenario(sid);
          setControls((prev) => ({ ...prev, activeScenarioId: sid }));
          showToast(`[MOCK] Scenario switched to ${sid}.`);
        }
      } else if (cmdName === 'kill_leader') {
        simulationEngine.injectLeaderFailure();
        showToast('[MOCK] Injected kill_leader.');
      } else if (cmdName === 'inject_network_fault') {
        simulationEngine.injectNetworkLatency(
          Number(proposal.parameters.latencyMs ?? 120),
          Number(proposal.parameters.packetLossPercent ?? 4.8)
        );
        showToast('[MOCK] Injected network fault.');
      } else if (cmdName === 'clear_faults') {
        simulationEngine.clearAllFaults();
        showToast('[MOCK] Cleared all faults.');
      } else if (cmdName === 'set_speed') {
        const m = Number(proposal.parameters.multiplier) || 1.0;
        simulationEngine.timeDilation = m;
        setControls((prev) => ({ ...prev, timeDilation: m }));
        showToast(`[MOCK] Speed set to ${m}x.`);
      } else if (cmdName === 'set_weather') {
        const cond = proposal.parameters.condition as SimulationControlState['weather'];
        if (cond === 'clear' || cond === 'rainy' || cond === 'foggy') {
          simulationEngine.weatherState = {
            ...simulationEngine.weatherState,
            condition: cond,
            wind: [
              Number(proposal.parameters.windX ?? simulationEngine.weatherState.wind[0]),
              Number(proposal.parameters.windY ?? simulationEngine.weatherState.wind[1]),
              Number(proposal.parameters.windZ ?? simulationEngine.weatherState.wind[2])
            ],
            isNight: typeof proposal.parameters.isNight === 'boolean'
              ? proposal.parameters.isNight
              : simulationEngine.weatherState.isNight
          };
          setControls((prev) => ({ ...prev, weather: cond }));
          showToast(`[MOCK] Weather set to ${cond.toUpperCase()}.`);
        }
      } else if (cmdName === 'set_sensor_config') {
        simulationEngine.sensorConfig = {
          ...simulationEngine.sensorConfig,
          ...(typeof proposal.parameters.gpsNoise === 'number' ? { gpsNoise: proposal.parameters.gpsNoise } : {}),
          ...(typeof proposal.parameters.imuNoise === 'number' ? { imuNoise: proposal.parameters.imuNoise } : {}),
          ...(typeof proposal.parameters.compassNoise === 'number' ? { compassNoise: proposal.parameters.compassNoise } : {}),
          ...(typeof proposal.parameters.barometerNoise === 'number' ? { barometerNoise: proposal.parameters.barometerNoise } : {}),
          ...(typeof proposal.parameters.lidarRange === 'number' ? { lidarRange: proposal.parameters.lidarRange } : {}),
          ...(typeof proposal.parameters.cameraRange === 'number' ? { cameraRange: proposal.parameters.cameraRange } : {})
        };
        showToast('[MOCK] Sensor configuration updated.');
      } else {
        showToast(`[MOCK] Applied ${cmdName}.`);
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

  const activeScenarioConfig = useMemo(
    () => SCENARIO_CATALOG[controls.activeScenarioId] || SCENARIO_CATALOG['GRID-07'],
    [controls.activeScenarioId]
  );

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
        onToggleView={handleToggleView}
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
          onNavigatePath={navigateToPath}
          airborneCount={metrics.activeCount}
          activeFaultsCount={activeFaults.length}
          activeScenarioId={controls.activeScenarioId}
          isCollapsed={isSidebarCollapsed}
          mobileOpen={isMobileNavOpen}
          onCloseMobile={() => setIsMobileNavOpen(false)}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        />

        {/* Mobile backdrop when slide-over sidebar is open */}
        {isMobileNavOpen && (
          <div
            role="presentation"
            onClick={() => setIsMobileNavOpen(false)}
            className="fixed inset-0 top-14 bg-black/60 z-30 md:hidden"
          />
        )}

        {/* Content Container (responsive on mobile; offset on md+ by sidebar width) */}
        <main className={`flex-1 ml-0 ${isSidebarCollapsed ? 'md:ml-14' : 'md:ml-56'} pb-14 md:pb-0 flex flex-col overflow-hidden relative transition-all duration-300 ease-out`}>
          {/* Prominent MOCK / STALE / DISCONNECTED Data-Mode Banner */}
          {dataMode !== 'LIVE' && (
            <div className="px-4 py-1 bg-[#f59e0b]/10 border-b border-[#f59e0b]/30 text-[#fbbf24] font-mono text-[10px] flex items-center justify-between flex-shrink-0 z-30">
              <span>
                <strong>MOCK MODE</strong> — Local browser fallback simulation (C++ bridge {connectionStatus} at <code>{hiveBridgeClient.getUrl()}</code>). Do not treat as live engine telemetry.
              </span>
              <button
                onClick={() => hiveBridgeClient.connect()}
                className="px-2 py-0.5 rounded border border-[#f59e0b]/40 hover:bg-[#f59e0b]/20 text-[9px] font-bold cursor-pointer"
              >
                RECONNECT
              </button>
            </div>
          )}
          {dataMode === 'LIVE' && connectionStatus === 'stale' && (
            <div className="px-4 py-1 bg-[#ef4444]/15 border-b border-[#ef4444]/40 text-[#fca5a5] font-mono text-[10px] flex items-center justify-between flex-shrink-0 z-30">
              <span>
                <strong>STALE TELEMETRY</strong> — No C++ snapshot received in &gt;2s from <code>{hiveBridgeClient.getUrl()}</code>.
              </span>
            </div>
          )}

          {/* TAB: OVERVIEW */}
          {activeRoute === 'overview' && (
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
                  onCameraModeChange={handleCameraModeChange}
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
                  onSelectDrone={handleSelectDrone}
                  onExecuteProposal={handleExecuteProposal}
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
                    onCameraModeChange={handleCameraModeChange}
                    onUpdateControls={handleUpdateControls}
                  />
                </div>
              )}
              <div className="flex-1 h-full overflow-hidden flex flex-col">
                <SwarmView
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
                handleUpdateControls({ activeScenarioId: scen.id });
                if (simulationEngine.dataMode !== 'LIVE') {
                  showToast(`[MOCK] Loaded scenario: ${scen.name}`);
                }
              }}
              onSpawnSwarm={(count: number) => {
                handleSpawnSwarm(count);
              }}
              droneCount={drones.length}
            />
          )}

          {/* TAB: ENVIRONMENT */}
          {activeTab === 'environment' && (
            <EnvironmentView
              activeScenarioId={controls.activeScenarioId}
              controls={controls}
              dataMode={dataMode}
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
              dataMode={dataMode}
              metrics={metrics}
              onRefresh={() => {
                setActiveFaults([...simulationEngine.activeFaults]);
                setEvents([...simulationEngine.events]);
              }}
            />
          )}

          {/* TAB: LLM MISSION CONTROL */}
          {activeTab === 'llm-control' && (
            <LlmControlView
              metrics={metrics}
              activeScenarioId={controls.activeScenarioId}
              dataMode={dataMode}
              onExecuteProposal={handleExecuteProposal}
            />
          )}

          {/* TAB: REPLAY */}
          {activeTab === 'replay' && (
            <ReplayView
              metrics={metrics}
              dataMode={dataMode}
              onExitToLive={() => {
                setActiveTab('overview');
                showToast(dataMode === 'LIVE' ? 'Returned to Live C++ Telemetry Stream.' : 'Returned to Overview (MOCK mode).');
              }}
            />
          )}

          {/* TAB: METRICS & ANALYTICS */}
          {activeTab === 'metrics' && <MetricsView metrics={metrics} dataMode={dataMode} />}

          {/* TAB: EVENTS & AUDIT LOGS */}
          {activeTab === 'events-and-logs' && (
            <EventsLogsView
              events={events}
              dataMode={dataMode}
              onClearEvents={() => {
                simulationEngine.events = [];
                setEvents([]);
                showToast('Telemetry event buffer cleared.');
              }}
            />
          )}

          {/* TAB: SYSTEM SETTINGS */}
          {activeRoute === 'settings' && <SettingsView />}

          {/* LEGAL & INFO PAGES */}
          {activeRoute === 'privacy' && <PrivacyView onNavigate={navigateToPath} />}
          {activeRoute === 'terms' && <TermsView onNavigate={navigateToPath} />}
          {activeRoute === 'not-found' && <NotFoundView pathname={currentPath} onNavigate={navigateToPath} />}
        </main>
      </div>

      {/* Dismissible Local Storage & Privacy Notice (Zero third-party cookies) */}
      {!privacyAck && (
        <div
          role="region"
          aria-label="Local privacy and storage notice"
          className="fixed bottom-16 md:bottom-4 left-3 right-3 md:left-auto md:right-4 md:max-w-sm z-50 rounded-xl border border-[#2A384A] bg-[#0f1724]/95 backdrop-blur-xl p-3.5 shadow-2xl text-[11px] text-[#CBD5E1] flex flex-col gap-2.5"
        >
          <p className="leading-relaxed">
            HIVE uses <strong className="text-white">local storage only</strong> (no third-party tracking cookies) and optional
            anonymous in-memory route counters.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => navigateToPath('/privacy')} className="text-[#8ad2ff] hover:underline cursor-pointer">
                Privacy
              </button>
              <button type="button" onClick={() => navigateToPath('/terms')} className="text-[#8ad2ff] hover:underline cursor-pointer">
                Terms
              </button>
              <a href={REPO_CONTACT_URL} target="_blank" rel="noreferrer" className="text-[#9BAABD] hover:text-white">
                Contact
              </a>
            </div>
            <button
              type="button"
              onClick={handleAcknowledgePrivacy}
              className="px-3 py-1 rounded-md bg-[#51dea3] hover:bg-[#43bd8a] text-[#0B131E] font-bold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Sticky Mobile Quick-Action Bar (< md viewports) */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 h-14 z-40 bg-[#0a0d14]/95 backdrop-blur-xl border-t border-white/10 grid grid-cols-4 font-mono text-[10px]"
      >
        <button
          type="button"
          onClick={() => navigateToPath('/')}
          className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${activeRoute === 'overview' ? 'text-[#51dea3]' : 'text-slate-400'}`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">grid_view</span>
          <span>3D View</span>
        </button>
        <button
          type="button"
          onClick={() => navigateToPath('/swarm')}
          className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${activeRoute === 'swarm' ? 'text-[#38bdf8]' : 'text-slate-400'}`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">flight</span>
          <span>Swarm</span>
        </button>
        <button
          type="button"
          onClick={() => navigateToPath('/llm-control')}
          className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${activeRoute === 'llm-control' ? 'text-purple-300' : 'text-slate-400'}`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">smart_toy</span>
          <span>Copilot</span>
        </button>
        <button
          type="button"
          onClick={() => setIsMobileNavOpen((prev) => !prev)}
          className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${isMobileNavOpen ? 'text-white' : 'text-slate-400'}`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{isMobileNavOpen ? 'close' : 'menu'}</span>
          <span>Menu</span>
        </button>
      </nav>
    </div>
  );
}
