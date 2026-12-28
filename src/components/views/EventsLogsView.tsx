import React, { useState } from 'react';
import { SimEvent } from '../../types/simulation';
import { BridgeDataMode } from '../../types/protocol';

interface EventsLogsViewProps {
  events: SimEvent[];
  dataMode?: BridgeDataMode;
  onClearEvents: () => void;
}

export const EventsLogsView: React.FC<EventsLogsViewProps> = ({
  events,
  dataMode = 'MOCK',
  onClearEvents
}) => {
  const [selectedSeverity, setSelectedSeverity] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(events[0]?.id || null);
  const [inspectorTab, setInspectorTab] = useState<'json' | 'protobuf' | 'hex'>('json');
  const [autoScroll, setAutoScroll] = useState<boolean>(true);

  const filteredEvents = events.filter((ev) => {
    if (selectedSeverity !== 'ALL' && ev.severity !== selectedSeverity) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchText = `${ev.message} ${ev.subsystem} ${ev.droneId || ''} ${ev.id}`.toLowerCase();
      return matchText.includes(q);
    }
    return true;
  });

  const selectedEvent = events.find((e) => e.id === selectedEventId) || filteredEvents[0] || null;

  const severityCounts = {
    ALL: events.length,
    CRIT: events.filter((e) => e.severity === 'CRIT').length,
    WARN: events.filter((e) => e.severity === 'WARN').length,
    INFO: events.filter((e) => e.severity === 'INFO').length,
    DEBUG: events.filter((e) => e.severity === 'DEBUG').length,
  };

  const totalEvents = events.length;
  const subsystemDistribution = [
    { key: 'SIM-CORE', label: 'SIM-CORE', color: '#8ad2ff' },
    { key: 'MESH-UDP', label: 'MESH-UDP', color: '#51dea3' },
    { key: 'RAFT-P2P', label: 'RAFT-P2P', color: '#38bdf8' },
    { key: 'LLM-GATE', label: 'LLM-GATE', color: '#d2c1ff' },
    { key: 'GPWS-FAILSAFE', label: 'GPWS-FAILSAFE', color: '#F06B72' },
  ].map((sub) => {
    const count = events.filter((e) => e.subsystem === sub.key).length;
    const pct = totalEvents === 0 ? 0 : (count / totalEvents) * 100;
    return { ...sub, count, pct };
  });

  // Generate synthetic hex representation of the event
  const generateHexDump = (ev: SimEvent | null) => {
    if (!ev) return 'NO DATA';
    const str = JSON.stringify(ev);
    const hex = Array.from(str)
      .slice(0, 160)
      .map((c, i) => {
        const h = c.charCodeAt(0).toString(16).padStart(2, '0');
        return (i % 16 === 15 ? `${h}\n` : `${h} `);
      })
      .join('');
    return hex;
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B131E] p-6 space-y-6 text-[#E0E8F0]">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#2A384A] gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[#8ad2ff] text-2xl">terminal</span>
            <h1 className="text-xl font-bold font-mono tracking-tight text-white uppercase">
              Decentralized Audit Log & Telemetry Streams
            </h1>
            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
              dataMode === 'LIVE'
                ? 'bg-[#51dea3]/10 text-[#51dea3] border-[#51dea3]/30'
                : 'bg-[#f59e0b]/10 text-[#f59e0b] border-[#f59e0b]/30'
            }`}>
              {dataMode === 'LIVE' ? 'LIVE C++' : 'MOCK'} | BUFFER: {events.length} EVENTS
            </span>
          </div>
          <p className="text-xs font-mono text-[#9BAABD] mt-1">
            Real-time binary telemetry ingest, Raft consensus election logs & chaos fault triggers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setAutoScroll(!autoScroll)}
            aria-label={autoScroll ? 'Pause automatic log scrolling' : 'Enable automatic log scrolling'}
            aria-pressed={autoScroll}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-bold uppercase rounded border transition-colors cursor-pointer ${
              autoScroll
                ? 'bg-[#152335] text-[#51dea3] border-[#51dea3]/40'
                : 'bg-[#101925] text-[#9BAABD] border-[#2A384A]'
            }`}
          >
            <span className="material-symbols-outlined text-sm">
              {autoScroll ? 'motion_photos_on' : 'motion_photos_off'}
            </span>
            {autoScroll ? 'AUTO-TAIL ON' : 'AUTO-TAIL PAUSED'}
          </button>

          <button
            onClick={onClearEvents}
            aria-label="Clear event log ring buffer"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1C2C3F] hover:bg-[#253950] text-[#9BAABD] hover:text-white text-xs font-mono uppercase rounded border border-[#2A384A] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">clear_all</span>
            Clear Ring Buffer
          </button>
        </div>
      </div>

      {/* Subsystem Telemetry Distribution (computed directly from events) */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3" aria-label="Subsystem event distribution">
        {subsystemDistribution.map((sub) => (
          <div key={sub.key} className="bg-[#101925] border border-[#2A384A] p-3 rounded-lg font-mono">
            <div className="flex justify-between text-[10px] text-[#9BAABD] mb-1">
              <span>{sub.label}</span>
              <span className="font-bold" style={{ color: sub.color }}>
                {sub.count} ({sub.pct.toFixed(1)}%)
              </span>
            </div>
            <div
              className="h-1.5 bg-[#1C2C3F] rounded-full overflow-hidden"
              role="progressbar"
              aria-label={`${sub.label} event share`}
              aria-valuenow={Math.round(sub.pct)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full transition-all duration-200"
                style={{ width: `${sub.pct}%`, backgroundColor: sub.color }}
              ></div>
            </div>
          </div>
        ))}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#101925] p-3 rounded-lg border border-[#2A384A]">
        <div className="flex items-center gap-1.5 overflow-x-auto" role="group" aria-label="Filter events by severity">
          {(['ALL', 'CRIT', 'WARN', 'INFO', 'DEBUG'] as const).map((sev) => {
            const count = severityCounts[sev];
            const active = selectedSeverity === sev;
            return (
              <button
                key={sev}
                onClick={() => setSelectedSeverity(sev)}
                aria-label={`Filter events by severity ${sev} (${count})`}
                aria-pressed={active}
                className={`px-2.5 py-1 rounded text-xs font-mono font-bold uppercase transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? sev === 'CRIT'
                      ? 'bg-[#F06B72] text-[#0B131E]'
                      : sev === 'WARN'
                      ? 'bg-[#F5B84B] text-[#0B131E]'
                      : sev === 'DEBUG'
                      ? 'bg-[#d2c1ff] text-[#0B131E]'
                      : 'bg-[#51dea3] text-[#0B131E]'
                    : 'bg-[#152335] text-[#9BAABD] hover:text-white border border-[#2A384A]'
                }`}
              >
                <span>{sev}</span>
                <span className={`px-1 py-0.2 rounded text-[10px] ${active ? 'bg-black/20' : 'bg-[#1C2C3F]'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <span className="material-symbols-outlined absolute left-2.5 top-2 text-sm text-[#9BAABD]">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search event logs by payload, drone ID, or subsystem"
            placeholder="Search payload, drone ID, subsystem..."
            className="w-full sm:w-64 pl-8 pr-3 py-1 bg-[#152335] border border-[#2A384A] rounded text-xs font-mono text-white placeholder-[#64748B] focus:outline-none focus:border-[#8ad2ff]"
          />
        </div>
      </div>

      {/* Main Two-Column View: Log Table + Envelope Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Stream Table */}
        <div className="lg:col-span-7 bg-[#101925] border border-[#2A384A] rounded-lg overflow-hidden flex flex-col h-[520px]">
          <div className="p-3 bg-[#152335] border-b border-[#2A384A] flex items-center justify-between text-xs font-mono">
            <span className="font-bold text-white uppercase flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#51dea3]"></span>
              Live Telemetry Stream
            </span>
            <span className="text-[#9BAABD]">{filteredEvents.length} frames filtered</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#2A384A]/60 font-mono text-xs">
            {filteredEvents.length === 0 ? (
              <div className="p-8 text-center text-[#9BAABD]">
                <span className="material-symbols-outlined text-3xl mb-2 block">filter_alt_off</span>
                No events match the current filter criteria.
              </div>
            ) : (
              filteredEvents.map((ev) => {
                const isSelected = selectedEvent?.id === ev.id;
                const timeStr = ev.timestamp;

                return (
                  <div
                    key={ev.id}
                    onClick={() => setSelectedEventId(ev.id)}
                    className={`p-2.5 flex items-start gap-3 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#1C2C3F]'
                        : 'hover:bg-[#152335]'
                    }`}
                  >
                    <span className="text-[10px] text-[#64748B] whitespace-nowrap mt-0.5">
                      {timeStr}
                    </span>

                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase whitespace-nowrap ${
                        ev.severity === 'CRIT'
                          ? 'bg-[#F06B72]/20 text-[#F06B72] border border-[#F06B72]/40'
                          : ev.severity === 'WARN'
                          ? 'bg-[#F5B84B]/20 text-[#F5B84B] border border-[#F5B84B]/40'
                          : ev.severity === 'INFO'
                          ? 'bg-[#51dea3]/20 text-[#51dea3] border border-[#51dea3]/40'
                          : 'bg-[#8ad2ff]/10 text-[#8ad2ff] border border-[#8ad2ff]/30'
                      }`}
                    >
                      {ev.severity}
                    </span>

                    <span className="px-1.5 py-0.5 rounded text-[9px] bg-[#152335] text-[#9BAABD] border border-[#2A384A] whitespace-nowrap">
                      {ev.subsystem}
                    </span>

                    {ev.droneId && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] bg-[#8ad2ff]/10 text-[#8ad2ff] whitespace-nowrap font-bold">
                        DRONE-{ev.droneId}
                      </span>
                    )}

                    <span className="flex-1 text-[#E0E8F0] truncate text-[11px]">
                      {ev.message}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Envelope Inspector */}
        <div className="lg:col-span-5 bg-[#101925] border border-[#2A384A] rounded-lg overflow-hidden flex flex-col h-[520px]">
          <div className="p-3 bg-[#152335] border-b border-[#2A384A] flex items-center justify-between">
            <span className="text-xs font-mono font-bold text-white uppercase flex items-center gap-2">
              <span className="material-symbols-outlined text-[#8ad2ff] text-base">code</span>
              Packet Envelope Inspector
            </span>

            <div className="flex gap-1" role="tablist" aria-label="Packet inspector format">
              {(['json', 'protobuf', 'hex'] as const).map((tab) => (
                <button
                  key={tab}
                  role="tab"
                  aria-selected={inspectorTab === tab}
                  aria-label={`Inspect event payload as ${tab.toUpperCase()}`}
                  onClick={() => setInspectorTab(tab)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer ${
                    inspectorTab === tab
                      ? 'bg-[#8ad2ff] text-[#0B131E]'
                      : 'bg-[#101925] text-[#9BAABD] hover:text-white'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {selectedEvent ? (
            <div className="p-4 flex-1 flex flex-col justify-between overflow-y-auto space-y-4">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-[#2A384A] text-xs font-mono">
                  <span className="text-[#9BAABD]">FRAME ID:</span>
                  <span className="text-[#8ad2ff] font-bold">{selectedEvent.id}</span>
                </div>

                <div className="mt-3 space-y-2 text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="text-[#9BAABD]">SUBSYSTEM:</span>
                    <span className="text-white font-bold">{selectedEvent.subsystem}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9BAABD]">TIMESTAMP (EPOCH):</span>
                    <span className="text-[#51dea3]">{selectedEvent.timestamp}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9BAABD]">SEVERITY:</span>
                    <span className="text-[#F5B84B] font-bold uppercase">{selectedEvent.severity}</span>
                  </div>
                </div>

                {/* Tab content viewer */}
                <div className="mt-4">
                  <span className="text-[10px] font-mono text-[#9BAABD] block mb-1">
                    {inspectorTab === 'json'
                      ? 'JSON-RPC 2.0 Payload Envelope'
                      : inspectorTab === 'protobuf'
                      ? 'Protobuf v3 Schema Decoded'
                      : 'Hex Wire Dump (Big-Endian)'}
                  </span>

                  <pre className="p-3 bg-[#080D14] border border-[#2A384A] rounded text-[11px] font-mono text-[#51dea3] overflow-x-auto max-h-60">
                    {inspectorTab === 'json' &&
                      JSON.stringify(
                        {
                          jsonrpc: '2.0',
                          method: `hive.${selectedEvent.subsystem.toLowerCase()}.telemetry`,
                          params: {
                            eventId: selectedEvent.id,
                            droneId: selectedEvent.droneId || null,
                            severity: selectedEvent.severity,
                            message: selectedEvent.message,
                            latencyMs: selectedEvent.latencyMs,
                            crc32: '0x8FA491B3'
                          }
                        },
                        null,
                        2
                      )}

                    {inspectorTab === 'protobuf' &&
                      `syntax = "proto3";
package hive.telemetry;

message EventNotification {
  string event_id = "${selectedEvent.id}";
  string timestamp = "${selectedEvent.timestamp}";
  string subsystem = "${selectedEvent.subsystem}";
  Severity severity = ${selectedEvent.severity};
  uint32 drone_id = ${selectedEvent.droneId || 0};
  bytes payload = "${btoa(selectedEvent.message).slice(0, 24)}...";
}`}

                    {inspectorTab === 'hex' && generateHexDump(selectedEvent)}
                  </pre>
                </div>
              </div>

              <div className="pt-3 border-t border-[#2A384A] flex justify-between items-center text-[10px] font-mono text-[#9BAABD]">
                <span>SOURCE: {dataMode === 'LIVE' ? 'WS BRIDGE (LIVE C++)' : 'LOCAL MOCK RING BUFFER'}</span>
                <span className="text-[#51dea3]">TICK #{selectedEvent.tick}</span>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-[#9BAABD] m-auto font-mono text-xs">
              Select an event frame from the stream to inspect wire contents.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
