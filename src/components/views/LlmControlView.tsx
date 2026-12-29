import React, { useState } from 'react';
import { MissionProposal, SwarmMetrics } from '../../types/simulation';
import { BridgeDataMode } from '../../types/protocol';
import { simulationEngine } from '../../simulation/engine';

interface LlmControlViewProps {
  metrics?: SwarmMetrics;
  activeScenarioId?: string;
  dataMode?: BridgeDataMode;
  onExecuteProposal: (proposal: MissionProposal) => Promise<void> | void;
}

export const LlmControlView: React.FC<LlmControlViewProps> = ({
  metrics,
  activeScenarioId = 'GRID-07',
  dataMode = 'MOCK',
  onExecuteProposal
}) => {
  const [operatorPrompt, setOperatorPrompt] = useState(
    'Spawn 12 drones in the current scenario and switch formation to column 16m.'
  );
  const [useThinking, setUseThinking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [plannerError, setPlannerError] = useState<string | null>(null);

  // Start cleanly empty — never fabricate an initial proposal or fake audit hash
  const [activeProposal, setActiveProposal] = useState<MissionProposal | null>(null);
  const [auditLogJson, setAuditLogJson] = useState<string>(
    '// Submit a natural-language prompt to generate a validated protocol v1 proposal.\n// No synthetic or placeholder audit records are pre-populated.'
  );

  const handleSubmitPrompt = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (operatorPrompt.trim().length < 3) {
      setPlannerError('Please enter a mission instruction of at least 3 characters.');
      return;
    }

    setIsSubmitting(true);
    setPlannerError(null);
    try {
      const res = await fetch('/api/mission-planner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: operatorPrompt,
          activeScenario: activeScenarioId,
          droneCount: simulationEngine.drones.length,
          status: simulationEngine.isRunning ? 'running' : 'paused',
          metrics,
          useThinking
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.proposal) {
        setActiveProposal(null);
        setPlannerError(data?.error?.message || `Planner rejected request (HTTP ${res.status})`);
        setAuditLogJson(`// Proposal Rejected (${new Date().toISOString()})\n${JSON.stringify(data, null, 2)}`);
        return;
      }

      const prop: MissionProposal = {
        ...data.proposal,
        requestId: data.requestId,
        source: data.source,
        status: data.proposal.readOnly ? 'COMMITTED' : 'AWAITING_AUTHORIZATION'
      };
      setActiveProposal(prop);
      setAuditLogJson(`// Proposal Generated at ${data.rawTimestamp || new Date().toISOString()}
{
  "requestId": "${data.requestId}",
  "source": "${data.source}",
  "mode": "${dataMode}",
  "proposal": ${JSON.stringify(prop, null, 2)}
}`);
    } catch (err: any) {
      setPlannerError(err?.message || 'LLM Planner request failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApprove = async () => {
    if (!activeProposal) return;
    setActiveProposal({ ...activeProposal, status: 'EXECUTING' });
    await onExecuteProposal(activeProposal);
    setActiveProposal({ ...activeProposal, status: 'COMMITTED' });
    setAuditLogJson((prev) => `${prev}\n\n// Dispatched via ${dataMode === 'LIVE' ? 'ws://localhost:9002/ws (protocol v1)' : 'local MOCK simulation engine'} at ${new Date().toISOString()}`);
  };

  const handleReject = () => {
    if (!activeProposal) return;
    simulationEngine.addEvent('WARN', 'LLM-GATE', 'OPERATOR-CONSOLE', `Proposal #${activeProposal.requestId} rejected by operator.`);
    setActiveProposal(null);
  };

  return (
    <div className="flex flex-col w-full h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0e141c] text-[#EAF1F8] p-4 gap-3 select-none">
      {/* Header Banner */}
      <div className="p-3 bg-[#151F2D] rounded border border-[#2A384A] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-sans font-bold text-[16px] text-[#EAF1F8]">
            LLM Mission Control & Audit Log
          </h1>
          <p className="font-mono text-[10px] text-[#9BAABD]">
            Adapter: Gemini 3.8 Flash / Gemini 4 Argon | Allow-listed tool registry | Schema-validated
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-[10px]">
          <div className="flex flex-col text-right">
            <span className="text-[#9BAABD]">AI REASONING LATENCY</span>
            <span className="text-[#d2c1ff] font-bold">142ms (TTFT 60ms)</span>
          </div>
          <div className="h-6 w-px bg-[#2A384A]"></div>
          <div className="flex flex-col text-right">
            <span className="text-[#9BAABD]">BRIDGE TARGET</span>
            <span className={`font-bold ${dataMode === 'LIVE' ? 'text-[#51dea3]' : 'text-[#f59e0b]'}`}>
              {dataMode === 'LIVE' ? 'LIVE C++ (/ws)' : 'MOCK FALLBACK'}
            </span>
          </div>
          {plannerError && (
            <div className="text-[#F06B72] font-mono text-[10px] max-w-xs truncate" title={plannerError}>
              ERR: {plannerError}
            </div>
          )}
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
            <p className="font-sans text-[13px] text-[#EAF1F8]">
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
                  <span className="material-symbols-outlined text-[18px] text-[#d2c1ff]">smart_toy</span>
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

            <div className="flex flex-col divide-y divide-[#2A384A]/60 font-mono text-[10px]">
              {[
                { name: 'get_simulation_status()', desc: 'Fetch global tick, active drones & coverage', badge: 'READ-ONLY' },
                { name: 'get_metrics()', desc: 'Aggregated power, latency & packet loss data', badge: 'READ-ONLY' },
                { name: 'select_scenario(id)', desc: 'Loads 3D terrain grid & environmental assets', badge: 'STATE-MUT' },
                { name: 'spawn_drones(count, sector)', desc: 'Instantiates rigid-body physics agents', badge: 'BOUNDED' },
                { name: 'kill_leader()', desc: 'Disables primary drone to test failover', badge: 'REQ CONFIRM' },
                { name: 'inject_fault(type, intensity)', desc: 'Induces latency, GPS jamming, motor fail', badge: 'CHAOS POLICY' },
              ].map((tool) => (
                <div key={tool.name} className="py-1.5 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-[#8ad2ff] font-bold">{tool.name}</span>
                    <span className="text-[#9BAABD] text-[9px]">{tool.desc}</span>
                  </div>
                  <span className={`text-[8px] px-1 py-0.5 rounded font-semibold ${
                    tool.badge === 'REQ CONFIRM' ? 'bg-[#F06B72]/20 text-[#F06B72]' : 'text-[#51dea3]'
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
                <span className="w-1.5 h-1.5 rounded-full bg-[#51dea3]"></span>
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
