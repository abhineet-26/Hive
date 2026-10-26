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
  airborneCount: number;
  activeFaultsCount: number;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  airborneCount,
  activeFaultsCount,
  isCollapsed = false,
  onToggleCollapse
}) => {
  const navItems: Array<{
    id: NavTabId;
    label: string;
    icon: string;
    badge: string;
    badgeColor?: string;
    iconColor?: string;
  }> = [
    { id: 'overview', label: 'Overview', icon: 'deployed_code', badge: '3D', badgeColor: 'bg-[#51dea3]/20 text-[#51dea3]' },
    { id: 'swarm', label: 'Swarm', icon: 'hub', badge: `${airborneCount}` },
    { id: 'scenarios', label: 'Scenarios', icon: 'map', badge: 'G-07' },
    { id: 'environment', label: 'Environment', icon: 'air', badge: '14KT', badgeColor: 'text-[#F5B84B]' },
    {
      id: 'fault-injection',
      label: 'Fault Injection',
      icon: 'warning',
      badge: activeFaultsCount > 0 ? `${activeFaultsCount} ACTIVE` : 'CHAOS',
      badgeColor: activeFaultsCount > 0 ? 'bg-[#F06B72]/20 text-[#F06B72] border border-[#F06B72]/40 font-bold' : 'text-[#F06B72]'
    },
    { id: 'llm-control', label: 'LLM Control', icon: 'auto_awesome', badge: 'AI', badgeColor: 'bg-[#d2c1ff]/20 text-[#d2c1ff]', iconColor: 'text-[#d2c1ff]' },
    { id: 'replay', label: 'Replay', icon: 'history', badge: 'REC' },
    { id: 'metrics', label: 'Metrics', icon: 'monitoring', badge: 'TELE', badgeColor: 'text-[#51dea3]' },
    { id: 'events-and-logs', label: 'Events & Logs', icon: 'terminal', badge: 'AUDIT' },
    { id: 'settings', label: 'Settings', icon: 'tune', badge: 'UDP' },
  ];

  return (
    <aside
      className={`fixed left-0 top-14 bottom-0 ${
        isCollapsed ? 'w-16' : 'w-64'
      } bg-[#101925] border-r border-[#2A384A] z-40 flex flex-col justify-between py-3 select-none transition-all duration-300 ease-in-out`}
    >
      <div className="flex flex-col gap-1 px-2">
        {/* Header with Title & Collapse Toggle */}
        <div className={`px-2 py-1 font-mono text-[10px] text-[#9BAABD] tracking-widest font-semibold flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
          {!isCollapsed && <span>MISSION NAVIGATION</span>}
          <button
            onClick={onToggleCollapse}
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            className="p-1 rounded text-[#9BAABD] hover:text-[#8ad2ff] hover:bg-[#151F2D] transition-colors cursor-pointer flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[18px]">
              {isCollapsed ? 'menu_open' : 'keyboard_double_arrow_left'}
            </span>
          </button>
        </div>

        <nav className="flex flex-col gap-0.5 mt-1">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                title={isCollapsed ? `${item.label} (${item.badge})` : undefined}
                className={`flex items-center ${
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2'
                } rounded text-left transition-colors relative group cursor-pointer ${
                  isActive
                    ? 'bg-[#1B2838] text-[#8ad2ff] font-semibold border-l-2 border-[#8ad2ff] shadow-sm'
                    : 'text-[#9BAABD] hover:bg-[#151F2D] hover:text-[#EAF1F8]'
                }`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
                  <span className={`material-symbols-outlined text-[19px] ${item.iconColor || ''}`}>
                    {item.icon}
                  </span>
                  {!isCollapsed && <span className="font-sans text-[13px]">{item.label}</span>}
                </div>

                {!isCollapsed ? (
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded tracking-wider ${
                      item.badgeColor || 'bg-[#1a2028] text-[#9BAABD]'
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : (
                  /* Floating mini badge dot or tooltip in collapsed mode */
                  item.badge === '3D' || item.badge === 'AI' || activeFaultsCount > 0 ? (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#8ad2ff]/80" />
                  ) : null
                )}

                {/* Collapsed Hover Tooltip */}
                {isCollapsed && (
                  <div className="absolute left-full ml-2 px-2.5 py-1 bg-[#151F2D] border border-[#2A384A] text-white text-xs font-sans rounded shadow-xl whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 flex items-center gap-1.5">
                    <span>{item.label}</span>
                    <span className="font-mono text-[10px] text-[#8ad2ff] px-1 bg-[#101925] rounded">{item.badge}</span>
                  </div>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Daemon Link Hardware Indicator */}
      <div className={`px-2 pt-2 border-t border-[#2A384A] flex flex-col gap-1.5 ${isCollapsed ? 'items-center' : ''}`}>
        {!isCollapsed ? (
          <>
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-[10px] text-[#9BAABD] tracking-wider font-semibold">
                DAEMON LINK
              </span>
              <span className="flex items-center gap-1.5 font-mono text-[10px] text-[#51dea3] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#51dea3]"></span>
                ACTIVE
              </span>
            </div>

            <div className="p-2 bg-[#151F2D] rounded border border-[#2A384A] font-mono text-[11px] text-[#9BAABD] flex flex-col gap-0.5">
              <div className="flex justify-between">
                <span className="text-[#EAF1F8] font-bold">PID 40921</span>
                <span className="text-[#8ad2ff]">0.4% CPU</span>
              </div>
              <div className="flex justify-between text-[#9BAABD]">
                <span>MEMORY</span>
                <span className="text-[#EAF1F8]">118.2 MB</span>
              </div>
            </div>
          </>
        ) : (
          <div
            title="Daemon Link: ACTIVE (PID 40921 · 0.4% CPU)"
            className="w-10 h-10 rounded bg-[#151F2D] border border-[#2A384A] flex flex-col items-center justify-center cursor-pointer hover:border-[#51dea3]/50 transition-colors"
          >
            <span className="w-2 h-2 rounded-full bg-[#51dea3]"></span>
            <span className="font-mono text-[8px] text-[#9BAABD] mt-0.5">LINK</span>
          </div>
        )}
      </div>
    </aside>
  );
};
