import React, { useEffect } from 'react';
import {
  LayoutGrid,
  Calendar,
  Users,
  BarChart3,
  BookOpen,
  FileText,
  FlaskConical,
  MessageSquare,
  CircleDollarSign,
  CreditCard,
  FolderOpen,
  Settings,
  ShieldCheck,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { ModuleKey, User } from '../../types';

interface SidebarProps {
  activeModule: ModuleKey;
  onSelectModule: (mod: ModuleKey) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  user: User | null;
  clinicName: string;
  onLogout: () => void;
}

interface NavItem {
  key: ModuleKey;
  label: string;
  icon: React.ReactNode;
  adminOnly?: boolean;
}

const GENERAL_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: <LayoutGrid className="h-[18px] w-[18px]" /> },
  { key: 'schedule', label: 'Schedule', icon: <Calendar className="h-[18px] w-[18px]" /> },
  { key: 'patients', label: 'Patients', icon: <Users className="h-[18px] w-[18px]" /> },
  { key: 'statistics', label: 'Statistics & reports', icon: <BarChart3 className="h-[18px] w-[18px]" /> },
  { key: 'education', label: 'Education', icon: <BookOpen className="h-[18px] w-[18px]" /> },
  { key: 'prescriptions', label: 'Prescriptions', icon: <FileText className="h-[18px] w-[18px]" /> },
  { key: 'test-results', label: 'Test results', icon: <FlaskConical className="h-[18px] w-[18px]" /> },
];

const TOOLS_ITEMS: NavItem[] = [
  { key: 'chats', label: 'Chats & calls', icon: <MessageSquare className="h-[18px] w-[18px]" /> },
  { key: 'billing', label: 'Billing', icon: <CircleDollarSign className="h-[18px] w-[18px]" /> },
  { key: 'payments', label: 'Payments', icon: <CreditCard className="h-[18px] w-[18px]" /> },
  { key: 'documents', label: 'Documents base', icon: <FolderOpen className="h-[18px] w-[18px]" /> },
  { key: 'settings', label: 'Settings', icon: <Settings className="h-[18px] w-[18px]" /> },
  { key: 'admin', label: 'Admin panel', icon: <ShieldCheck className="h-[18px] w-[18px]" />, adminOnly: true },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelectModule,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  user,
  clinicName,
  onLogout,
}) => {
  const brandWord = clinicName.split(' ')[0].toLowerCase() || 'intelly';

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handleSelect = (key: ModuleKey) => {
    onSelectModule(key);
    onCloseMobile();
  };

  const renderNavSection = (title: string, items: NavItem[]) => {
    const visible = items.filter((item) => !item.adminOnly || user?.role === 'admin');
    return (
      <div className="mt-5 first:mt-0">
        {!collapsed && (
          <div className="mb-2 px-5 text-[11px] font-medium tracking-wide text-white/40">
            {title}
          </div>
        )}
        <ul className="space-y-1">
          {visible.map((item) => {
            const isActive = activeModule === item.key;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => handleSelect(item.key)}
                  title={collapsed ? item.label : undefined}
                  className={`group relative flex w-full items-center gap-3.5 px-5 py-2.5 text-left text-sm font-medium transition-all duration-150 ${
                    isActive ? 'text-white' : 'text-white/60 hover:bg-white/5 hover:text-white'
                  } ${collapsed ? 'justify-center px-0' : ''}`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-clinic-pink" />
                  )}
                  <span
                    className={`shrink-0 transition-colors ${
                      isActive ? 'text-clinic-pink' : 'text-white/60 group-hover:text-white'
                    }`}
                  >
                    {item.icon}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  const sidebarContent = (
    <div className="relative flex h-full flex-col justify-between rounded-4xl bg-clinic-black py-6 text-white shadow-frame">
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className="hidden lg:flex absolute -right-3 top-14 z-20 h-6 w-6 items-center justify-center rounded-full bg-clinic-pink text-clinic-black shadow-md transition hover:scale-110"
      >
        {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
      </button>

      <button
        type="button"
        onClick={onCloseMobile}
        aria-label="Close navigation menu"
        className="lg:hidden absolute right-4 top-5 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex min-h-0 flex-1 flex-col">
        <div className={`mb-6 flex items-center gap-2.5 px-6 ${collapsed ? 'justify-center px-2' : ''}`}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-clinic-pink text-clinic-black font-extrabold text-sm">
            {brandWord.slice(0, 1).toUpperCase()}
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <span className="block truncate text-xl font-extrabold tracking-tight text-white">
                {brandWord}
              </span>
              <span className="block truncate text-[10px] font-medium uppercase tracking-widest text-white/40">
                Clinic ERP
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto pr-1">
          {renderNavSection('General', GENERAL_ITEMS)}
          <div className="my-4 mx-5 border-t border-white/10" />
          {renderNavSection('Tools', TOOLS_ITEMS)}
        </div>
      </div>

      <div className="mt-4 border-t border-white/10 pt-4">
        {!collapsed && user && (
          <div className="mb-3 mx-4 rounded-2xl bg-white/5 px-3 py-2.5">
            <div className="truncate text-xs font-semibold text-white">{user.full_name}</div>
            <div className="mt-0.5 flex items-center justify-between">
              <span className="text-[11px] capitalize text-clinic-pink">{user.role}</span>
              <span className="h-2 w-2 rounded-full bg-emerald-400" title="Verified session" />
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={onLogout}
          title="Log out"
          className={`flex w-full items-center gap-3.5 px-5 py-2 text-sm font-medium text-white/65 transition hover:text-clinic-pink ${
            collapsed ? 'justify-center px-0' : ''
          }`}
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" />
          {!collapsed && <span>Log out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`no-print hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[84px]' : 'w-[240px]'
        }`}
      >
        <div className="sticky top-4 h-[calc(100vh-2rem)]">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 h-full w-[264px] p-3">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
