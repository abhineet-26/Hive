import React, { useState } from 'react';
import { MissionProposal } from '../../types/simulation';
import { simulationEngine } from '../../simulation/engine';

interface LlmControlViewProps {
  onExecuteProposal: (proposal: MissionProposal) => void;
}

export const LlmControlView: React.FC<LlmControlViewProps> = ({ onExecuteProposal }) => {
  const [operatorPrompt, setOperatorPrompt] = useState(
    'Deploy 30 drones in the urban search zone and prioritize the northern perimeter. Monitor battery levels and report formation stability.'
  );
  const [useThinking, setUseThinking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [activeProposal, setActiveProposal] = useState<MissionProposal | null>({
    tool: 'hive_cmd_configure_mission',
    parameters: {
      scenario: 'Urban Search & Rescue (Grid-07)',
      drone_count: 30,
      target_sector: 'SECTOR_NORTH_BRAVO',
      formation_type: 'HEXAGONAL_SEARCH_LATTICE',
      battery_safety_floor: 0.20,
      timeout_seconds: 300
    },
    confidence: 0.96,
    summary: 'Interpret request: Swarm deployment of 30 agents to Urban Search Zone with Northern priority sector assignment.',
    auditChecks: [
      'Spawns 30 quadcopters in Grid-07. Active airborne count will elevate to 64.',
      'Authoritative distributed election picks lowest agent ID (DRONE-01) as Primary Cluster Coordinator.',
      'C++ Fixed-timestep collision avoidance solver verifies zero clearance violations along initial launch trajectories.'
    ],
    requiresOperatorConfirmation: true,
    requestId: 'ACT-9042',
    status: 'AWAITING_AUTHORIZATION'
  });

  const [auditLogJson, setAuditLogJson] = useState(`// WebSocket Inbound Frame (Proposal Generated)
{
  "id": "req-20261023-8821",
  "timestamp_utc": "${new Date().toISOString()}",
  "agent_model": "gemini-3.8-flash",
  "status": "AWAITING_HUMAN_APPROVAL",
  "proposal": {
    "tool": "hive_cmd_configure_mission",
    "parameters": {
      "scenario": "GRID_07_URBAN_RESCUE",
      "drone_count": 30,
      "target_sector": "SECTOR_NORTH_BRAVO",
      "formation_type": "HEXAGONAL_SEARCH_LATTICE",
      "battery_safety_floor": 0.20,
      "timeout_seconds": 300
    },
    "sha256_hash": "0f2a63d901ff4c4e1...c4e1"
  }
}`);

  const handleSubmitPrompt = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!operatorPrompt.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/mission-planner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: operatorPrompt,
          useThinking
        })
      });
      const data = await res.json();
      if (data && data.proposal) {
        const prop = {
          ...data.proposal,
          requestId: data.requestId || 'ACT-9042',
          source: data.source,
          status: 'AWAITING_AUTHORIZATION' as const
        };
        setActiveProposal(prop);

        setAuditLogJson(`// Inbound Frame Generated at ${new Date().toISOString()}
{
  "id": "${data.requestId}",
  "agent_model": "${data.source || 'gemini-3.8-flash'}",
  "status": "AWAITING_HUMAN_APPROVAL",
  "proposal": ${JSON.stringify(prop, null, 2)}
}`);
      }
    } catch (err) {
      console.error('LLM Planner call failed:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApprove = () => {
    if (!activeProposal) return;
    onExecuteProposal(activeProposal);
    setActiveProposal({ ...activeProposal, status: 'COMMITTED' });
    setAuditLogJson((prev) => `${prev}\n\n// Execution Envelope (Operator Committed)\n// Status: 200 OK · Bridge: Dispatched via ws://127.0.0.1:9002/ws`);
  };

  const handleReject = () => {
    if (!activeProposal) return;
    simulationEngine.addEvent('WARN', 'LLM-GATE', 'OPERATOR-CONSOLE', `Proposal #${activeProposal.requestId} rejected by operator.`);
    setActiveProposal(null);
  };

  return (
    <div className="flex flex-col w-full h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0e141c] text-[#EAF1F8] p-4 gap-3 select-none">
      {/* Header Banner */}
      <div className="p-3 bg-[#151F2D] rounded border border-[#d2c1ff]/30 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-md relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-[#d2c1ff] via-[#45b9f4] to-transparent"></div>
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="w-2 h-2 rounded-full bg-[#d2c1ff] animate-pulse"></span>
            <h1 className="font-sans font-bold text-[16px] text-[#EAF1F8]">
              LLM MISSION CONTROL & AUDIT LOG
            </h1>
            <span className="font-mono text-[9px] text-[#d2c1ff] bg-[#d2c1ff]/15 px-1.5 py-0.5 rounded border border-[#d2c1ff]/30">
              NEURAL ADAPTER · v2.8b
            </span>
            <span className="font-mono text-[9px] text-[#51dea3] bg-[#51dea3]/10 px-1.5 py-0.5 rounded border border-[#51dea3]/30">
              AIR-GAPPED AI ENGINE
            </span>
          </div>
          <p className="font-mono text-[10px] text-[#9BAABD] tracking-wider uppercase">
            ADAPTER: GEMINI 3.8 FLASH / GEMINI 4 ARGON · STRICT ALLOW-LISTED TOOL REGISTRY · SCHEMA-VALIDATED
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-[10px]">
          <div className="flex flex-col text-right">
            <span className="text-[#9BAABD]">AI REASONING LATENCY</span>
            <span className="text-[#d2c1ff] font-bold">142ms (TTFT 60ms)</span>
          </div>
          <div className="h-6 w-px bg-[#2A384A]"></div>
          <div className="flex flex-col text-right">
            <span className="text-[#9BAABD]">VALIDATION ENGINE</span>
            <span className="text-[#51dea3] font-bold">● C++ BRIDGE OK</span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 min-h-0">
        {/* Left Column: Intent, Parsing & Proposal Card (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {/* Operator Intent Card */}
          <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2">
            <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#8ad2ff]">
                <span className="material-symbols-outlined text-[15px]">person</span>
                <span>OPERATOR (SIM-LEAD-01)</span>
              </div>
              <span className="font-mono text-[9px] text-[#51dea3] bg-[#51dea3]/10 px-1.5 py-0.5 rounded">
                INTENT DISPATCHED
              </span>
            </div>
            <p className="font-sans text-[13px] text-[#EAF1F8] italic">
              "{operatorPrompt}"
            </p>
          </div>

          {/* AI Semantic Parse Output */}
          <div className="p-3 bg-[#151F2D] rounded border border-[#d2c1ff]/40 flex flex-col gap-2">
            <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#d2c1ff]">
                <span className="material-symbols-outlined text-[15px]">psychology</span>
                <span>HIVE MISSION ASSISTANT (LLM ADAPTER)</span>
              </div>
              <span className="font-mono text-[9px] text-[#d2c1ff] bg-[#d2c1ff]/15 px-1.5 py-0.5 rounded font-bold">
                SEMANTIC PARSE COMPLETE
              </span>
            </div>
            <p className="font-sans text-[12px] text-[#EAF1F8] leading-relaxed">
              {activeProposal?.summary || 'Synthesizing mission parameters into C++ RPC call...'}
            </p>
          </div>

          {/* Proposed Action Card with Approve & Reject */}
          {activeProposal && (
            <div className="p-3 bg-[#1B2838] rounded border border-[#d2c1ff] shadow-xl flex flex-col gap-2.5">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#2A384A]">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-[#d2c1ff]">auto_awesome</span>
                  <span className="font-mono text-[12px] font-bold text-[#EAF1F8]">
                    PROPOSED ACTION #{activeProposal.requestId}
                  </span>
                  <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-[#F5B84B]/20 text-[#F5B84B] font-bold border border-[#F5B84B]/40">
                    AWAITING OPERATOR APPROVAL
                  </span>
                </div>
                <span className="font-mono text-[9px] text-[#9BAABD]">
                  TARGET TOOL: <strong className="text-[#8ad2ff]">{activeProposal.tool}</strong>
                </span>
              </div>

              {/* Strict Parameter Table */}
              <div className="p-2 bg-[#101925] rounded border border-[#2A384A] font-mono text-[10px]">
                <div className="grid grid-cols-2 gap-2 text-[#9BAABD]">
                  <div>scenario: <span className="text-[#8ad2ff] font-bold">{activeProposal.parameters.scenario || 'GRID-07'}</span></div>
                  <div>drone_count: <span className="text-[#51dea3] font-bold">{activeProposal.parameters.drone_count || 30}</span></div>
                  <div>target_sector: <span className="text-[#EAF1F8]">{activeProposal.parameters.target_sector || 'NORTH_BRAVO'}</span></div>
                  <div>formation: <span className="text-[#EAF1F8]">{activeProposal.parameters.formation_type || 'HEX_GRID'}</span></div>
                </div>
              </div>

              {/* Prediction & Audit Checks */}
              <div className="flex flex-col gap-1 font-mono text-[10px] text-[#9BAABD]">
                <span className="text-[9px] font-semibold text-[#8ad2ff]">DETERMINISTIC SIMULATION PREDICTION & AUDIT CHECKS:</span>
                {activeProposal.auditChecks.map((chk, i) => (
                  <div key={i} className="flex items-center gap-1.5 text-[#EAF1F8] text-[11px]">
                    <span className="material-symbols-outlined text-[13px] text-[#51dea3]">check_circle</span>
                    <span>{chk}</span>
                  </div>
                ))}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-2 border-t border-[#2A384A]">
                <button
                  onClick={handleReject}
                  className="px-3 py-1.5 rounded bg-[#101925] border border-[#F06B72]/50 text-[#F06B72] hover:bg-[#F06B72]/10 font-mono text-[10px] font-bold flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">close</span>
                  Reject
                </button>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleApprove}
                    className="px-4 py-1.5 rounded bg-[#51dea3] text-[#003824] hover:brightness-110 font-mono text-[11px] font-bold shadow-md transition-all flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[15px]">done_all</span>
                    Approve & Execute Command
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Natural Language Mission Composer Form */}
          <form onSubmit={handleSubmitPrompt} className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] text-[#d2c1ff] font-bold flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">edit_note</span>
                NATURAL LANGUAGE MISSION COMPOSER
              </span>
              <label className="flex items-center gap-1.5 font-mono text-[9px] text-[#9BAABD] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useThinking}
                  onChange={(e) => setUseThinking(e.target.checked)}
                  className="accent-[#d2c1ff]"
                />
                <span className={useThinking ? 'text-[#d2c1ff] font-bold' : ''}>High Thinking Mode (gemini-4-argon)</span>
              </label>
            </div>

            <textarea
              rows={2}
              value={operatorPrompt}
              onChange={(e) => setOperatorPrompt(e.target.value)}
              placeholder="Enter natural language mission instructions, swarm reconfigurations, or telemetry queries..."
              className="w-full bg-[#101925] border border-[#2A384A] rounded p-2 font-mono text-[11px] text-[#EAF1F8] placeholder-[#9BAABD]/60 focus:outline-none focus:border-[#d2c1ff]"
            />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1 font-mono text-[8px] text-[#9BAABD] overflow-x-auto">
                <span>SCOPES:</span>
                {['spawn_drones', 'set_formation', 'inject_fault', 'switch_scenario'].map((s) => (
                  <span key={s} className="px-1 py-0.5 rounded bg-[#101925] border border-[#2A384A] text-[#8ad2ff]">
                    {s}
                  </span>
                ))}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-1.5 rounded bg-[#45b9f4] text-[#00344b] font-mono text-[11px] font-bold hover:brightness-110 active:scale-95 disabled:opacity-50 transition-all flex items-center gap-1"
              >
                {isSubmitting ? (
                  <>
                    <span className="material-symbols-outlined text-[14px] animate-spin">sync</span>
                    <span>Compiling...</span>
                  </>
                ) : (
                  <>
                    <span>Submit to LLM Adapter</span>
                    <span className="material-symbols-outlined text-[14px]">send</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Allow-listed Tools & Live JSON Audit Stream (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          {/* Allow-listed Tool Registry Card */}
          <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-2">
            <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
              <span className="font-mono text-[11px] font-bold text-[#EAF1F8] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#51dea3]">checklist</span>
                Allow-listed Tool Registry
              </span>
              <span className="font-mono text-[9px] text-[#51dea3] bg-[#51dea3]/10 px-1.5 py-0.5 rounded font-bold">
                MUTATION POLICY: LOCKED
              </span>
            </div>

            <div className="flex flex-col gap-1.5 font-mono text-[10px]">
              {[
                { name: 'get_simulation_status()', desc: 'Fetch global tick, active drones & coverage', badge: 'READ-ONLY' },
                { name: 'get_metrics()', desc: 'Aggregated power, latency & packet loss data', badge: 'READ-ONLY' },
                { name: 'select_scenario(id)', desc: 'Loads 3D terrain grid & environmental assets', badge: 'STATE-MUT' },
                { name: 'spawn_drones(count, sector)', desc: 'Instantiates rigid-body physics agents', badge: 'BOUNDED' },
                { name: 'kill_leader()', desc: 'Disables primary drone to test failover', badge: 'REQ CONFIRM' },
                { name: 'inject_fault(type, intensity)', desc: 'Induces latency, GPS jamming, motor fail', badge: 'CHAOS POLICY' },
              ].map((tool) => (
                <div key={tool.name} className="p-1.5 bg-[#101925] rounded border border-[#2A384A] flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-[#8ad2ff] font-bold">{tool.name}</span>
                    <span className="text-[#9BAABD] text-[9px]">{tool.desc}</span>
                  </div>
                  <span className={`text-[8px] px-1 py-0.5 rounded font-semibold ${
                    tool.badge === 'REQ CONFIRM' ? 'bg-[#F06B72]/20 text-[#F06B72]' : 'bg-[#151F2D] text-[#51dea3]'
                  }`}>
                    {tool.badge}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Live JSON Audit Stream Card */}
          <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col gap-1.5 flex-1 min-h-[180px]">
            <div className="flex items-center justify-between pb-1 border-b border-[#2A384A]">
              <span className="font-mono text-[10px] text-[#EAF1F8] font-bold flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px] text-[#8ad2ff]">terminal</span>
                LIVE JSON AUDIT STREAM
              </span>
              <span className="font-mono text-[9px] text-[#51dea3] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#51dea3] animate-pulse"></span>
                WEBSOCKET ENVELOPE CAPTURE
              </span>
            </div>

            <pre className="flex-1 bg-[#101925] p-2.5 rounded border border-[#2A384A] font-mono text-[10px] text-[#8ad2ff] overflow-x-auto overflow-y-auto max-h-56 leading-relaxed">
              {auditLogJson}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
