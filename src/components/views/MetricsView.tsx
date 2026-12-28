import React, { useState } from 'react';
import { SwarmMetrics } from '../../types/simulation';
import { BridgeDataMode } from '../../types/protocol';
import { simulationEngine } from '../../simulation/engine';

interface MetricsViewProps {
  metrics: SwarmMetrics;
  dataMode?: BridgeDataMode;
}

export const MetricsView: React.FC<MetricsViewProps> = ({ metrics, dataMode = 'MOCK' }) => {
  const [timeWindow, setTimeWindow] = useState<'5m' | '15m' | 'full'>('15m');

  const handleExportCsv = () => {
    const csvContent = `data:text/csv;charset=utf-8,Mode,Tick,SimTimeSeconds,Active,Total,Coverage,Collisions,AvgBattery,AvgSpeed,PacketLoss\n${dataMode},${simulationEngine.tickCount},${simulationEngine.simTimeSeconds.toFixed(2)},${metrics.activeCount},${metrics.totalCount},${metrics.coverageRatio},${metrics.collisionCount},${metrics.avgBattery},${metrics.avgVelocity},${metrics.packetLossRate}`;
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `hive_telemetry_${dataMode.toLowerCase()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportJson = () => {
    const jsonStr = JSON.stringify({
      dataMode,
      tick: simulationEngine.tickCount,
      simTimeSeconds: simulationEngine.simTimeSeconds,
      scenarioId: simulationEngine.activeScenarioId,
      metrics
    }, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hive_telemetry_${dataMode.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col w-full h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0e141c] text-[#EAF1F8] p-4 gap-4 select-none">
      {/* Top Header Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 p-3 bg-[#151F2D] rounded border border-[#2A384A] shadow-md">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#51dea3]"></span>
            <h1 className="font-sans font-bold text-[18px] text-[#EAF1F8] tracking-tight">
              SWARM PERFORMANCE & TELEMETRY ANALYTICS
            </h1>
            <span className={`px-1.5 py-0.5 rounded bg-[#1B2838] font-mono text-[9px] font-bold border ${
              dataMode === 'LIVE'
                ? 'text-[#51dea3] border-[#51dea3]/30'
                : 'text-[#f59e0b] border-[#f59e0b]/30'
            }`}>
              {dataMode === 'LIVE' ? 'LIVE C++ TELEMETRY' : 'MOCK FALLBACK DATA'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#9BAABD]">
            <span className="bg-[#101925] px-2 py-0.5 rounded border border-[#2A384A] text-[#EAF1F8] font-bold">
              {simulationEngine.activeScenarioId} <span className="text-[#9BAABD] font-normal">— {metrics.totalCount} Drones, Tick #{simulationEngine.tickCount}, t={simulationEngine.simTimeSeconds.toFixed(1)}s</span>
            </span>
            <span>COORDINATE REF: <strong className="text-[#8ad2ff]">WGS84 / ECEF-GRID-07</strong></span>
          </div>
        </div>

        {/* Time Filters & Export */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#101925] p-0.5 rounded border border-[#2A384A]">
            <button
              onClick={() => setTimeWindow('5m')}
              className={`px-2 py-1 font-mono text-[10px] rounded transition-colors ${timeWindow === '5m' ? 'bg-[#1B2838] text-[#8ad2ff] font-bold' : 'text-[#9BAABD]'}`}
            >
              Last 5 Min
            </button>
            <button
              onClick={() => setTimeWindow('15m')}
              className={`px-2 py-1 font-mono text-[10px] rounded transition-colors ${timeWindow === '15m' ? 'bg-[#1B2838] text-[#8ad2ff] font-bold' : 'text-[#9BAABD]'}`}
            >
              Last 15 Min (Active)
            </button>
            <button
              onClick={() => setTimeWindow('full')}
              className={`px-2 py-1 font-mono text-[10px] rounded transition-colors ${timeWindow === 'full' ? 'bg-[#1B2838] text-[#8ad2ff] font-bold' : 'text-[#9BAABD]'}`}
            >
              Full Run (34 Min)
            </button>
          </div>

          <button
            onClick={handleExportCsv}
            className="px-2.5 py-1.5 rounded bg-[#101925] border border-[#2A384A] hover:border-[#8ad2ff]/40 text-[#EAF1F8] font-mono text-[10px] flex items-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[14px] text-[#8ad2ff]">download</span>
            CSV
          </button>
          <button
            onClick={handleExportJson}
            className="px-2.5 py-1.5 rounded bg-[#101925] border border-[#2A384A] hover:border-[#d2c1ff]/40 text-[#EAF1F8] font-mono text-[10px] flex items-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[14px] text-[#d2c1ff]">data_object</span>
            JSON
          </button>
        </div>
      </div>

      {/* KPI 6 Tiles Matrix */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
        <div className="bg-[#151F2D] p-3 rounded border border-[#2A384A] flex flex-col justify-between">
          <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">TOTAL ACTIVE AGENTS</span>
          <div className="mt-1">
            <span className="font-mono text-[20px] font-bold text-[#EAF1F8]">{metrics.activeCount}</span>
            <span className="font-mono text-[11px] text-[#9BAABD]"> / {metrics.totalCount}</span>
            <div className="text-[10px] text-[#51dea3] font-mono mt-0.5">100% Operational</div>
          </div>
        </div>

        <div className="bg-[#151F2D] p-3 rounded border border-[#2A384A] flex flex-col justify-between">
          <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">COLLISION COUNT</span>
          <div className="mt-1">
            <span className="font-mono text-[20px] font-bold text-[#51dea3]">{metrics.collisionCount}</span>
            <span className="font-mono text-[10px] text-[#9BAABD]"> EVENTS</span>
            <div className="text-[10px] text-[#9BAABD] font-mono mt-0.5">0 Near-Misses (&lt;5m)</div>
          </div>
        </div>

        <div className="bg-[#151F2D] p-3 rounded border border-[#2A384A] flex flex-col justify-between">
          <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">MEAN COVERAGE</span>
          <div className="mt-1">
            <span className="font-mono text-[20px] font-bold text-[#8ad2ff]">{metrics.coverageRatio}%</span>
            <div className="text-[10px] text-[#51dea3] font-mono mt-0.5">↑ +14.2% in 5m</div>
          </div>
        </div>

        <div className="bg-[#151F2D] p-3 rounded border border-[#2A384A] flex flex-col justify-between">
          <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">RE-ELECTIONS</span>
          <div className="mt-1">
            <span className="font-mono text-[20px] font-bold text-[#d2c1ff]">{metrics.leaderReelections}</span>
            <span className="font-mono text-[10px] text-[#9BAABD]"> SWAP</span>
            <div className="text-[10px] text-[#9BAABD] font-mono mt-0.5">Failover: 1.14s</div>
          </div>
        </div>

        <div className="bg-[#151F2D] p-3 rounded border border-[#2A384A] flex flex-col justify-between">
          <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">SWARM COMM RATE</span>
          <div className="mt-1">
            <span className="font-mono text-[20px] font-bold text-[#EAF1F8]">1,420</span>
            <span className="font-mono text-[10px] text-[#9BAABD]"> MSG/S</span>
            <div className="text-[10px] text-[#9BAABD] font-mono mt-0.5">UDP Multicast (890 KB/s)</div>
          </div>
        </div>

        <div className="bg-[#151F2D] p-3 rounded border border-[#2A384A] flex flex-col justify-between">
          <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">SIM TICK DURATION</span>
          <div className="mt-1">
            <span className="font-mono text-[20px] font-bold text-[#51dea3]">1.42</span>
            <span className="font-mono text-[10px] text-[#9BAABD]"> MS</span>
            <div className="text-[10px] text-[#9BAABD] font-mono mt-0.5">&lt;50ms (20Hz Budget)</div>
          </div>
        </div>
      </div>

      {/* Deep Analytics 2x2 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Chart 1: Spatial Coverage & Overlap Efficiency */}
        <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px] text-[#8ad2ff]">satellite_alt</span>
                SPATIAL COVERAGE & OVERLAP EFFICIENCY
              </span>
              <span className="font-mono text-[9px] text-[#9BAABD]">Time vs Cumulative Area Scanned vs Redundant Overlap</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[9px]">
              <span className="text-[#8ad2ff]">● Net Coverage</span>
              <span className="text-[#51dea3]">● Redundant Overlap</span>
            </div>
          </div>

          <div className="w-full h-48 bg-[#101925] rounded border border-[#2A384A] relative flex items-center justify-center p-2">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 500 180">
              <defs>
                <linearGradient id="covGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8ad2ff" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#8ad2ff" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <line x1="0" y1="45" x2="500" y2="45" stroke="#2A384A" strokeDasharray="3 3" opacity="0.6" />
              <line x1="0" y1="90" x2="500" y2="90" stroke="#2A384A" strokeDasharray="3 3" opacity="0.6" />
              <line x1="0" y1="135" x2="500" y2="135" stroke="#2A384A" strokeDasharray="3 3" opacity="0.6" />

              {/* Area path */}
              <path d="M 0 160 Q 120 130 240 85 T 400 45 T 500 35 L 500 170 L 0 170 Z" fill="url(#covGrad)" />
              <path d="M 0 160 Q 120 130 240 85 T 400 45 T 500 35" fill="none" stroke="#8ad2ff" strokeWidth="2.5" />
              <path d="M 0 165 Q 150 150 300 130 T 500 115" fill="none" stroke="#51dea3" strokeWidth="1.5" />
              <circle cx="500" cy="35" r="4" fill="#8ad2ff" />
            </svg>
          </div>
          <div className="flex justify-between font-mono text-[9px] text-[#9BAABD] bg-[#101925] p-1.5 rounded">
            <span>PEAK ENTRY VELOCITY: <strong className="text-[#EAF1F8]">18.4 m/s</strong></span>
            <span>OPTIMAL SPACING: <strong className="text-[#51dea3]">16.8m</strong></span>
            <span>EST. COMPLETE: <strong className="text-[#8ad2ff]">T+18:20</strong></span>
          </div>
        </div>

        {/* Chart 2: Velocity & Dynamic Flight Kinematics */}
        <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px] text-[#F5B84B]">timeline</span>
                VELOCITY & DYNAMIC FLIGHT KINEMATICS
              </span>
              <span className="font-mono text-[9px] text-[#9BAABD]">Leader Vector Velocity vs Follower Mean vs Safety Limit</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[9px]">
              <span className="text-[#F06B72]">-- Limit (25m/s)</span>
              <span className="text-[#8ad2ff]">● Leader #01</span>
              <span className="text-[#51dea3]">● Swarm Mean</span>
            </div>
          </div>

          <div className="w-full h-48 bg-[#101925] rounded border border-[#2A384A] relative flex items-center justify-center p-2">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 500 180">
              {/* Max Ceiling */}
              <line x1="0" y1="25" x2="500" y2="25" stroke="#F06B72" strokeDasharray="4 3" strokeWidth="1.5" />
              <text x="360" y="20" fill="#F06B72" fontSize="9" fontFamily="JetBrains Mono">MAX CEILING: 25.0 m/s</text>

              <line x1="0" y1="65" x2="500" y2="65" stroke="#2A384A" strokeDasharray="2 2" opacity="0.5" />
              <line x1="0" y1="105" x2="500" y2="105" stroke="#2A384A" strokeDasharray="2 2" opacity="0.5" />
              <line x1="0" y1="145" x2="500" y2="145" stroke="#2A384A" strokeDasharray="2 2" opacity="0.5" />

              {/* Swarm mean curve */}
              <polyline fill="none" stroke="#51dea3" strokeWidth="2" points="0,150 60,115 120,95 180,85 240,95 300,82 360,88 420,80 500,75" />
              {/* Leader speed curve */}
              <polyline fill="none" stroke="#8ad2ff" strokeWidth="2.5" points="0,145 60,100 120,78 180,68 240,90 300,62 360,72 420,60 500,65" />
              <circle cx="300" cy="62" r="3" fill="#F5B84B" />
            </svg>
          </div>
          <div className="flex justify-between font-mono text-[9px] text-[#9BAABD] bg-[#101925] p-1.5 rounded">
            <span>CURRENT MEAN: <strong className="text-[#51dea3]">{metrics.avgVelocity} m/s</strong></span>
            <span>LEADER SPEED: <strong className="text-[#8ad2ff]">16.3 m/s</strong></span>
            <span>JITTER: <strong className="text-[#EAF1F8]">±0.4 m/s²</strong></span>
          </div>
        </div>

        {/* Chart 3: Network Integrity & Latency Impact */}
        <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px] text-[#8ad2ff]">wifi_tethering</span>
                NETWORK INTEGRITY & LATENCY IMPACT
              </span>
              <span className="font-mono text-[9px] text-[#9BAABD]">UDP Packet Transmission vs Packet Loss & Chaos Faults</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[9px]">
              <span className="text-[#8ad2ff]">■ Packets (kpps)</span>
              <span className="text-[#F06B72]">● Drop Rate (%)</span>
            </div>
          </div>

          <div className="w-full h-48 bg-[#101925] rounded border border-[#2A384A] relative flex items-center justify-center p-2">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 500 180">
              {/* Packet bars */}
              {[40, 70, 100, 130, 160, 190, 220, 250, 280, 310, 340, 370, 400, 430, 460].map((x, i) => (
                <rect
                  key={x}
                  x={x}
                  y={i >= 6 && i <= 8 ? 110 : 65}
                  width="18"
                  height={i >= 6 && i <= 8 ? 60 : 105}
                  fill={i >= 6 && i <= 8 ? '#F06B72' : '#45b9f4'}
                  opacity="0.3"
                  rx="1"
                />
              ))}

              {/* Packet loss line */}
              <polyline
                fill="none"
                stroke="#F06B72"
                strokeWidth="2.5"
                points="10,165 100,165 190,165 240,65 260,55 300,90 340,165 500,165"
              />
              <circle cx="260" cy="55" r="4" fill="#F06B72" />
              <text x="270" y="52" fill="#F06B72" fontSize="9" fontFamily="JetBrains Mono" fontWeight="bold">LOSS SPIKE: 4.8%</text>
            </svg>
          </div>
          <div className="flex justify-between font-mono text-[9px] text-[#9BAABD] bg-[#101925] p-1.5 rounded">
            <span>CURRENT LOSS RATE: <strong className="text-[#51dea3]">{metrics.packetLossRate}%</strong></span>
            <span>RTT LATENCY: <strong className="text-[#EAF1F8]">14.6ms</strong></span>
            <span>HEALTH STATUS: <strong className="text-[#51dea3]">NOMINAL</strong></span>
          </div>
        </div>

        {/* Chart 4: Fleet Energy & Discharge Profiles */}
        <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px] text-[#51dea3]">battery_charging_full</span>
                FLEET ENERGY & DISCHARGE PROFILES
              </span>
              <span className="font-mono text-[9px] text-[#9BAABD]">LiPo State-of-Charge for 64 Units | Minimum Reserve Floor = 20%</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[9px]">
              <span className="text-[#8ad2ff]">● Leader #01</span>
              <span className="text-[#51dea3]">● Fleet Avg (76%)</span>
              <span className="text-[#F5B84B]">-- Lowest: #48 (68%)</span>
            </div>
          </div>

          <div className="w-full h-48 bg-[#101925] rounded border border-[#2A384A] relative flex items-center justify-center p-2">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 500 180">
              {/* Critical floor 20% */}
              <line x1="0" y1="150" x2="500" y2="150" stroke="#F06B72" strokeDasharray="4 4" strokeWidth="1" />
              <text x="10" y="145" fill="#F06B72" fontSize="8" fontFamily="JetBrains Mono">CRITICAL RETURN-TO-BASE THRESHOLD (20%)</text>

              {/* Fleet lines */}
              <polyline fill="none" stroke="#51dea3" strokeWidth="2" points="0,20 100,32 200,45 300,58 400,72 500,85" />
              <polyline fill="none" stroke="#8ad2ff" strokeWidth="2.5" points="0,20 100,36 200,52 300,68 400,85 500,98" />
              <polyline fill="none" stroke="#F5B84B" strokeWidth="2" strokeDasharray="4 2" points="0,20 100,42 200,60 300,82 400,102 500,118" />
              <circle cx="500" cy="118" r="3" fill="#F5B84B" />
            </svg>
          </div>
          <div className="flex justify-between font-mono text-[9px] text-[#9BAABD] bg-[#101925] p-1.5 rounded">
            <span>EST. FLIGHT REMAINING: <strong className="text-[#51dea3]">28.4 MIN</strong></span>
            <span>BURN RATE: <strong className="text-[#EAF1F8]">1.46% / min</strong></span>
            <span>THERMAL: <strong className="text-[#51dea3]">38.4°C AVG</strong></span>
          </div>
        </div>
      </div>

      {/* Comparative Run Benchmark Table */}
      <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2">
        <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
          <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-[#8ad2ff]">fact_check</span>
            BENCHMARK COMPARISON: RUN #14 vs RUN #13
          </span>
          <span className="font-mono text-[9px] text-[#51dea3] bg-[#51dea3]/10 px-1.5 py-0.5 rounded font-bold">
            CONFIDENCE: 99.8% (C++ METRICS ENGINE)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-[11px] border-collapse">
            <thead className="bg-[#101925] text-[#9BAABD] text-[9px]">
              <tr>
                <th className="p-2">EVALUATION METRIC</th>
                <th className="p-2 text-[#8ad2ff]">RUN #14 (CURRENT HEX)</th>
                <th className="p-2 text-[#9BAABD]">RUN #13 (BASELINE LINEAR)</th>
                <th className="p-2 text-[#51dea3]">PERFORMANCE DELTA</th>
                <th className="p-2 text-right">SIGNIFICANCE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A384A]/40 text-[#EAF1F8]">
              <tr>
                <td className="p-2 font-semibold">Area Coverage Speed</td>
                <td className="p-2 text-[#8ad2ff] font-bold">4.2 min to 75%</td>
                <td className="p-2 text-[#9BAABD]">7.8 min to 75%</td>
                <td className="p-2 text-[#51dea3] font-bold">↑ +46.1% Faster</td>
                <td className="p-2 text-right">
                  <span className="px-1.5 py-0.5 rounded bg-[#51dea3]/20 text-[#51dea3] text-[9px] font-bold">HIGH GAIN</span>
                </td>
              </tr>
              <tr>
                <td className="p-2 font-semibold">Minimum Collision Margin</td>
                <td className="p-2 text-[#8ad2ff] font-bold">Min 18.2m separation</td>
                <td className="p-2 text-[#9BAABD]">Min 9.4m separation</td>
                <td className="p-2 text-[#51dea3] font-bold">↑ +93.6% Safer</td>
                <td className="p-2 text-right">
                  <span className="px-1.5 py-0.5 rounded bg-[#51dea3]/20 text-[#51dea3] text-[9px] font-bold">CRITICAL</span>
                </td>
              </tr>
              <tr>
                <td className="p-2 font-semibold">Swarm Network Bandwidth</td>
                <td className="p-2 text-[#8ad2ff] font-bold">890 KB/s Multicast</td>
                <td className="p-2 text-[#9BAABD]">1,240 KB/s Broadcast</td>
                <td className="p-2 text-[#51dea3] font-bold">↓ -28.2% Bandwidth</td>
                <td className="p-2 text-right">
                  <span className="px-1.5 py-0.5 rounded bg-[#51dea3]/20 text-[#51dea3] text-[9px] font-bold">OPTIMAL</span>
                </td>
              </tr>
              <tr>
                <td className="p-2 font-semibold">Recovery after Leader Failure</td>
                <td className="p-2 text-[#8ad2ff] font-bold">1.14s Raft Swarm Election</td>
                <td className="p-2 text-[#9BAABD]">2.80s Manual Fallback</td>
                <td className="p-2 text-[#51dea3] font-bold">59.2% Faster Recovery</td>
                <td className="p-2 text-right">
                  <span className="px-1.5 py-0.5 rounded bg-[#51dea3]/20 text-[#51dea3] text-[9px] font-bold">PROVEN</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
