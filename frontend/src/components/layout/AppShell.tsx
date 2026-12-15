import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { ToastContainer } from '../ui/DesignSystem';
import { ModuleKey, SearchScope, ToastMessage, User } from '../../types';

interface AppShellProps {
  activeModule: ModuleKey;
  onSelectModule: (mod: ModuleKey) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchScope: SearchScope;
  onSearchScopeChange: (s: SearchScope) => void;
  onSearchSubmit: () => void;
  user: User | null;
  clinicName: string;
  pendingCount: number;
  todaysAppointmentsCount: number;
  onLogout: () => void;
  toasts: ToastMessage[];
  onDismissToast: (id: string) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeModule,
  onSelectModule,
  searchQuery,
  onSearchChange,
  searchScope,
  onSearchScopeChange,
  onSearchSubmit,
  user,
  clinicName,
  pendingCount,
  todaysAppointmentsCount,
  onLogout,
  toasts,
  onDismissToast,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-clinic-cream p-2 sm:p-4 lg:p-5">
      <div className="mx-auto flex w-full max-w-[1600px] gap-4 lg:gap-6">
        <Sidebar
          activeModule={activeModule}
          onSelectModule={onSelectModule}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          user={user}
          clinicName={clinicName}
          onLogout={onLogout}
        />

        <div className="flex min-w-0 flex-1 flex-col gap-5 pb-6">
          <Topbar
            searchQuery={searchQuery}
            onSearchChange={onSearchChange}
            searchScope={searchScope}
            onSearchScopeChange={onSearchScopeChange}
            onSearchSubmit={onSearchSubmit}
            onOpenMobileMenu={() => setMobileOpen(true)}
            onNavigate={onSelectModule}
            user={user}
            pendingCount={pendingCount}
            todaysAppointmentsCount={todaysAppointmentsCount}
          />

          <main className="min-w-0 flex-1 animate-fade-in">{children}</main>
        </div>
      </div>

      <ToastContainer toasts={toasts} onDismiss={onDismissToast} />
    </div>
  );
};
