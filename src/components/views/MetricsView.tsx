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

  const allFrames = simulationEngine.replayFrames;
  const latestSimTime = allFrames.length > 0 ? allFrames[allFrames.length - 1].simTime : simulationEngine.simTimeSeconds;
  const windowFrames =
    timeWindow === 'full'
      ? allFrames
      : allFrames.filter((f) => latestSimTime - f.simTime <= (timeWindow === '5m' ? 300 : 900));

  const hasTrendData = windowFrames.length >= 2;
  const activePct =
    metrics.totalCount > 0 ? Math.round((metrics.activeCount / metrics.totalCount) * 1000) / 10 : 0;
  const coverageDelta = hasTrendData
    ? windowFrames[windowFrames.length - 1].metrics.coverageRatio - windowFrames[0].metrics.coverageRatio
    : null;
  const elapsedWindowSec = hasTrendData
    ? Math.max(0, windowFrames[windowFrames.length - 1].simTime - windowFrames[0].simTime)
    : 0;

  const leaderDrone = simulationEngine.drones.find((d) => d.id === metrics.currentLeaderId);
  const lowestLiveBattery =
    simulationEngine.drones.length > 0
      ? Math.min(...simulationEngine.drones.map((d) => d.battery))
      : null;

  const avgBatteryValues = windowFrames.map((f) => f.metrics.avgBattery);
  const leaderBatteryValues = windowFrames.map((f) => {
    const ld = f.drones.find((d) => d.id === f.leaderId);
    return ld ? ld.battery : f.metrics.avgBattery;
  });
  const minBatteryValues = windowFrames.map((f) =>
    f.drones.length > 0 ? Math.min(...f.drones.map((d) => d.battery)) : f.metrics.avgBattery
  );
  const coverageValues = windowFrames.map((f) => f.metrics.coverageRatio);
  const activePctValues = windowFrames.map((f) =>
    f.metrics.totalCount > 0 ? (f.metrics.activeCount / f.metrics.totalCount) * 100 : 0
  );
  const avgVelocityValues = windowFrames.map((f) => f.metrics.avgVelocity);
  const leaderSpeedValues = windowFrames.map((f) => {
    const ld = f.drones.find((d) => d.id === f.leaderId);
    if (!ld) return f.metrics.avgVelocity;
    return Math.hypot(ld.vel.x, ld.vel.y, ld.vel.z);
  });
  const packetLossValues = windowFrames.map((f) => f.metrics.packetLossRate);
  const jitterValues = windowFrames.map((f) => f.metrics.p2pJitterMs);

  const batteryBurnRatePerMin =
    hasTrendData && elapsedWindowSec > 0
      ? ((avgBatteryValues[0] - avgBatteryValues[avgBatteryValues.length - 1]) / elapsedWindowSec) * 60
      : null;

  const buildPolyline = (
    values: number[],
    width: number,
    height: number,
    minVal: number,
    maxVal: number,
    padY = 12
  ): string => {
    if (values.length < 2) return '';
    const span = Math.max(0.0001, maxVal - minVal);
    const usableH = height - padY * 2;
    return values
      .map((v, i) => {
        const x = (i / (values.length - 1)) * width;
        const clamped = Math.max(minVal, Math.min(maxVal, v));
        const y = height - padY - ((clamped - minVal) / span) * usableH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const buildAreaPath = (
    values: number[],
    width: number,
    height: number,
    minVal: number,
    maxVal: number,
    padY = 12
  ): string => {
    if (values.length < 2) return '';
    const pts = buildPolyline(values, width, height, minVal, maxVal, padY);
    const baselineY = height - padY;
    return `M 0 ${baselineY} L ${pts.split(' ').join(' L ')} L ${width} ${baselineY} Z`;
  };

  const lastPointCoords = (
    values: number[],
    width: number,
    height: number,
    minVal: number,
    maxVal: number,
    padY = 12
  ) => {
    const lastVal = values[values.length - 1];
    const span = Math.max(0.0001, maxVal - minVal);
    const usableH = height - padY * 2;
    const clamped = Math.max(minVal, Math.min(maxVal, lastVal));
    return {
      x: width,
      y: height - padY - ((clamped - minVal) / span) * usableH,
    };
  };

  const maxPacketLossScale = Math.max(5, ...packetLossValues, metrics.packetLossRate);
  const maxJitterScale = Math.max(1, ...jitterValues, metrics.p2pJitterMs);
  const peakLeaderSpeed = leaderSpeedValues.length > 0 ? Math.max(...leaderSpeedValues) : null;
  const maxLossSeen = packetLossValues.length > 0 ? Math.max(...packetLossValues) : metrics.packetLossRate;

  const avgTempC =
    simulationEngine.drones.length > 0
      ? simulationEngine.drones.reduce((sum, d) => sum + d.temperature, 0) / simulationEngine.drones.length
      : null;

  const formatWindowDuration = (seconds: number): string => {
    if (seconds < 60) return `${seconds.toFixed(1)}s`;
    return `${(seconds / 60).toFixed(1)}m`;
  };

  const handleExportCsv = () => {
    const csvContent = `data:text/csv;charset=utf-8,Mode,Tick,SimTimeSeconds,Active,Total,Coverage,Collisions,NearMisses,AvgBattery,AvgSpeed,PacketLoss,JitterMs,TickDurationMs,LeaderId,LeaderReelections\n${dataMode},${simulationEngine.tickCount},${simulationEngine.simTimeSeconds.toFixed(2)},${metrics.activeCount},${metrics.totalCount},${metrics.coverageRatio},${metrics.collisionCount},${metrics.nearMissesCount},${metrics.avgBattery},${metrics.avgVelocity},${metrics.packetLossRate},${metrics.p2pJitterMs},${metrics.tickDurationMs},${metrics.currentLeaderId},${metrics.leaderReelections}`;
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
      bufferedSamples: allFrames.length,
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
            <span>SAMPLES: <strong className="text-[#8ad2ff]">{windowFrames.length} / {allFrames.length} buffered</strong></span>
          </div>
        </div>

        {/* Time Filters & Export */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#101925] p-0.5 rounded border border-[#2A384A]" role="group" aria-label="Telemetry time window filter">
            <button
              onClick={() => setTimeWindow('5m')}
              aria-label="Filter telemetry to last 5 minutes"
              aria-pressed={timeWindow === '5m'}
              className={`px-2 py-1 font-mono text-[10px] rounded transition-colors ${timeWindow === '5m' ? 'bg-[#1B2838] text-[#8ad2ff] font-bold' : 'text-[#9BAABD]'}`}
            >
              Last 5 Min
            </button>
            <button
              onClick={() => setTimeWindow('15m')}
              aria-label="Filter telemetry to last 15 minutes"
              aria-pressed={timeWindow === '15m'}
              className={`px-2 py-1 font-mono text-[10px] rounded transition-colors ${timeWindow === '15m' ? 'bg-[#1B2838] text-[#8ad2ff] font-bold' : 'text-[#9BAABD]'}`}
            >
              Last 15 Min
            </button>
            <button
              onClick={() => setTimeWindow('full')}
              aria-label="Show full buffered telemetry history"
              aria-pressed={timeWindow === 'full'}
              className={`px-2 py-1 font-mono text-[10px] rounded transition-colors ${timeWindow === 'full' ? 'bg-[#1B2838] text-[#8ad2ff] font-bold' : 'text-[#9BAABD]'}`}
            >
              Full Buffer ({allFrames.length})
            </button>
          </div>

          <button
            onClick={handleExportCsv}
            aria-label="Export current telemetry metrics as CSV"
            className="px-2.5 py-1.5 rounded bg-[#101925] border border-[#2A384A] hover:border-[#8ad2ff]/40 text-[#EAF1F8] font-mono text-[10px] flex items-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[14px] text-[#8ad2ff]">download</span>
            CSV
          </button>
          <button
            onClick={handleExportJson}
            aria-label="Export current telemetry metrics as JSON"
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
            <div className={`text-[10px] font-mono mt-0.5 ${activePct >= 90 ? 'text-[#51dea3]' : activePct >= 60 ? 'text-[#F5B84B]' : 'text-[#F06B72]'}`}>
              {metrics.totalCount > 0 ? `${activePct.toFixed(1)}% Operational` : 'No drones loaded'}
            </div>
          </div>
        </div>

        <div className="bg-[#151F2D] p-3 rounded border border-[#2A384A] flex flex-col justify-between">
          <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">COLLISION COUNT</span>
          <div className="mt-1">
            <span className={`font-mono text-[20px] font-bold ${metrics.collisionCount === 0 ? 'text-[#51dea3]' : 'text-[#F06B72]'}`}>
              {metrics.collisionCount}
            </span>
            <span className="font-mono text-[10px] text-[#9BAABD]"> EVENTS</span>
            <div className={`text-[10px] font-mono mt-0.5 ${metrics.nearMissesCount === 0 ? 'text-[#9BAABD]' : 'text-[#F5B84B]'}`}>
              {metrics.nearMissesCount} Near-Misses (&lt;4.8m)
            </div>
          </div>
        </div>

        <div className="bg-[#151F2D] p-3 rounded border border-[#2A384A] flex flex-col justify-between">
          <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">MEAN COVERAGE</span>
          <div className="mt-1">
            <span className="font-mono text-[20px] font-bold text-[#8ad2ff]">{metrics.coverageRatio}%</span>
            <div className={`text-[10px] font-mono mt-0.5 ${coverageDelta === null ? 'text-[#9BAABD]' : coverageDelta >= 0 ? 'text-[#51dea3]' : 'text-[#F5B84B]'}`}>
              {coverageDelta === null
                ? 'Collecting samples...'
                : `${coverageDelta >= 0 ? '↑ +' : '↓ '}${coverageDelta.toFixed(1)}% in ${formatWindowDuration(elapsedWindowSec)}`}
            </div>
          </div>
        </div>

        <div className="bg-[#151F2D] p-3 rounded border border-[#2A384A] flex flex-col justify-between">
          <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">RE-ELECTIONS</span>
          <div className="mt-1">
            <span className="font-mono text-[20px] font-bold text-[#d2c1ff]">{metrics.leaderReelections}</span>
            <span className="font-mono text-[10px] text-[#9BAABD]"> SWAP</span>
            <div className="text-[10px] text-[#9BAABD] font-mono mt-0.5">
              Leader #{String(metrics.currentLeaderId).padStart(2, '0')} active
            </div>
          </div>
        </div>

        <div className="bg-[#151F2D] p-3 rounded border border-[#2A384A] flex flex-col justify-between">
          <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">
            {dataMode === 'LIVE' ? 'TOTAL SWARM MSGS' : 'SWARM COMM RATE'}
          </span>
          <div className="mt-1">
            <span className="font-mono text-[20px] font-bold text-[#EAF1F8]">
              {metrics.swarmCommRateMsgSec.toLocaleString()}
            </span>
            <span className="font-mono text-[10px] text-[#9BAABD]"> {dataMode === 'LIVE' ? 'MSGS' : 'MSG/S'}</span>
            <div className="text-[10px] text-[#9BAABD] font-mono mt-0.5">
              Loss: {metrics.packetLossRate.toFixed(2)}% · Jitter: {metrics.p2pJitterMs.toFixed(2)}ms
            </div>
          </div>
        </div>

        <div className="bg-[#151F2D] p-3 rounded border border-[#2A384A] flex flex-col justify-between">
          <span className="font-mono text-[9px] text-[#9BAABD] tracking-wider">SIM TICK DURATION</span>
          <div className="mt-1">
            <span className={`font-mono text-[20px] font-bold ${metrics.tickDurationMs < 50 ? 'text-[#51dea3]' : 'text-[#F06B72]'}`}>
              {metrics.tickDurationMs.toFixed(2)}
            </span>
            <span className="font-mono text-[10px] text-[#9BAABD]"> MS</span>
            <div className="text-[10px] text-[#9BAABD] font-mono mt-0.5">
              {metrics.tickDurationMs < 50 ? 'Within 50ms (20Hz Budget)' : 'Over 50ms (20Hz Budget)'}
            </div>
          </div>
        </div>
      </div>

      {/* Deep Analytics 2x2 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Chart 1: Spatial Coverage & Active Fleet Ratio */}
        <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px] text-[#8ad2ff]">satellite_alt</span>
                SPATIAL COVERAGE & ACTIVE FLEET RATIO
              </span>
              <span className="font-mono text-[9px] text-[#9BAABD]">Buffered replayFrames — Coverage (%) vs Active Fleet (%)</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[9px]">
              <span className="text-[#8ad2ff]">● Coverage</span>
              <span className="text-[#51dea3]">● Active %</span>
            </div>
          </div>

          <div className="w-full h-48 bg-[#101925] rounded border border-[#2A384A] relative flex items-center justify-center p-2">
            {hasTrendData ? (
              <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 500 180" role="img" aria-label="Spatial coverage and active fleet percentage chart">
                <defs>
                  <linearGradient id="covGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8ad2ff" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#8ad2ff" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                <line x1="0" y1="45" x2="500" y2="45" stroke="#2A384A" strokeDasharray="3 3" opacity="0.6" />
                <line x1="0" y1="90" x2="500" y2="90" stroke="#2A384A" strokeDasharray="3 3" opacity="0.6" />
                <line x1="0" y1="135" x2="500" y2="135" stroke="#2A384A" strokeDasharray="3 3" opacity="0.6" />

                <path d={buildAreaPath(coverageValues, 500, 180, 0, 100)} fill="url(#covGrad)" />
                <polyline fill="none" stroke="#8ad2ff" strokeWidth="2.5" points={buildPolyline(coverageValues, 500, 180, 0, 100)} />
                <polyline fill="none" stroke="#51dea3" strokeWidth="1.5" points={buildPolyline(activePctValues, 500, 180, 0, 100)} />
                {(() => {
                  const pt = lastPointCoords(coverageValues, 500, 180, 0, 100);
                  return <circle cx={pt.x} cy={pt.y} r="4" fill="#8ad2ff" />;
                })()}
              </svg>
            ) : (
              <span className="font-mono text-[11px] text-[#9BAABD]">
                Collecting samples... ({windowFrames.length}/2 buffered frames)
              </span>
            )}
          </div>
          <div className="flex justify-between font-mono text-[9px] text-[#9BAABD] bg-[#101925] p-1.5 rounded">
            <span>CELLS RESOLVED: <strong className="text-[#EAF1F8]">{metrics.resolvedCells} / {metrics.totalCells}</strong></span>
            <span>CURRENT COVERAGE: <strong className="text-[#8ad2ff]">{metrics.coverageRatio}%</strong></span>
            <span>WINDOW: <strong className="text-[#51dea3]">{hasTrendData ? `${windowFrames.length} samples` : '—'}</strong></span>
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
              <span className="font-mono text-[9px] text-[#9BAABD]">Leader Vector Velocity vs Swarm Mean vs Safety Limit</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[9px]">
              <span className="text-[#F06B72]">-- Limit (25m/s)</span>
              <span className="text-[#8ad2ff]">● Leader #{String(metrics.currentLeaderId).padStart(2, '0')}</span>
              <span className="text-[#51dea3]">● Swarm Mean</span>
            </div>
          </div>

          <div className="w-full h-48 bg-[#101925] rounded border border-[#2A384A] relative flex items-center justify-center p-2">
            {hasTrendData ? (
              <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 500 180" role="img" aria-label="Leader and swarm mean velocity chart">
                <line x1="0" y1="25" x2="500" y2="25" stroke="#F06B72" strokeDasharray="4 3" strokeWidth="1.5" />
                <text x="360" y="20" fill="#F06B72" fontSize="9" fontFamily="JetBrains Mono">MAX CEILING: 25.0 m/s</text>

                <line x1="0" y1="65" x2="500" y2="65" stroke="#2A384A" strokeDasharray="2 2" opacity="0.5" />
                <line x1="0" y1="105" x2="500" y2="105" stroke="#2A384A" strokeDasharray="2 2" opacity="0.5" />
                <line x1="0" y1="145" x2="500" y2="145" stroke="#2A384A" strokeDasharray="2 2" opacity="0.5" />

                <polyline fill="none" stroke="#51dea3" strokeWidth="2" points={buildPolyline(avgVelocityValues, 500, 180, 0, 27)} />
                <polyline fill="none" stroke="#8ad2ff" strokeWidth="2.5" points={buildPolyline(leaderSpeedValues, 500, 180, 0, 27)} />
                {(() => {
                  const pt = lastPointCoords(leaderSpeedValues, 500, 180, 0, 27);
                  return <circle cx={pt.x} cy={pt.y} r="3.5" fill="#F5B84B" />;
                })()}
              </svg>
            ) : (
              <span className="font-mono text-[11px] text-[#9BAABD]">
                Collecting samples... ({windowFrames.length}/2 buffered frames)
              </span>
            )}
          </div>
          <div className="flex justify-between font-mono text-[9px] text-[#9BAABD] bg-[#101925] p-1.5 rounded">
            <span>CURRENT MEAN: <strong className="text-[#51dea3]">{metrics.avgVelocity.toFixed(1)} m/s</strong></span>
            <span>LEADER SPEED: <strong className="text-[#8ad2ff]">{leaderDrone ? `${leaderDrone.speed.toFixed(1)} m/s` : '—'}</strong></span>
            <span>PEAK LEADER: <strong className="text-[#EAF1F8]">{peakLeaderSpeed !== null ? `${peakLeaderSpeed.toFixed(1)} m/s` : '—'}</strong></span>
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
              <span className="font-mono text-[9px] text-[#9BAABD]">Buffered Jitter (ms) Bars vs Packet Loss Rate (%) Line</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[9px]">
              <span className="text-[#8ad2ff]">■ Jitter (ms)</span>
              <span className="text-[#F06B72]">● Drop Rate (%)</span>
            </div>
          </div>

          <div className="w-full h-48 bg-[#101925] rounded border border-[#2A384A] relative flex items-center justify-center p-2">
            {hasTrendData ? (
              <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 500 180" role="img" aria-label="Network jitter and packet loss rate chart">
                {(() => {
                  const barCount = Math.min(20, jitterValues.length);
                  const step = jitterValues.length / barCount;
                  const barSlotW = 500 / barCount;
                  return Array.from({ length: barCount }, (_, idx) => {
                    const sampleIdx = Math.min(jitterValues.length - 1, Math.floor(idx * step));
                    const jitter = jitterValues[sampleIdx];
                    const loss = packetLossValues[sampleIdx];
                    const h = Math.max(2, (jitter / maxJitterScale) * 140);
                    return (
                      <rect
                        key={idx}
                        x={idx * barSlotW + 2}
                        y={168 - h}
                        width={Math.max(2, barSlotW - 4)}
                        height={h}
                        fill={loss >= 1 ? '#F06B72' : '#45b9f4'}
                        opacity="0.35"
                        rx="1"
                      />
                    );
                  });
                })()}

                <polyline
                  fill="none"
                  stroke="#F06B72"
                  strokeWidth="2.5"
                  points={buildPolyline(packetLossValues, 500, 180, 0, maxPacketLossScale)}
                />
                {(() => {
                  const pt = lastPointCoords(packetLossValues, 500, 180, 0, maxPacketLossScale);
                  return <circle cx={pt.x} cy={pt.y} r="4" fill="#F06B72" />;
                })()}
              </svg>
            ) : (
              <span className="font-mono text-[11px] text-[#9BAABD]">
                Collecting samples... ({windowFrames.length}/2 buffered frames)
              </span>
            )}
          </div>
          <div className="flex justify-between font-mono text-[9px] text-[#9BAABD] bg-[#101925] p-1.5 rounded">
            <span>CURRENT LOSS: <strong className={metrics.packetLossRate < 1 ? 'text-[#51dea3]' : 'text-[#F06B72]'}>{metrics.packetLossRate.toFixed(2)}%</strong></span>
            <span>PEAK / JITTER: <strong className="text-[#EAF1F8]">{maxLossSeen.toFixed(2)}% / {metrics.p2pJitterMs.toFixed(2)}ms</strong></span>
            <span>
              STATUS:{' '}
              <strong className={metrics.packetLossRate < 1 ? 'text-[#51dea3]' : metrics.packetLossRate < 5 ? 'text-[#F5B84B]' : 'text-[#F06B72]'}>
                {metrics.packetLossRate < 1 ? 'NOMINAL' : metrics.packetLossRate < 5 ? 'DEGRADED' : 'CRITICAL'}
              </strong>
            </span>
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
              <span className="font-mono text-[9px] text-[#9BAABD]">LiPo State-of-Charge ({metrics.totalCount} Units) | Minimum Reserve Floor = 20%</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[9px]">
              <span className="text-[#8ad2ff]">● Leader #{String(metrics.currentLeaderId).padStart(2, '0')}</span>
              <span className="text-[#51dea3]">● Fleet Avg ({metrics.avgBattery.toFixed(1)}%)</span>
              <span className="text-[#F5B84B]">-- Lowest ({lowestLiveBattery !== null ? `${lowestLiveBattery.toFixed(0)}%` : '—'})</span>
            </div>
          </div>

          <div className="w-full h-48 bg-[#101925] rounded border border-[#2A384A] relative flex items-center justify-center p-2">
            {hasTrendData ? (
              <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 500 180" role="img" aria-label="Fleet battery state-of-charge chart">
                {/* Critical floor 20% */}
                <line x1="0" y1="136.8" x2="500" y2="136.8" stroke="#F06B72" strokeDasharray="4 4" strokeWidth="1" />
                <text x="10" y="132" fill="#F06B72" fontSize="8" fontFamily="JetBrains Mono">CRITICAL RETURN-TO-BASE THRESHOLD (20%)</text>

                <polyline fill="none" stroke="#51dea3" strokeWidth="2" points={buildPolyline(avgBatteryValues, 500, 180, 0, 100)} />
                <polyline fill="none" stroke="#8ad2ff" strokeWidth="2.5" points={buildPolyline(leaderBatteryValues, 500, 180, 0, 100)} />
                <polyline fill="none" stroke="#F5B84B" strokeWidth="2" strokeDasharray="4 2" points={buildPolyline(minBatteryValues, 500, 180, 0, 100)} />
                {(() => {
                  const pt = lastPointCoords(minBatteryValues, 500, 180, 0, 100);
                  return <circle cx={pt.x} cy={pt.y} r="3.5" fill="#F5B84B" />;
                })()}
              </svg>
            ) : (
              <span className="font-mono text-[11px] text-[#9BAABD]">
                Collecting samples... ({windowFrames.length}/2 buffered frames)
              </span>
            )}
          </div>
          <div className="flex justify-between font-mono text-[9px] text-[#9BAABD] bg-[#101925] p-1.5 rounded">
            <span>AVG BATTERY: <strong className={metrics.avgBattery >= 35 ? 'text-[#51dea3]' : 'text-[#F5B84B]'}>{metrics.avgBattery.toFixed(1)}%</strong></span>
            <span>BURN RATE: <strong className="text-[#EAF1F8]">{batteryBurnRatePerMin !== null ? `${batteryBurnRatePerMin.toFixed(2)}% / min` : '—'}</strong></span>
            <span>THERMAL: <strong className="text-[#51dea3]">{avgTempC !== null ? `${avgTempC.toFixed(1)}°C AVG` : '—'}</strong></span>
          </div>
        </div>
      </div>

      {/* Live Telemetry Summary Table (vs Operational Thresholds) */}
      <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2">
        <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
          <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-[#8ad2ff]">fact_check</span>
            LIVE TELEMETRY SUMMARY vs OPERATIONAL THRESHOLDS
          </span>
          <span className={`font-mono text-[9px] px-1.5 py-0.5 rounded font-bold ${
            dataMode === 'LIVE'
              ? 'text-[#51dea3] bg-[#51dea3]/10'
              : 'text-[#f59e0b] bg-[#f59e0b]/10'
          }`}>
            SOURCE: {dataMode === 'LIVE' ? 'C++ SIMENGINE' : 'MOCK ENGINE'} (NO BASELINE LOADED)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-[11px] border-collapse">
            <thead className="bg-[#101925] text-[#9BAABD] text-[9px]">
              <tr>
                <th className="p-2">EVALUATION METRIC</th>
                <th className="p-2 text-[#8ad2ff]">CURRENT VALUE</th>
                <th className="p-2 text-[#9BAABD]">TARGET / BUDGET</th>
                <th className="p-2 text-[#9BAABD]">WINDOW SAMPLES</th>
                <th className="p-2 text-right">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A384A]/40 text-[#EAF1F8]">
              <tr>
                <td className="p-2 font-semibold">Fleet Availability</td>
                <td className="p-2 text-[#8ad2ff] font-bold">{metrics.activeCount} / {metrics.totalCount} ({activePct.toFixed(1)}%)</td>
                <td className="p-2 text-[#9BAABD]">&ge; 90.0%</td>
                <td className="p-2 text-[#9BAABD]">{hasTrendData ? `${windowFrames.length} frames` : '—'}</td>
                <td className="p-2 text-right">
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${activePct >= 90 ? 'bg-[#51dea3]/20 text-[#51dea3]' : 'bg-[#F5B84B]/20 text-[#F5B84B]'}`}>
                    {activePct >= 90 ? 'NOMINAL' : 'DEGRADED'}
                  </span>
                </td>
              </tr>
              <tr>
                <td className="p-2 font-semibold">Collisions &amp; Near-Misses</td>
                <td className="p-2 text-[#8ad2ff] font-bold">{metrics.collisionCount} coll / {metrics.nearMissesCount} near</td>
                <td className="p-2 text-[#9BAABD]">0 collisions</td>
                <td className="p-2 text-[#9BAABD]">Threshold &lt;4.8m</td>
                <td className="p-2 text-right">
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${metrics.collisionCount === 0 ? 'bg-[#51dea3]/20 text-[#51dea3]' : 'bg-[#F06B72]/20 text-[#F06B72]'}`}>
                    {metrics.collisionCount === 0 ? 'CLEAR' : 'ALERT'}
                  </span>
                </td>
              </tr>
              <tr>
                <td className="p-2 font-semibold">Network Packet Loss</td>
                <td className="p-2 text-[#8ad2ff] font-bold">{metrics.packetLossRate.toFixed(2)}%</td>
                <td className="p-2 text-[#9BAABD]">&lt; 1.00%</td>
                <td className="p-2 text-[#9BAABD]">Jitter {metrics.p2pJitterMs.toFixed(2)}ms</td>
                <td className="p-2 text-right">
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${metrics.packetLossRate < 1 ? 'bg-[#51dea3]/20 text-[#51dea3]' : 'bg-[#F06B72]/20 text-[#F06B72]'}`}>
                    {metrics.packetLossRate < 1 ? 'OPTIMAL' : 'FAULT'}
                  </span>
                </td>
              </tr>
              <tr>
                <td className="p-2 font-semibold">Simulation Tick Duration</td>
                <td className="p-2 text-[#8ad2ff] font-bold">{metrics.tickDurationMs.toFixed(2)} ms</td>
                <td className="p-2 text-[#9BAABD]">&lt; 50.00 ms (20Hz)</td>
                <td className="p-2 text-[#9BAABD]">Tick #{simulationEngine.tickCount}</td>
                <td className="p-2 text-right">
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${metrics.tickDurationMs < 50 ? 'bg-[#51dea3]/20 text-[#51dea3]' : 'bg-[#F06B72]/20 text-[#F06B72]'}`}>
                    {metrics.tickDurationMs < 50 ? 'IN BUDGET' : 'OVERRUN'}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
