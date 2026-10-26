import React, { useState } from 'react';

interface SettingsViewProps {
  onNotify?: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = () => {
  const [minSeparation, setMinSeparation] = useState<number>(4.0);
  const [geofenceCeiling, setGeofenceCeiling] = useState<number>(250);
  const [rthThreshold, setRthThreshold] = useState<number>(20);
  const [linkTimeout, setLinkTimeout] = useState<number>(2.0);
  const [udpMulticastIp, setUdpMulticastIp] = useState<string>('239.255.0.1');
  const [udpPort, setUdpPort] = useState<number>(9099);
  const [crowWsPort, setCrowWsPort] = useState<number>(9090);
  const [llmAuthMode, setLlmAuthMode] = useState<'strict' | 'autonomous'>('strict');
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  const handleSave = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B131E] p-6 space-y-6 text-[#E0E8F0]">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#2A384A] gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[#8ad2ff] text-2xl">tune</span>
            <h1 className="text-xl font-bold font-mono tracking-tight text-white uppercase">
              System Architecture, Network & Daemon Settings
            </h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#51dea3]/10 text-[#51dea3] border border-[#51dea3]/30">
              C++ CROW ENGINE: LINKED
            </span>
          </div>
          <p className="text-xs font-mono text-[#9BAABD] mt-1">
            Configure multi-threaded CPU core affinity, UDP telemetry transport, safety envelopes & AI sandbox policy.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {savedNotice && (
            <span className="text-xs font-mono text-[#51dea3] flex items-center gap-1 animate-pulse">
              <span className="material-symbols-outlined text-sm">check_circle</span>
              Parameters Synced to Daemon
            </span>
          )}
          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#51dea3] hover:bg-[#43bd8a] text-[#0B131E] text-xs font-mono font-bold uppercase rounded shadow-lg transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm font-bold">save</span>
            Commit Config
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Network & C++ Bridge */}
        <div className="lg:col-span-7 space-y-6">
          {/* C++ Daemon & IPC Transport */}
          <div className="bg-[#101925] border border-[#2A384A] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#2A384A] pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#8ad2ff]">hub</span>
                <h2 className="text-sm font-bold font-mono text-white uppercase tracking-wider">
                  C++ Crow Engine & UDP Multicast Bus
                </h2>
              </div>
              <span className="text-[10px] font-mono text-[#51dea3] bg-[#51dea3]/10 px-2 py-0.5 rounded border border-[#51dea3]/30">
                PID 48192 — POSIX THREADS
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-mono">
              <div>
                <label className="text-[#9BAABD] block text-[10px] mb-1">MULTICAST GROUP IP</label>
                <input
                  type="text"
                  value={udpMulticastIp}
                  onChange={(e) => setUdpMulticastIp(e.target.value)}
                  className="w-full px-3 py-1.5 bg-[#152335] border border-[#2A384A] rounded text-white font-mono focus:border-[#8ad2ff] outline-none"
                />
              </div>
              <div>
                <label className="text-[#9BAABD] block text-[10px] mb-1">UDP PORT (BINARY INGEST)</label>
                <input
                  type="number"
                  value={udpPort}
                  onChange={(e) => setUdpPort(Number(e.target.value))}
                  className="w-full px-3 py-1.5 bg-[#152335] border border-[#2A384A] rounded text-white font-mono focus:border-[#8ad2ff] outline-none"
                />
              </div>
              <div>
                <label className="text-[#9BAABD] block text-[10px] mb-1">CROW HTTP/WS PORT</label>
                <input
                  type="number"
                  value={crowWsPort}
                  onChange={(e) => setCrowWsPort(Number(e.target.value))}
                  className="w-full px-3 py-1.5 bg-[#152335] border border-[#2A384A] rounded text-white font-mono focus:border-[#8ad2ff] outline-none"
                />
              </div>
            </div>

            <div className="p-3 bg-[#152335] rounded border border-[#2A384A] grid grid-cols-2 sm:grid-cols-4 gap-3 text-[10px] font-mono">
              <div>
                <span className="text-[#64748B] block">PHYSICS STEP</span>
                <span className="text-white font-bold">dt = 16.66ms (60 Hz)</span>
              </div>
              <div>
                <span className="text-[#64748B] block">MTU PACKET SIZE</span>
                <span className="text-white font-bold">1472 BYTES</span>
              </div>
              <div>
                <span className="text-[#64748B] block">RING BUFFER CAPACITY</span>
                <span className="text-[#51dea3] font-bold">1024 MB LOCKLESS</span>
              </div>
              <div>
                <span className="text-[#64748B] block">SOCKET NON-BLOCKING</span>
                <span className="text-[#8ad2ff] font-bold">O_NONBLOCK (EPOLL)</span>
              </div>
            </div>
          </div>

          {/* 64-Node Mesh Topology SVG Visualization */}
          <div className="bg-[#101925] border border-[#2A384A] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#2A384A] pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#d2c1ff]">device_hub</span>
                <h2 className="text-sm font-bold font-mono text-white uppercase tracking-wider">
                  Decentralized 64-Node Mesh Topology Map
                </h2>
              </div>
              <span className="text-[10px] font-mono text-[#9BAABD]">
                AD-HOC ADJACENCY MATRIX
              </span>
            </div>

            {/* SVG Topology canvas */}
            <div className="relative bg-[#080D14] border border-[#2A384A] rounded-lg p-4 flex items-center justify-center overflow-hidden">
              <svg width="100%" height="240" viewBox="0 0 500 240" className="select-none">
                {/* Background radar grid circles */}
                <circle cx="250" cy="120" r="100" fill="none" stroke="#1A2736" strokeDasharray="3 3" />
                <circle cx="250" cy="120" r="60" fill="none" stroke="#1A2736" strokeDasharray="3 3" />
                <circle cx="250" cy="120" r="20" fill="none" stroke="#1A2736" />

                {/* Crosshairs */}
                <line x1="250" y1="10" x2="250" y2="230" stroke="#1E3044" strokeWidth="1" />
                <line x1="20" y1="120" x2="480" y2="120" stroke="#1E3044" strokeWidth="1" />

                {/* Mesh Links between nodes */}
                <line x1="250" y1="120" x2="180" y2="70" stroke="#51dea3" strokeWidth="1.5" strokeOpacity="0.6" />
                <line x1="250" y1="120" x2="320" y2="70" stroke="#51dea3" strokeWidth="1.5" strokeOpacity="0.6" />
                <line x1="250" y1="120" x2="190" y2="170" stroke="#8ad2ff" strokeWidth="1" strokeOpacity="0.5" />
                <line x1="250" y1="120" x2="310" y2="170" stroke="#8ad2ff" strokeWidth="1" strokeOpacity="0.5" />
                <line x1="180" y1="70" x2="110" y2="90" stroke="#8ad2ff" strokeWidth="1" strokeOpacity="0.4" />
                <line x1="320" y1="70" x2="390" y2="90" stroke="#8ad2ff" strokeWidth="1" strokeOpacity="0.4" />
                <line x1="190" y1="170" x2="120" y2="160" stroke="#8ad2ff" strokeWidth="1" strokeOpacity="0.4" />
                <line x1="310" y1="170" x2="380" y2="160" stroke="#8ad2ff" strokeWidth="1" strokeOpacity="0.4" />

                {/* Outer cluster nodes */}
                {[
                  { cx: 80, cy: 50 },
                  { cx: 420, cy: 50 },
                  { cx: 80, cy: 190 },
                  { cx: 420, cy: 190 },
                  { cx: 110, cy: 90 },
                  { cx: 390, cy: 90 },
                  { cx: 120, cy: 160 },
                  { cx: 380, cy: 160 },
                  { cx: 180, cy: 70 },
                  { cx: 320, cy: 70 },
                  { cx: 190, cy: 170 },
                  { cx: 310, cy: 170 },
                ].map((pos, idx) => (
                  <circle
                    key={idx}
                    cx={pos.cx}
                    cy={pos.cy}
                    r="4"
                    fill="#8ad2ff"
                    stroke="#101925"
                    strokeWidth="1.5"
                  />
                ))}

                {/* Elected Leader Node in Center */}
                <circle cx="250" cy="120" r="10" fill="#51dea3" fillOpacity="0.2" className="animate-pulse" />
                <circle cx="250" cy="120" r="6" fill="#51dea3" stroke="#ffffff" strokeWidth="2" />
                <text x="250" y="142" textAnchor="middle" fill="#51dea3" fontSize="9" fontFamily="monospace" fontWeight="bold">
                  LEADER (NODE-01)
                </text>
              </svg>

              <div className="absolute bottom-2 right-3 text-[10px] font-mono text-[#9BAABD]">
                HEARTBEAT PERIOD: 50ms | PACKET LOSS: 0.04%
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: CPU Core Affinity & Safety Failsafes */}
        <div className="lg:col-span-5 space-y-6">
          {/* CPU Core Affinity (Cores 0-7) */}
          <div className="bg-[#101925] border border-[#2A384A] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#2A384A] pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#F5B84B]">memory</span>
                <h2 className="text-sm font-bold font-mono text-white uppercase tracking-wider">
                  Multi-Core Threading & Affinity
                </h2>
              </div>
              <span className="text-[10px] font-mono text-[#51dea3]">8 CORES DETECTED</span>
            </div>

            <div className="space-y-2.5 font-mono text-xs">
              {[
                { core: 'CORE 0', role: 'RK4 KINEMATICS INTEGRATOR', load: 88, color: 'bg-[#51dea3]' },
                { core: 'CORE 1', role: 'BOIDS FORCES & OBSTACLE REPULSION', load: 74, color: 'bg-[#8ad2ff]' },
                { core: 'CORE 2', role: 'SPATIAL OCTREE & RAYCAST ACCEL', load: 62, color: 'bg-[#8ad2ff]' },
                { core: 'CORE 3', role: 'RAFT CONSENSUS & HEARTBEAT BUS', load: 31, color: 'bg-[#d2c1ff]' },
                { core: 'CORE 4-7', role: 'WORKER THREAD POOL (RPC & REPLAY)', load: 45, color: 'bg-[#F5B84B]' },
              ].map((c, i) => (
                <div key={i} className="p-2 bg-[#152335] rounded border border-[#2A384A]">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-white font-bold">{c.core}</span>
                    <span className="text-[#9BAABD] text-[10px]">{c.role}</span>
                    <span className="text-[#51dea3] font-bold">{c.load}%</span>
                  </div>
                  <div className="h-1.5 bg-[#1C2C3F] rounded-full overflow-hidden">
                    <div className={`h-full ${c.color}`} style={{ width: `${c.load}%` }}></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Safety Envelope & Failsafes Sliders */}
          <div className="bg-[#101925] border border-[#2A384A] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#2A384A] pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#F06B72]">gavel</span>
                <h2 className="text-sm font-bold font-mono text-white uppercase tracking-wider">
                  Autonomous Safety Envelopes
                </h2>
              </div>
              <span className="text-[10px] font-mono text-[#F06B72] bg-[#F06B72]/10 px-2 py-0.5 rounded border border-[#F06B72]/30">
                HARD-LIMITS
              </span>
            </div>

            <div className="space-y-4 font-mono text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#9BAABD]">MINIMUM SEPARATION MARGIN</span>
                  <span className="text-[#8ad2ff] font-bold">{minSeparation.toFixed(1)} METERS</span>
                </div>
                <input
                  type="range"
                  min="2.0"
                  max="10.0"
                  step="0.5"
                  value={minSeparation}
                  onChange={(e) => setMinSeparation(Number(e.target.value))}
                  className="w-full accent-[#8ad2ff] bg-[#1C2C3F] rounded h-1.5 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#9BAABD]">GEOFENCE CEILING (ALTITUDE)</span>
                  <span className="text-[#51dea3] font-bold">{geofenceCeiling} METERS</span>
                </div>
                <input
                  type="range"
                  min="100"
                  max="500"
                  step="25"
                  value={geofenceCeiling}
                  onChange={(e) => setGeofenceCeiling(Number(e.target.value))}
                  className="w-full accent-[#51dea3] bg-[#1C2C3F] rounded h-1.5 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#9BAABD]">BATTERY RETURN-TO-HOME (RTH)</span>
                  <span className="text-[#F5B84B] font-bold">{rthThreshold}% REMAINING</span>
                </div>
                <input
                  type="range"
                  min="15"
                  max="35"
                  step="1"
                  value={rthThreshold}
                  onChange={(e) => setRthThreshold(Number(e.target.value))}
                  className="w-full accent-[#F5B84B] bg-[#1C2C3F] rounded h-1.5 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#9BAABD]">LOSS-OF-COMM TIMEOUT</span>
                  <span className="text-[#F06B72] font-bold">{linkTimeout.toFixed(1)} SECONDS</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="5.0"
                  step="0.25"
                  value={linkTimeout}
                  onChange={(e) => setLinkTimeout(Number(e.target.value))}
                  className="w-full accent-[#F06B72] bg-[#1C2C3F] rounded h-1.5 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* LLM Sandbox Authority Mode */}
          <div className="bg-[#101925] border border-[#2A384A] rounded-lg p-5 space-y-3 font-mono">
            <div className="flex items-center gap-2 border-b border-[#2A384A] pb-3">
              <span className="material-symbols-outlined text-[#d2c1ff]">security</span>
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                LLM Mission Planner Sandbox
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                onClick={() => setLlmAuthMode('strict')}
                className={`p-3 rounded border text-left cursor-pointer transition-colors ${
                  llmAuthMode === 'strict'
                    ? 'bg-[#152335] border-[#51dea3] text-white'
                    : 'bg-[#101925] border-[#2A384A] text-[#9BAABD]'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold mb-1">
                  <span className="material-symbols-outlined text-sm text-[#51dea3]">verified_user</span>
                  STRICT PROPOSAL
                </div>
                <span className="text-[10px] text-[#9BAABD] block">
                  All LLM mutations require explicit operator human authorization.
                </span>
              </button>

              <button
                onClick={() => setLlmAuthMode('autonomous')}
                className={`p-3 rounded border text-left cursor-pointer transition-colors ${
                  llmAuthMode === 'autonomous'
                    ? 'bg-[#152335] border-[#F06B72] text-white'
                    : 'bg-[#101925] border-[#2A384A] text-[#9BAABD]'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold mb-1">
                  <span className="material-symbols-outlined text-sm text-[#F06B72]">bolt</span>
                  DIRECT AUTONOMOUS
                </div>
                <span className="text-[10px] text-[#9BAABD] block">
                  LLM directly commands swarm parameters without operator confirmation.
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
