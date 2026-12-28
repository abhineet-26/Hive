import React, { useEffect, useState } from 'react';
import { SwarmMetrics } from '../../types/simulation';
import { BridgeDataMode } from '../../types/protocol';
import { simulationEngine } from '../../simulation/engine';
import { hiveBridgeClient } from '../../transport/hiveBridgeClient';

interface ReplayViewProps {
  metrics: SwarmMetrics;
  dataMode?: BridgeDataMode;
  onExitToLive: () => void;
}

export const ReplayView: React.FC<ReplayViewProps> = ({
  metrics,
  dataMode = 'MOCK',
  onExitToLive
}) => {
  const [frames, setFrames] = useState(() => [...simulationEngine.replayFrames]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [recorderMsg, setRecorderMsg] = useState<string | null>(null);
  const [filenameInput, setFilenameInput] = useState('hive_session.hrec');
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const sanitizeFilename = (raw: string): string => {
    const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '_');
    return cleaned || 'hive_session.hrec';
  };

  // Sync available recorded snapshot frames from simulationEngine
  useEffect(() => {
    const timer = setInterval(() => {
      setFrames([...simulationEngine.replayFrames]);
    }, 500);
    return () => clearInterval(timer);
  }, []);

  // Local snapshot playback loop (does NOT mutate authoritative engine state)
  useEffect(() => {
    if (!isPlaying || frames.length === 0) return;
    const intervalMs = Math.max(50, Math.round(250 / playbackSpeed));
    const timer = setInterval(() => {
      setFrameIndex((prev) => {
        if (prev + 1 >= frames.length) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isPlaying, playbackSpeed, frames.length]);

  const safeIndex = frames.length > 0 ? Math.min(frameIndex, frames.length - 1) : 0;
  const activeFrame = frames[safeIndex] || null;
  const cppReplay = simulationEngine.replayStatus;

  const handleToggleCppRecording = async () => {
    if (dataMode !== 'LIVE') {
      setRecorderMsg('Connect to the C++ bridge to control server-side ReplayRecorder.');
      return;
    }
    const cmd = cppReplay.recording ? 'replay_stop' : 'replay_start';
    const res = await hiveBridgeClient.sendCommand(cmd, {});
    setRecorderMsg(
      res.status === 'accepted'
        ? `Bridge ${res.command} accepted (${res.requestId}).`
        : `Rejected: ${res.error?.message || res.error?.code}`
    );
  };

  const handleSaveHiveRec = async () => {
    const filename = sanitizeFilename(filenameInput);
    if (dataMode !== 'LIVE') {
      setRecorderMsg(`Connect to the C++ bridge to save HIVE-REC v2 (${filename}).`);
      return;
    }
    const res = await hiveBridgeClient.sendCommand('replay_save', { filename });
    setRecorderMsg(
      res.status === 'accepted'
        ? `Bridge replay_save accepted (${filename}, ${res.requestId}).`
        : `Rejected: ${res.error?.message || res.error?.code}`
    );
  };

  const handleConfirmClearBuffer = async () => {
    setClearConfirmOpen(false);
    if (dataMode === 'LIVE') {
      const res = await hiveBridgeClient.sendCommand('replay_clear', {});
      setRecorderMsg(
        res.status === 'accepted'
          ? `Bridge replay_clear accepted (${res.requestId}).`
          : `Rejected: ${res.error?.message || res.error?.code}`
      );
      return;
    }
    simulationEngine.replayFrames = [];
    setFrames([]);
    setFrameIndex(0);
    setIsPlaying(false);
    setRecorderMsg('[MOCK] Local replay buffer cleared.');
  };

  const handleExportJson = () => {
    const payload = {
      type: 'recorded_snapshot_playback',
      deterministicResimulation: false,
      dataMode,
      scenarioId: simulationEngine.activeScenarioId,
      frameCount: frames.length,
      frames
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hive_replay_${simulationEngine.activeScenarioId.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col w-full h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0e141c] text-[#EAF1F8] p-4 gap-3 select-none">
      {/* Header Bar */}
      <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-mono text-[9px] text-[#F5B84B] bg-[#F5B84B]/15 px-2 py-0.5 rounded border border-[#F5B84B]/40 font-bold flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F5B84B]"></span>
            RECORDED SNAPSHOT PLAYBACK ({dataMode})
          </span>
          <span className="font-mono text-[12px] text-[#EAF1F8] font-semibold">
            {simulationEngine.activeScenarioId} — {frames.length} buffered frames
          </span>
          {dataMode === 'LIVE' && (
            <span className="font-mono text-[10px] text-[#51dea3]">
              C++ Recorder: {cppReplay.recording ? 'RECORDING' : 'PAUSED'} ({cppReplay.frameCount} frames)
            </span>
          )}
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {dataMode === 'LIVE' && (
            <button
              onClick={handleToggleCppRecording}
              className="px-2.5 py-1 bg-[#101925] border border-[#2A384A] text-[#51dea3] hover:border-[#51dea3]/40 rounded font-mono text-[10px] cursor-pointer"
            >
              {cppReplay.recording ? 'Stop C++ Rec' : 'Start C++ Rec'}
            </button>
          )}
          <input
            type="text"
            value={filenameInput}
            onChange={(e) => setFilenameInput(e.target.value)}
            aria-label="HIVE-REC v2 filename"
            placeholder="hive_session.hrec"
            className="w-40 px-2 py-1 bg-[#101925] border border-[#2A384A] rounded font-mono text-[10px] text-[#EAF1F8] focus:outline-none focus:border-[#8ad2ff]"
          />
          <button
            onClick={handleSaveHiveRec}
            className="px-2.5 py-1 bg-[#101925] border border-[#8ad2ff]/50 text-[#8ad2ff] hover:bg-[#8ad2ff]/10 rounded font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">save</span>
            Save HIVE-REC v2
          </button>
          <button
            onClick={() => setClearConfirmOpen(true)}
            className="px-2.5 py-1 bg-[#101925] border border-[#F06B72]/50 text-[#F06B72] hover:bg-[#F06B72]/10 rounded font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">delete_sweep</span>
            Clear Buffer
          </button>
          <button
            onClick={handleExportJson}
            disabled={frames.length === 0}
            className="px-2.5 py-1 bg-[#101925] border border-[#2A384A] text-[#9BAABD] hover:text-[#EAF1F8] disabled:opacity-40 rounded font-mono text-[10px] flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">file_download</span>
            Export JSON
          </button>
          <button
            onClick={onExitToLive}
            className="px-3 py-1 bg-[#45b9f4] text-[#00344b] rounded font-mono text-[10px] font-bold hover:brightness-110 flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">exit_to_app</span>
            Return to Overview
          </button>
        </div>
      </div>

      {/* Explicit Replay Disclaimer (HIVE_RULES.md §13) */}
      <div className="px-3 py-1.5 bg-[#101925] border border-[#2A384A] rounded font-mono text-[10px] text-[#9BAABD]">
        Note: This view performs <strong>recorded snapshot playback</strong> from buffered {dataMode === 'LIVE' ? 'C++ engine snapshots' : 'MOCK browser ticks'} — it does not execute deterministic C++ re-simulation.
        {recorderMsg && <span className="ml-2 text-[#8ad2ff]">{recorderMsg}</span>}
      </div>

      {/* Scrubber Timeline Controls */}
      <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              disabled={frames.length === 0}
              className="px-3 py-1 rounded bg-[#45b9f4] text-[#00344b] disabled:opacity-40 font-mono text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]">
                {isPlaying ? 'pause' : 'play_arrow'}
              </span>
              {isPlaying ? 'PAUSE' : 'PLAY'}
            </button>
            <button
              onClick={() => { setIsPlaying(false); setFrameIndex(0); }}
              disabled={frames.length === 0}
              className="px-2 py-1 rounded bg-[#101925] border border-[#2A384A] text-[#9BAABD] hover:text-white font-mono text-[10px] cursor-pointer"
            >
              |&lt; Start
            </button>
            <button
              onClick={() => { setIsPlaying(false); setFrameIndex(Math.max(0, frames.length - 1)); }}
              disabled={frames.length === 0}
              className="px-2 py-1 rounded bg-[#101925] border border-[#2A384A] text-[#9BAABD] hover:text-white font-mono text-[10px] cursor-pointer"
            >
              Latest &gt;|
            </button>
          </div>

          <div className="flex items-center gap-2 font-mono text-[10px]">
            <span className="text-[#9BAABD]">SPEED</span>
            {[0.5, 1.0, 2.0, 4.0].map((s) => (
              <button
                key={s}
                onClick={() => setPlaybackSpeed(s)}
                className={`px-2 py-0.5 rounded border cursor-pointer ${
                  playbackSpeed === s
                    ? 'bg-[#1B2838] text-[#8ad2ff] border-[#8ad2ff]/40 font-bold'
                    : 'bg-[#101925] text-[#9BAABD] border-[#2A384A]'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={Math.max(0, frames.length - 1)}
          value={safeIndex}
          onChange={(e) => {
            setIsPlaying(false);
            setFrameIndex(Number(e.target.value));
          }}
          disabled={frames.length === 0}
          className="w-full accent-[#45b9f4]"
        />

        <div className="flex items-center justify-between font-mono text-[10px] text-[#9BAABD]">
          <span>
            Frame {frames.length > 0 ? safeIndex + 1 : 0} / {frames.length}
          </span>
          <span>
            Tick #{activeFrame?.tick ?? '—'} | t={activeFrame ? activeFrame.simTime.toFixed(2) : '—'}s
          </span>
        </div>
      </div>

      {/* Selected Frame Telemetry */}
      {activeFrame ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] font-mono">
            <div className="text-[9px] text-[#9BAABD]">RECORDED LEADER</div>
            <div className="text-[20px] font-bold text-[#8ad2ff] mt-1">#{activeFrame.leaderId}</div>
          </div>
          <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] font-mono">
            <div className="text-[9px] text-[#9BAABD]">RECORDED DRONES</div>
            <div className="text-[20px] font-bold text-[#51dea3] mt-1">{activeFrame.drones.length}</div>
          </div>
          <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] font-mono">
            <div className="text-[9px] text-[#9BAABD]">RECORDED AVG BATTERY</div>
            <div className="text-[20px] font-bold text-[#EAF1F8] mt-1">{activeFrame.metrics.avgBattery}%</div>
          </div>

          <div className="md:col-span-3 p-3 bg-[#151F2D] rounded border border-[#2A384A] font-mono text-[11px] overflow-x-auto">
            <div className="text-[10px] text-[#9BAABD] mb-2">FRAME DRONE SAMPLE (FIRST 12)</div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[#9BAABD] border-b border-[#2A384A]">
                  <th className="py-1 pr-3">ID</th>
                  <th className="py-1 pr-3">ROLE</th>
                  <th className="py-1 pr-3">STATE</th>
                  <th className="py-1 pr-3">POS (m)</th>
                  <th className="py-1 pr-3">BATTERY</th>
                </tr>
              </thead>
              <tbody>
                {activeFrame.drones.slice(0, 12).map((d) => (
                  <tr key={d.id} className="border-b border-[#2A384A]/50">
                    <td className="py-1 pr-3 text-[#8ad2ff]">#{d.id}</td>
                    <td className="py-1 pr-3">{d.role}</td>
                    <td className="py-1 pr-3">{d.state}</td>
                    <td className="py-1 pr-3">
                      ({d.pos.x.toFixed(1)}, {d.pos.y.toFixed(1)}, {d.pos.z.toFixed(1)})
                    </td>
                    <td className="py-1 pr-3">{d.battery.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="p-6 bg-[#151F2D] rounded border border-[#2A384A] font-mono text-xs text-[#9BAABD]">
          No replay frames captured yet. Keep the simulation running ({metrics.activeCount} active drones) to populate the snapshot ring buffer.
        </div>
      )}
      {clearConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-[#0e141c]/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#151F2D] border border-[#F06B72] rounded-lg p-5 max-w-md w-full shadow-2xl flex flex-col gap-3">
            <div className="flex items-center gap-2 text-[#F06B72]">
              <span className="material-symbols-outlined text-[24px]">delete_sweep</span>
              <h3 className="font-sans font-bold text-[16px]">CLEAR REPLAY BUFFER</h3>
            </div>
            <p className="font-sans text-[12px] text-[#EAF1F8] leading-relaxed">
              This will clear all buffered replay frames in the {dataMode === 'LIVE' ? 'C++ ReplayRecorder' : 'local MOCK snapshot buffer'}.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setClearConfirmOpen(false)}
                className="px-3 py-1.5 rounded bg-[#101925] border border-[#2A384A] text-[#9BAABD] hover:text-[#EAF1F8] font-mono text-[11px] cursor-pointer"
              >
                CANCEL
              </button>
              <button
                onClick={() => void handleConfirmClearBuffer()}
                className="px-4 py-1.5 rounded bg-[#F06B72] text-[#690005] hover:brightness-110 font-mono text-[11px] font-bold cursor-pointer"
              >
                CLEAR BUFFER
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
