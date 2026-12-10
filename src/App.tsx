import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  Bell,
  FilePlus2,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PackageSearch,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { auth, isFirebaseConfigured } from './lib/firebase.ts';
import {
  checkIsAdmin,
  ensureUserProfile,
  fetchAllItemsForAdmin,
  fetchClaimsForUser,
  fetchPublicItems,
  fetchUserMatches,
  markNotificationRead,
  subscribeUserNotifications,
} from './lib/firestoreService.ts';
import {
  DEMO_CLAIMS,
  DEMO_ITEMS,
  DEMO_MATCHES,
  DEMO_NOTIFICATIONS,
  DEMO_SECRETS,
} from './lib/demoData.ts';
import type {
  ItemMatch,
  ItemStatus,
  ItemType,
  LostFoundItem,
  MatchCandidateResult,
  OwnershipClaim,
  UserNotification,
} from './shared/types.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { DashboardOverview } from './components/DashboardOverview.tsx';
import { BrowseItemsView } from './components/BrowseItemsView.tsx';
import { ReportItemView } from './components/ReportItemView.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { ItemDetailModal } from './components/ItemDetailModal.tsx';

type WorkspaceTab =
  | 'overview'
  | 'browse'
  | 'report-lost'
  | 'report-found'
  | 'notifications'
  | 'admin';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [inWorkspace, setInWorkspace] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  const [items, setItems] = useState<LostFoundItem[]>(DEMO_ITEMS);
  const [matches, setMatches] = useState<ItemMatch[]>(DEMO_MATCHES);
  const [claims, setClaims] = useState<OwnershipClaim[]>(DEMO_CLAIMS);
  const [notifications, setNotifications] = useState<UserNotification[]>(DEMO_NOTIFICATIONS);
  const [demoSecrets, setDemoSecrets] = useState<Record<string, string>>(DEMO_SECRETS);
  const [loadingData, setLoadingData] = useState(false);

  const [selectedItem, setSelectedItem] = useState<LostFoundItem | null>(null);

  // Listen to Firebase Auth state
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      setDemoMode(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setAuthReady(false);
      setIsAdmin(false);
      setUser(nextUser);
      if (nextUser) {
        setDemoMode(false);
        setInWorkspace(true);
        try {
          if (nextUser.emailVerified) {
            await ensureUserProfile(nextUser);
          }
          const adminStatus = await checkIsAdmin(nextUser);
          setIsAdmin(adminStatus);
        } catch (err) {
          console.warn('Profile setup note:', err);
          setIsAdmin(false);
        }
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    if (!isFirebaseConfigured || (demoMode && !user)) {
      setItems(DEMO_ITEMS);
      setMatches(DEMO_MATCHES);
      setClaims(DEMO_CLAIMS);
      setNotifications(DEMO_NOTIFICATIONS);
      return;
    }

    setLoadingData(true);
    try {
      const loadedItems = isAdmin
        ? await fetchAllItemsForAdmin()
        : await fetchPublicItems();
      setItems(loadedItems.length > 0 ? loadedItems : []);

      if (user) {
        const [loadedMatches, loadedClaims] = await Promise.all([
          fetchUserMatches(user.uid, isAdmin),
          fetchClaimsForUser(user.uid, isAdmin),
        ]);
        setMatches(loadedMatches);
        setClaims(loadedClaims);
      }
    } catch (err) {
      console.error('Data load error:', err);
    } finally {
      setLoadingData(false);
    }
  }, [user, isAdmin, demoMode]);

  useEffect(() => {
    if (!authReady) return;
    void loadWorkspaceData();
  }, [authReady, loadWorkspaceData]);

  // Real-time notifications listener for signed-in users
  useEffect(() => {
    if (!authReady || !user || !isFirebaseConfigured) return;
    const unsubscribe = subscribeUserNotifications(user.uid, (nextNotifs) => {
      setNotifications(nextNotifs);
    });
    return unsubscribe;
  }, [authReady, user]);

  function handleOpenAuth(mode: 'login' | 'register' = 'login') {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }

  function handleEnterWorkspace(asDemo: boolean) {
    if (asDemo && !user) {
      setDemoMode(true);
    }
    setInWorkspace(true);
    setActiveTab('overview');
  }

  async function handleSignOut() {
    if (user) {
      await signOut(auth);
    }
    setDemoMode(false);
    setInWorkspace(false);
    setSelectedItem(null);
  }

  function handleItemCreated(
    newItem: LostFoundItem,
    newMatches: MatchCandidateResult[],
    secretDetail?: string
  ) {
    setItems((prev) => [newItem, ...prev]);

    if (secretDetail && !user) {
      setDemoSecrets((prev) => ({ ...prev, [newItem.id]: secretDetail }));
    }

    if (newMatches.length > 0) {
      const strong = newMatches.filter((m) => m.score >= 55).slice(0, 3);
      if (strong.length > 0) {
        const mappedMatches: ItemMatch[] = strong.map((m) => ({
          id: `match_${newItem.id}_${m.candidateId}`,
          lostItemId: newItem.type === 'lost' ? newItem.id : m.candidateId,
          foundItemId: newItem.type === 'found' ? newItem.id : m.candidateId,
          lostOwnerId: newItem.type === 'lost' ? newItem.reporterId : m.candidate.reporterId,
          foundOwnerId: newItem.type === 'found' ? newItem.reporterId : m.candidate.reporterId,
          lostItemTitle: newItem.type === 'lost' ? newItem.title : m.candidate.title,
          foundItemTitle: newItem.type === 'found' ? newItem.title : m.candidate.title,
          score: m.score,
          reasons: m.reasons,
          status: 'pending',
          createdBy: newItem.reporterId,
          createdAtIso: new Date().toISOString(),
        }));
        setMatches((prev) => [...mappedMatches, ...prev]);

        if (!user) {
          const demoAlert: UserNotification = {
            id: `demo_notif_${Date.now()}`,
            userId: 'demo_user',
            type: 'match',
            title: `Potential ${strong[0].score}% Match Found`,
            message: `"${newItem.title}" matched "${strong[0].candidate.title}" (${strong[0].reasons[0] || 'High attribute overlap'}).`,
            relatedItemId: strong[0].candidateId,
            matchScore: strong[0].score,
            read: false,
            createdBy: 'demo_user',
            createdAtIso: new Date().toISOString(),
          };
          setNotifications((prev) => [demoAlert, ...prev]);
        }
      }
    }
  }

  function handleClaimSubmitted(claim: OwnershipClaim) {
    setClaims((prev) => [claim, ...prev]);
    if (!user) {
      setNotifications((prev) => [
        {
          id: `demo_notif_claim_${Date.now()}`,
          userId: 'demo_user',
          type: 'claim_received',
          title: 'Ownership Claim Submitted',
          message: `Verification proof recorded for "${claim.itemTitle}".`,
          relatedItemId: claim.itemId,
          read: false,
          createdBy: 'demo_user',
          createdAtIso: new Date().toISOString(),
        },
        ...prev,
      ]);
    }
  }

  function handleClaimReviewed(claimId: string, decision: 'approved' | 'rejected') {
    setClaims((prev) =>
      prev.map((c) => {
        if (c.id !== claimId) return c;
        if (decision === 'approved') {
          setItems((currItems) =>
            currItems.map((it) => (it.id === c.itemId ? { ...it, status: 'resolved' } : it))
          );
        }
        return { ...c, status: decision };
      })
    );
  }

  async function handleMarkNotificationRead(notifId: string) {
    setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, read: true } : n)));
    if (user && !demoMode) {
      await markNotificationRead(notifId);
    }
  }

  function handleReportType(type: ItemType) {
    setInWorkspace(true);
    setActiveTab(type === 'lost' ? 'report-lost' : 'report-found');
    setMobileMenuOpen(false);
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    hidden?: boolean;
  }> = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'browse', label: 'Browse Items', icon: Search },
    { id: 'report-lost', label: 'Report Lost', icon: FilePlus2 },
    { id: 'report-found', label: 'Report Found', icon: PackageSearch },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    {
      id: 'admin',
      label: 'Admin Console',
      icon: ShieldCheck,
      hidden: !isAdmin && !demoMode,
    },
  ];

  const activeBreadcrumb =
    navItems.find((item) => item.id === activeTab)?.label || 'Dashboard';

  return (
    <ErrorBoundary>
      {!inWorkspace ? (
        <LandingPage
          items={items}
          onOpenAuth={handleOpenAuth}
          onEnterWorkspace={handleEnterWorkspace}
          onSelectItem={(item) => {
            setInWorkspace(true);
            setActiveTab('browse');
            setSelectedItem(item);
          }}
        />
      ) : (
        <div className="min-h-screen bg-slate-50 text-slate-900 flex">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0">
            <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setInWorkspace(false)}
                className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap"
              >
                FindIt AI
              </button>
            </div>

            <nav aria-label="Workspace navigation" className="flex-1 p-4 space-y-1">
              {navItems
                .filter((n) => !n.hidden)
                .map((nav) => {
                  const Icon = nav.icon;
                  const active = activeTab === nav.id;
                  return (
                    <button
                      key={nav.id}
                      type="button"
                      onClick={() => setActiveTab(nav.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <span className="inline-flex items-center gap-3">
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        {nav.label}
                      </span>
                      {typeof nav.badge === 'number' && (
                        <span className="font-mono tabular-nums text-xs font-bold text-blue-700">
                          {nav.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
            </nav>

            <div className="p-4 border-t border-slate-200 space-y-3">
              <button
                type="button"
                onClick={() => setInWorkspace(false)}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <Home className="w-4 h-4" aria-hidden="true" />
                Back to Public Home
              </button>

              {user ? (
                <div className="space-y-2 pt-1">
                  <div className="px-3">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {user.displayName || user.email}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {isAdmin ? 'Administrator' : 'Verified Member'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => handleOpenAuth('login')}
                  className="w-full flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  Sign In for Live Sync
                </button>
              )}
            </div>
          </aside>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-40 lg:hidden flex">
              <div
                className="fixed inset-0 bg-slate-900/40"
                onClick={() => setMobileMenuOpen(false)}
                aria-hidden="true"
              />
              <aside className="relative w-72 max-w-full bg-white h-full flex flex-col border-r border-slate-200 z-10">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-lg font-bold text-slate-900 font-display">FindIt AI</span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
                <nav className="flex-1 p-4 space-y-1">
                  {navItems
                    .filter((n) => !n.hidden)
                    .map((nav) => {
                      const Icon = nav.icon;
                      const active = activeTab === nav.id;
                      return (
                        <button
                          key={nav.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(nav.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-lg ${
                            active ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700'
                          }`}
                        >
                          <span className="inline-flex items-center gap-3">
                            <Icon className="w-4 h-4" aria-hidden="true" />
                            {nav.label}
                          </span>
                          {typeof nav.badge === 'number' && (
                            <span className="font-mono tabular-nums text-xs font-bold text-blue-700">
                              {nav.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                </nav>
                <div className="p-4 border-t border-slate-200 space-y-2">
                  {user ? (
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg"
                    >
                      Sign Out
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleOpenAuth('login');
                      }}
                      className="w-full py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg"
                    >
                      Sign In
                    </button>
                  )}
                </div>
              </aside>
            </div>
          )}

          {/* Main Viewport */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Top Workspace Header */}
            <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  <Menu className="w-5 h-5" aria-hidden="true" />
                </button>
                <span className="text-xs text-slate-500 whitespace-nowrap">
                  Workspace <span aria-hidden="true">/</span>{' '}
                  <span className="font-semibold text-slate-900">{activeBreadcrumb}</span>
                </span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('notifications')}
                  aria-label="View notifications"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Bell className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  <span className="font-mono tabular-nums">{unreadCount}</span>
                </button>

                {!user && (
                  <button
                    type="button"
                    onClick={() => handleOpenAuth('login')}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </header>

            {/* Clear Demonstration Mode Banner when exploring without auth */}
            {!user && demoMode && (
              <div className="bg-blue-50 border-b border-blue-200 px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-blue-950">
                <span>
                  <strong>Demonstration Mode:</strong> You are exploring sample Lost &amp; Found
                  records locally. Sign in with Google or Email to save reports to Firebase
                  Firestore.
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenAuth('login')}
                  className="font-semibold text-blue-700 hover:underline whitespace-nowrap self-start sm:self-center"
                >
                  Sign In Now
                </button>
              </div>
            )}

            <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
              {activeTab === 'overview' && (
                <DashboardOverview
                  items={items}
                  matches={matches}
                  claims={claims}
                  notifications={notifications}
                  onNavigate={(tab) => setActiveTab(tab)}
                  onSelectItem={setSelectedItem}
                  onReportType={handleReportType}
                />
              )}

              {activeTab === 'browse' && (
                <BrowseItemsView
                  items={items}
                  loading={loadingData}
                  onSelectItem={setSelectedItem}
                  onNavigateReport={handleReportType}
                />
              )}

              {activeTab === 'report-lost' && (
                <ReportItemView
                  key="lost"
                  defaultType="lost"
                  user={user}
                  demoMode={demoMode}
                  existingItems={items}
                  onItemCreated={handleItemCreated}
                  onSelectItem={setSelectedItem}
                  onRequireAuth={() => handleOpenAuth('login')}
                />
              )}

              {activeTab === 'report-found' && (
                <ReportItemView
                  key="found"
                  defaultType="found"
                  user={user}
                  demoMode={demoMode}
                  existingItems={items}
                  onItemCreated={handleItemCreated}
                  onSelectItem={setSelectedItem}
                  onRequireAuth={() => handleOpenAuth('login')}
                />
              )}

              {activeTab === 'notifications' && (
                <NotificationsView
                  notifications={notifications}
                  items={items}
                  onMarkRead={handleMarkNotificationRead}
                  onSelectItem={setSelectedItem}
                />
              )}

              {activeTab === 'admin' && (
                <AdminDashboard
                  items={items}
                  claims={claims}
                  user={user}
                  isAdmin={isAdmin}
                  demoMode={demoMode}
                  onSelectItem={setSelectedItem}
                  onItemStatusChanged={(itemId: string, status: ItemStatus) =>
                    setItems((prev) =>
                      prev.map((it) => (it.id === itemId ? { ...it, status } : it))
                    )
                  }
                  onItemDeleted={(itemId: string) =>
                    setItems((prev) => prev.filter((it) => it.id !== itemId))
                  }
                  onClaimReviewed={handleClaimReviewed}
                />
              )}
            </main>
          </div>
        </div>
      )}

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authModalMode}
        onEnterDemo={() => {
          setDemoMode(true);
          setInWorkspace(true);
        }}
      />

      <ItemDetailModal
        item={selectedItem}
        allItems={items}
        claims={claims}
        user={user}
        isAdmin={isAdmin}
        demoMode={demoMode}
        demoSecrets={demoSecrets}
        onClose={() => setSelectedItem(null)}
        onSelectItem={setSelectedItem}
        onClaimSubmitted={handleClaimSubmitted}
        onClaimReviewed={handleClaimReviewed}
        onRequireAuth={() => handleOpenAuth('login')}
      />
    </ErrorBoundary>
  );
}
