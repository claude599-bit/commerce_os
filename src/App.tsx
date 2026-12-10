import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  Boxes,
  Landmark,
  LogOut,
  Receipt,
  RefreshCw,
  Shield,
  ShoppingCart,
  Users,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { localDb } from './offline/db';
import { syncPendingEvents } from './offline/syncEngine';
import { ROLE_LABELS, type Workspace } from './types/commerce';
import { OnboardingView } from './components/OnboardingView';
import { DashboardView } from './components/DashboardView';
import { PosView } from './components/PosView';
import { SalesView } from './components/SalesView';
import { CashView } from './components/CashView';
import { InventoryView } from './components/InventoryView';
import { ThirdPartiesView } from './components/ThirdPartiesView';
import { ExpensesView } from './components/ExpensesView';
import { TeamSettingsView } from './components/TeamSettingsView';
import { PWAInstallButton } from './components/PWAInstallButton';

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeBizId, setActiveBizId] = useState<string>('');
  const [activeBranchId, setActiveBranchId] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const isOnline = useOnlineStatus();

  const loadWorkspaces = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoadingWorkspaces(true);
    try {
      const res = await authFetch('/api/me');
      if (res.ok) {
        const data = await res.json();
        const ws: Workspace[] = data.workspaces || [];
        setWorkspaces(ws);
        if (ws.length > 0) {
          const target = ws.find((w) => w.business.id === activeBizId) || ws[0];
          setActiveBizId(target.business.id);
          if (!target.permissions.canViewDashboard) {
            if (target.permissions.canSell) setActiveTab('pos');
            else if (target.permissions.canManageCatalog) setActiveTab('inventory');
          }
        }
      }
    } catch (e) {
      console.error('Failed to load workspaces:', e);
    } finally {
      setLoadingWorkspaces(false);
    }
  }, [activeBizId]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
      if (u) {
        loadWorkspaces();
      } else {
        setWorkspaces([]);
        setActiveBizId('');
      }
    });
    return () => unsub();
  }, [loadWorkspaces]);

  const activeWorkspace = workspaces.find((w) => w.business.id === activeBizId) || null;

  const refreshQueueCount = useCallback(async () => {
    if (!activeBizId) {
      setPendingSyncCount(0);
      return;
    }
    const count = await localDb.syncQueue
      .where('businessId')
      .equals(activeBizId)
      .filter((i) => i.status === 'queued' || i.status === 'conflict')
      .count();
    setPendingSyncCount(count);
  }, [activeBizId]);

  const handleSyncNow = useCallback(async () => {
    if (!activeBizId || !isOnline || syncing) return;
    setSyncing(true);
    try {
      await syncPendingEvents(activeBizId);
      await refreshQueueCount();
    } catch (e) {
      console.error('Sync failed:', e);
    } finally {
      setSyncing(false);
    }
  }, [activeBizId, isOnline, syncing, refreshQueueCount]);

  useEffect(() => {
    refreshQueueCount();
  }, [refreshQueueCount]);

  useEffect(() => {
    if (isOnline && activeBizId && pendingSyncCount > 0) {
      handleSyncNow();
    }
  }, [isOnline, activeBizId]);

  if (!authReady || (firebaseUser && loadingWorkspaces && workspaces.length === 0)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">Chargement de COMMERCE OS...</div>
      </div>
    );
  }

  if (!firebaseUser || !activeWorkspace) {
    return (
      <OnboardingView
        isAuthenticated={!!firebaseUser}
        userEmail={firebaseUser?.email}
        onBusinessCreated={loadWorkspaces}
      />
    );
  }

  const perms = activeWorkspace.permissions;

  const navItems = [
    ...(perms.canViewDashboard
      ? [{ id: 'dashboard', label: 'Vue d’ensemble', icon: BarChart3 }]
      : []),
    ...(perms.canSell ? [{ id: 'pos', label: 'Vendre (Caisse)', icon: ShoppingCart }] : []),
    { id: 'sales', label: 'Ventes & Tickets', icon: Receipt },
    ...(perms.canCloseOwnCashSession || perms.canCloseAnyCashSession || perms.canViewDashboard
      ? [{ id: 'cash', label: 'Caisse', icon: Landmark }]
      : []),
    ...(perms.canManageCatalog || perms.canReceivePurchase || perms.canAdjustStock || perms.canViewDashboard
      ? [{ id: 'inventory', label: 'Stock & Achats', icon: Boxes }]
      : []),
    { id: 'parties', label: 'Clients & Dettes', icon: Users },
    ...(perms.canRecordExpense || perms.canViewDashboard
      ? [{ id: 'expenses', label: 'Dépenses', icon: Wallet }]
      : []),
    ...(perms.canManageTeam || perms.canViewDashboard
      ? [{ id: 'team', label: 'Équipe & Audit', icon: Shield }]
      : []),
  ];

  const mobileTabs = navItems.slice(0, 4);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="px-5 py-4 border-b border-slate-200">
          <div className="text-base font-bold tracking-tight text-slate-900">COMMERCE OS</div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {activeWorkspace.business.name} · {ROLE_LABELS[perms.role]}
          </div>
        </div>

        {workspaces.length > 1 && (
          <div className="px-4 pt-3">
            <select
              value={activeBizId}
              onChange={(e) => setActiveBizId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800"
            >
              {workspaces.map((w) => (
                <option key={w.business.id} value={w.business.id}>
                  {w.business.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-teal-50 text-teal-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2.5">
          <PWAInstallButton />
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="truncate">{firebaseUser.email}</span>
            <button
              type="button"
              onClick={() => logOut()}
              title="Déconnexion"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-16 lg:pb-0">
        {/* Top Utility Header */}
        <header className="no-print sticky top-0 z-30 h-14 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden text-sm font-bold text-slate-900 truncate">
              {activeWorkspace.business.name}
            </span>
            <select
              aria-label="Établissement"
              value={activeBranchId}
              onChange={(e) => setActiveBranchId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 max-w-[180px]"
            >
              {perms.canViewDashboard && <option value="all">Tous établissements</option>}
              {activeWorkspace.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span
              className={`flex items-center gap-1.5 text-xs font-medium ${
                isOnline ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isOnline ? 'En ligne' : 'Hors ligne'}</span>
            </span>

            {pendingSyncCount > 0 && (
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={!isOnline || syncing}
                className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {pendingSyncCount} à sync
              </button>
            )}

            <div className="lg:hidden">
              <PWAInstallButton />
            </div>

            <button
              type="button"
              onClick={() => logOut()}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Déconnexion"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 mx-auto w-full max-w-7xl p-4 sm:p-6">
          {activeTab === 'dashboard' && perms.canViewDashboard && (
            <DashboardView
              workspace={activeWorkspace}
              branchId={activeBranchId}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'pos' && perms.canSell && (
            <PosView
              workspace={activeWorkspace}
              branchId={activeBranchId}
              isOnline={isOnline}
              onSyncQueueChanged={refreshQueueCount}
              onOpenCashView={() => setActiveTab('cash')}
            />
          )}
          {activeTab === 'sales' && (
            <SalesView workspace={activeWorkspace} onSyncNow={handleSyncNow} />
          )}
          {activeTab === 'cash' && (
            <CashView workspace={activeWorkspace} branchId={activeBranchId} />
          )}
          {activeTab === 'inventory' && (
            <InventoryView workspace={activeWorkspace} branchId={activeBranchId} />
          )}
          {activeTab === 'parties' && (
            <ThirdPartiesView workspace={activeWorkspace} branchId={activeBranchId} />
          )}
          {activeTab === 'expenses' && (
            <ExpensesView workspace={activeWorkspace} branchId={activeBranchId} />
          )}
          {activeTab === 'team' && (
            <TeamSettingsView
              workspace={activeWorkspace}
              onRefreshWorkspace={loadWorkspaces}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (<= 64px, within 15% sticky cap) */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-slate-200 bg-white/95 backdrop-blur-md grid grid-cols-4 items-center">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 cursor-pointer ${
                active ? 'text-teal-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
