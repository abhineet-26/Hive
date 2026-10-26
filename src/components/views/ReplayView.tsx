import React, { useState } from 'react';
import { SwarmMetrics } from '../../types/simulation';

interface ReplayViewProps {
  metrics: SwarmMetrics;
  onExitToLive: () => void;
}

export const ReplayView: React.FC<ReplayViewProps> = ({ metrics, onExitToLive }) => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [scrubberTick, setScrubberTick] = useState(10452);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [selectedCam, setSelectedCam] = useState<'FREE' | 'LDR1' | 'LDR2' | 'TOP'>('LDR2');

  const maxTicks = 14580;
  const simSeconds = (scrubberTick / 20).toFixed(1);

  return (
    <div className="flex flex-col w-full h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0e141c] text-[#EAF1F8] p-4 gap-3 select-none">
      {/* Header Bar */}
      <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[9px] text-[#F5B84B] bg-[#F5B84B]/15 px-2 py-0.5 rounded border border-[#F5B84B]/40 font-bold flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F5B84B]"></span>
            HISTORICAL REPLAY MODE
          </span>
          <span className="font-mono text-[12px] text-[#EAF1F8] font-semibold">
            Run #14: Urban Search & Rescue (Grid-07) <span className="text-[#9BAABD]">/ HIVE-REC v2.1</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button className="px-2.5 py-1 bg-[#101925] border border-[#2A384A] text-[#9BAABD] hover:text-[#EAF1F8] rounded font-mono text-[10px] flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">file_download</span>
            Export JSON
          </button>
          <button
            onClick={onExitToLive}
            className="px-3 py-1 bg-[#45b9f4] text-[#00344b] rounded font-mono text-[10px] font-bold hover:brightness-110 flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[14px]">exit_to_app</span>
            Exit to Live
          </button>
        </div>
      </div>

      {/* Scrubber Timeline Controls */}
      <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="px-3 py-1 rounded bg-[#45b9f4] text-[#00344b] font-mono text-[11px] font-bold flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[14px]">
                {isPlaying ? 'pause' : 'play_arrow'}
              </span>
              {isPlaying ? 'PAUSE' : 'PLAYING'}
            </button>

            <div className="flex items-center gap-1 font-mono text-[9px]">
              {[0.25, 0.5, 1.0, 2.0, 5.0, 10.0].map((spd) => (
                <button
                  key={spd}
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`px-1.5 py-0.5 rounded ${
                    playbackSpeed === spd ? 'bg-[#1B2838] text-[#8ad2ff] font-bold border border-[#8ad2ff]/40' : 'text-[#9BAABD]'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          <div className="font-mono text-[11px]">
            <span className="text-[#8ad2ff] font-bold">T+{simSeconds}s</span>
            <span className="text-[#9BAABD]"> / T+24:18.0 · FRAME TICK #{scrubberTick} / {maxTicks}</span>
          </div>
        </div>

        {/* Visual Timeline Track with Event Markers */}
        <div className="flex flex-col gap-1">
          <div className="relative w-full h-8 bg-[#101925] rounded border border-[#2A384A] overflow-hidden flex items-center">
            {/* Timeline phase blocks */}
            <div className="h-full bg-[#51dea3]/10" style={{ width: '35%' }}></div>
            <div className="h-full bg-[#F5B84B]/10" style={{ width: '25%' }}></div>
            <div className="h-full bg-[#8ad2ff]/10" style={{ width: '40%' }}></div>

            {/* Event Markers on timeline */}
            <div className="absolute left-[38%] top-1 bottom-1 w-1 bg-[#F06B72] rounded" title="Leader Dropout (T+08:40)"></div>
            <div className="absolute left-[42%] top-1 bottom-1 w-1 bg-[#51dea3] rounded" title="Re-election (T+08:41)"></div>
            <div className="absolute left-[28%] top-1 bottom-1 w-1 bg-[#F5B84B] rounded" title="Network Jitter (T+07:00)"></div>
            <div className="absolute left-[16%] top-1 bottom-1 w-1 bg-[#d2c1ff] rounded" title="LLM Directive (T+04:15)"></div>

            {/* Scrubber Playhead Thumb */}
            <div
              className="absolute top-0 bottom-0 w-1 bg-[#8ad2ff] shadow-[0_0_8px_#8ad2ff] z-20 pointer-events-none"
              style={{ left: `${(scrubberTick / maxTicks) * 100}%` }}
            >
              <div className="w-2.5 h-2.5 bg-[#8ad2ff] rounded-full -ml-[3px] -mt-0.5 shadow"></div>
            </div>
          </div>

          <input
            type="range"
            min="0"
            max={maxTicks}
            value={scrubberTick}
            onChange={(e) => setScrubberTick(parseInt(e.target.value))}
            className="w-full accent-[#8ad2ff] bg-[#101925] h-1.5 rounded cursor-pointer -mt-1 z-30"
          />

          <div className="flex justify-between font-mono text-[8px] text-[#9BAABD]">
            <span>00:00.0 (LAUNCH)</span>
            <span>08:00.0</span>
            <span className="text-[#8ad2ff] font-bold">08:42.6 [PLAYHEAD]</span>
            <span>16:00.0</span>
            <span>24:18.0</span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Split: Spatial Replay & Event Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 min-h-0">
        {/* Left: Spatial Replay Visualization (7 cols) */}
        <div className="lg:col-span-7 bg-[#151F2D] rounded border border-[#2A384A] p-3 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
            <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#F06B72]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#F06B72]"></span>
              <span>FAULT REPLAY EVENT ACTIVE</span>
            </div>

            <div className="flex items-center gap-1 font-mono text-[9px]">
              {(['FREE', 'LDR1', 'LDR2', 'TOP'] as const).map((cam) => (
                <button
                  key={cam}
                  onClick={() => setSelectedCam(cam)}
                  className={`px-2 py-0.5 rounded ${
                    selectedCam === cam ? 'bg-[#1B2838] text-[#8ad2ff] font-bold' : 'text-[#9BAABD]'
                  }`}
                >
                  {cam === 'LDR1' ? 'FOLLOW #01 (LOST)' : cam === 'LDR2' ? 'FOLLOW #02 (NEW)' : cam}
                </button>
              ))}
            </div>
          </div>

          {/* Spatial Replay Canvas Simulation Diagram */}
          <div className="w-full h-56 bg-[#101925] rounded border border-[#2A384A] relative flex items-center justify-center overflow-hidden">
            <svg className="w-full h-full" viewBox="0 0 400 200">
              {/* Drone #01 dropout path (red) */}
              <path d="M 120 70 Q 150 110 180 150" fill="none" stroke="#F06B72" strokeWidth="2" strokeDasharray="3 3" />
              <circle cx="180" cy="150" r="5" fill="#F06B72" />
              <text x="190" y="153" fill="#F06B72" fontSize="9" fontFamily="JetBrains Mono">DROPOUT: DRONE #01 (ALT 38.2m STALL)</text>

              {/* Drone #02 promoted path (green) */}
              <path d="M 160 50 Q 200 40 240 60" fill="none" stroke="#51dea3" strokeWidth="2.5" />
              <circle cx="240" cy="60" r="6" fill="#51dea3" />
              <circle cx="240" cy="60" r="10" fill="none" stroke="#51dea3" strokeWidth="1" strokeDasharray="2 2" />
              <text x="255" y="63" fill="#51dea3" fontSize="9" fontWeight="bold" fontFamily="JetBrains Mono">PROMOTED LEADER: DRONE #02</text>
            </svg>

            <div className="absolute top-2 left-2 font-mono text-[9px] text-[#9BAABD] bg-[#151F2D]/90 p-1.5 rounded border border-[#2A384A]">
              <div>SWARM COHESION: <strong className="text-[#F5B84B]">91.4% (-6.2%)</strong></div>
              <div>MIN SEP DIST: <strong className="text-[#51dea3]">10.4m</strong></div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono text-[9px]">
            <div className="p-1.5 bg-[#101925] rounded border border-[#2A384A]">
              <span className="text-[#9BAABD] block">LEADER HEARTBEAT LOSS:</span>
              <span className="text-[#F06B72] font-bold">T+08:40.000</span>
            </div>
            <div className="p-1.5 bg-[#101925] rounded border border-[#2A384A]">
              <span className="text-[#9BAABD] block">QUORUM REACHED AT:</span>
              <span className="text-[#51dea3] font-bold">T+08:41.140 (1,140ms)</span>
            </div>
            <div className="p-1.5 bg-[#101925] rounded border border-[#2A384A]">
              <span className="text-[#9BAABD] block">LATTICE DRIFT:</span>
              <span className="text-[#8ad2ff] font-bold">1.82m max drift</span>
            </div>
          </div>
        </div>

        {/* Right: Time-Synced Event Audit List (5 cols) */}
        <div className="lg:col-span-5 bg-[#151F2D] rounded border border-[#2A384A] p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
            <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#8ad2ff]">event_repeat</span>
              Time-Synced Event Audit
            </span>
            <span className="font-mono text-[9px] text-[#9BAABD]">14 EVENTS LOGGED</span>
          </div>

          <div className="flex flex-col gap-2 overflow-y-auto max-h-80 font-mono text-[10px]">
            <div className="p-2 bg-[#F06B72]/10 rounded border border-[#F06B72]/40 flex flex-col gap-1">
              <div className="flex justify-between font-bold text-[#F06B72]">
                <span>● CATASTROPHIC LEADER DROPOUT</span>
                <span>T+08:40.2</span>
              </div>
              <p className="font-sans text-[11px] text-[#EAF1F8] leading-tight">
                Simulated Chaos Injected: Drone #01 power cut. Heartbeat severed across 63 child nodes. Triggered emergency Raft Arbitration term #48.
              </p>
              <div className="flex justify-between text-[9px] text-[#9BAABD] pt-0.5">
                <span>AFFECTED: <strong className="text-[#F06B72]">DRONE #01</strong></span>
                <span>RECOVERY: <strong className="text-[#51dea3]">1.14s</strong></span>
              </div>
            </div>

            <div className="p-2 bg-[#51dea3]/10 rounded border border-[#51dea3]/40 flex flex-col gap-1">
              <div className="flex justify-between font-bold text-[#51dea3]">
                <span>● ROLE RE-ELECTION COMPLETED</span>
                <span>T+08:41.4</span>
              </div>
              <p className="font-sans text-[11px] text-[#EAF1F8] leading-tight">
                New root leader assigned to Drone #02 (Lowest Eligible Node ID). Swarm topology reconverged.
              </p>
              <div className="flex justify-between text-[9px] text-[#9BAABD] pt-0.5">
                <span>ROOT: <strong className="text-[#51dea3]">DRONE #02</strong></span>
                <span>MAX DRIFT: <strong className="text-[#8ad2ff]">1.82m</strong></span>
              </div>
            </div>

            <div className="p-2 bg-[#101925] rounded border border-[#2A384A] flex flex-col gap-1">
              <div className="flex justify-between font-bold text-[#F5B84B]">
                <span>● NETWORK CHAOS INJECTION</span>
                <span>T+07:00.0</span>
              </div>
              <p className="font-sans text-[11px] text-[#9BAABD] leading-tight">
                Injected +120ms roundtrip multicast jitter with 4.8% UDP packet loss across Sector Alpha.
              </p>
            </div>

            <div className="p-2 bg-[#101925] rounded border border-[#2A384A] flex flex-col gap-1">
              <div className="flex justify-between font-bold text-[#d2c1ff]">
                <span>● LLM DIRECTIVE #ACT-9042</span>
                <span>T+04:15.8</span>
              </div>
              <p className="font-sans text-[11px] text-[#9BAABD] leading-tight">
                Command: "Spawn 30 reserve drones and dispatch to Sector Bravo canyon for thermal sweep."
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
