import React from 'react';

export type NavTabId =
  | 'overview'
  | 'swarm'
  | 'scenarios'
  | 'environment'
  | 'fault-injection'
  | 'llm-control'
  | 'replay'
  | 'metrics'
  | 'events-and-logs'
  | 'settings';

interface SidebarProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onNavigatePath?: (path: string) => void;
  airborneCount: number;
  activeFaultsCount: number;
  activeScenarioId?: string;
  isCollapsed?: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  onToggleCollapse?: () => void;
}

const SCENARIO_BADGES: Record<string, string> = {
  'GRID-07': 'G-07',
  'VAL-B9': 'V-B9',
  'IND-TF3': 'TF-3',
  'MAR-16': 'M-16',
  'BENCH-01': 'B-01',
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  onNavigatePath,
  airborneCount,
  activeFaultsCount,
  activeScenarioId = 'GRID-07',
  isCollapsed = false,
  mobileOpen = false,
  onCloseMobile,
  onToggleCollapse
}) => {
  const navItems: Array<{
    id: NavTabId;
    label: string;
    icon: string;
    badge: string;
    badgeColor?: string;
  }> = [
    { id: 'overview', label: 'Overview 3D', icon: 'grid_view', badge: '3D', badgeColor: 'bg-[#51dea3]/20 text-[#51dea3]' },
    { id: 'swarm', label: 'Fleet & Swarm', icon: 'flight', badge: `${airborneCount}`, badgeColor: 'bg-[#38bdf8]/20 text-[#38bdf8]' },
    { id: 'scenarios', label: 'Scenarios', icon: 'map', badge: SCENARIO_BADGES[activeScenarioId] || activeScenarioId.slice(0, 4) },
    { id: 'environment', label: 'Atmosphere', icon: 'air', badge: '14KT', badgeColor: 'text-[#f97316]' },
    {
      id: 'fault-injection',
      label: 'Intel & Faults',
      icon: 'crisis_alert',
      badge: activeFaultsCount > 0 ? `${activeFaultsCount} ACT` : 'CALM',
      badgeColor: activeFaultsCount > 0 ? 'bg-red-500/20 text-red-400 border border-red-500/40' : 'text-slate-400'
    },
    { id: 'llm-control', label: 'Gemini Copilot', icon: 'smart_toy', badge: 'AI', badgeColor: 'bg-purple-500/20 text-purple-300' },
    { id: 'replay', label: 'Blackbox Replay', icon: 'history', badge: 'REC' },
    { id: 'metrics', label: 'Telemetry Metrics', icon: 'query_stats', badge: '60Hz', badgeColor: 'text-[#51dea3]' },
    { id: 'events-and-logs', label: 'Audit Log', icon: 'terminal', badge: 'LOG' },
    { id: 'settings', label: 'System Settings', icon: 'tune', badge: 'UDP' },
  ];

  return (
    <aside
      className={`fixed left-0 top-14 bottom-14 md:bottom-0 ${
        isCollapsed ? 'w-56 md:w-14' : 'w-56'
      } ${
        mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
      } bg-[#0b0f17]/95 backdrop-blur-2xl border-r border-white/10 z-40 flex flex-col justify-between py-2 select-none transition-all duration-300 ease-out`}
    >
      <div className="flex flex-col gap-1">
        {/* Rail Top: Collapse / Expand Toggle */}
        <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-white/10">
          {!isCollapsed && (
            <span className="font-mono text-[9px] text-slate-400 font-bold tracking-widest truncate">
              NAVIGATION
            </span>
          )}
          <button
            onClick={onToggleCollapse}
            title={isCollapsed ? 'Expand Navigation' : 'Collapse Navigation'}
            className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer mx-auto"
          >
            <span className="material-symbols-outlined text-[18px]">
              {isCollapsed ? 'chevron_right' : 'chevron_left'}
            </span>
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex flex-col gap-1 px-1.5 pt-1">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                title={isCollapsed ? `${item.label} (${item.badge})` : undefined}
                className={`relative flex items-center ${
                  isCollapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2'
                } rounded-xl transition-all cursor-pointer group ${
                  isActive
                    ? 'bg-[#16202e] text-[#38bdf8] font-semibold border border-[#38bdf8]/25'
                    : 'text-slate-400 hover:bg-white/5 hover:text-white border border-transparent'
                }`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                  <span
                    className={`material-symbols-outlined text-[20px] transition-transform duration-200 group-hover:scale-110 ${
                      isActive ? 'text-[#38bdf8]' : ''
                    }`}
                  >
                    {item.icon}
                  </span>
                  {!isCollapsed && (
                    <span className="font-sans text-xs tracking-tight truncate">
                      {item.label}
                    </span>
                  )}
                </div>

                {!isCollapsed ? (
                  <span
                    className={`font-mono text-[9px] px-1.5 py-0.5 rounded tracking-wider ${
                      item.badgeColor || 'bg-white/5 text-slate-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : (
                  // Dot highlight on collapsed if alert or AI
                  (item.id === 'fault-injection' && activeFaultsCount > 0) || item.id === 'overview' ? (
                    <span
                      className={`absolute top-2 right-2 w-1.5 h-1.5 rounded-full ${
                        item.id === 'fault-injection' ? 'bg-red-400' : 'bg-[#51dea3]'
                      }`}
                    />
                  ) : null
                )}

                {/* Collapsed Hover Tooltip */}
                {isCollapsed && (
                  <div className="absolute left-full ml-3 px-2.5 py-1 bg-[#0b0f17] border border-white/10 text-white text-xs font-sans rounded-xl shadow-2xl whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 flex items-center gap-1.5">
                    <span>{item.label}</span>
                    <span className="font-mono text-[10px] text-[#38bdf8] px-1 bg-white/5 rounded">
                      {item.badge}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Rail Bottom: Link Status Indicator */}
      <div className="px-2 pt-2 border-t border-white/10 flex flex-col items-center">
        {!isCollapsed ? (
          <div className="w-full bg-black/40 rounded-xl p-2 border border-white/5 flex flex-col gap-1 font-mono text-[10px]">
            <div className="flex justify-between items-center">
              <span className="text-slate-400 text-[9px]">UAS LINK</span>
              <span className="text-[#51dea3] font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
                ONLINE
              </span>
            </div>
            <div className="flex justify-between text-slate-400 text-[9px]">
              <span>TELEMETRY</span>
              <span className="text-white">60.0 Hz</span>
            </div>
            <div className="flex items-center justify-between pt-1 mt-1 border-t border-white/10 text-[9px] text-slate-400">
              <button
                type="button"
                onClick={() => {
                  onNavigatePath?.('/privacy');
                  onCloseMobile?.();
                }}
                className="hover:text-[#8ad2ff] cursor-pointer"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigatePath?.('/terms');
                  onCloseMobile?.();
                }}
                className="hover:text-[#8ad2ff] cursor-pointer"
              >
                Terms
              </button>
              <a
                href="https://github.com/abhineet-26/HIve/issues"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#8ad2ff]"
              >
                Issues
              </a>
            </div>
          </div>
        ) : (
          <div
            title="UAS LINK: ONLINE (60 Hz Telemetry)"
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex flex-col items-center justify-center cursor-pointer transition-colors"
          >
            <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
            <span className="font-mono text-[7px] text-slate-400 mt-0.5">60Hz</span>
          </div>
        )}
      </div>
    </aside>
  );
};
