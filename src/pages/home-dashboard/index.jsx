import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAccountAccess } from '../../components/ui/AccountAccess';
import { accountHome } from '../../lib/management';
import { SanitizationTaskBanner } from '../maintenance-task';
import { useLocation, useNavigate } from 'react-router-dom';
import { useUser, useAuth } from '@clerk/react';

import BottomTabNavigation from '../../components/ui/BottomTabNavigation';
import NotificationToast from '../../components/ui/NotificationToast';
import BalanceCard from './components/BalanceCard';
import { useDispenseFlow } from '../water-dispensing-control/FlowProvider';

import Icon from '../../components/AppIcon';
import Agua24Brand from '../../components/Agua24Brand';
import SeasonalOverlay, { SeasonalGreeting } from '../../components/ui/SeasonalOverlay';
import { loadCustomerSummary, readCustomerSummary, recordCustomerWallet } from '../../lib/customerSummary.mjs';


const HomeDashboard = () => {
  const navigate = useNavigate();
  const accountAccess = useAccountAccess();
  const location = useLocation();
  const { isLoaded: isClerkLoaded, isSignedIn, user } = useUser();
  const { getToken, userId } = useAuth();
  const { balanceCents, setTelemetryEnabled, pollInputs } = useDispenseFlow();
  const flowActions = useRef({ setTelemetryEnabled, pollInputs });
  flowActions.current = { setTelemetryEnabled, pollInputs };

  const [dashboard, setDashboard] = useState(() => readCustomerSummary(userId));
  const [dashboardLoading, setDashboardLoading] = useState(() => !readCustomerSummary(userId));
  const [dashboardRefreshing, setDashboardRefreshing] = useState(false);
  const [dashboardError, setDashboardError] = useState('');
  const [dispenseLoading, setDispenseLoading] = useState(false);
  const hasLoadedDashboardRef = useRef(Boolean(readCustomerSummary(userId)));
  const refreshTimeoutRef = useRef(null);
  const dashboardRequest = useRef(0), dashboardOwner = useRef(userId);
  const dashboardDataOwner = useRef(userId);
  dashboardOwner.current = userId;

  useEffect(() => {
    const cached = readCustomerSummary(userId);
    dashboardDataOwner.current = userId;
    setDashboard(cached); setDashboardLoading(!cached);
    hasLoadedDashboardRef.current = Boolean(cached);
  }, [userId]);

  const displayName = useMemo(() => {
    if (!user) return 'AGUA/24';
    const base =
      user.firstName ||
      user.fullName ||
      user.username ||
      user.primaryEmailAddress?.emailAddress?.split('@')[0] ||
      'AGUA/24';
    return base.split(' ')[0];
  }, [user]);

  const fetchDashboard = async ({ silent = false } = {}) => {
    if (!userId) return;
    const requestNumber = ++dashboardRequest.current;
    const shouldKeepCurrentView = silent || hasLoadedDashboardRef.current || Boolean(dashboard);

    try {
      setDashboardError('');
      if (shouldKeepCurrentView) {
        setDashboardRefreshing(true);
      } else {
        setDashboardLoading(true);
      }

      const data = await loadCustomerSummary(userId, getToken);
      if (dashboardOwner.current !== userId || dashboardRequest.current !== requestNumber) return;
      setDashboard(data);
      dashboardDataOwner.current = userId;
      hasLoadedDashboardRef.current = true;
    } catch (error) {
      if (dashboardOwner.current !== userId || dashboardRequest.current !== requestNumber) return;
      console.error(error);
      const message = error.message || 'Error cargando dashboard';
      setDashboardError(message);
      if (!shouldKeepCurrentView) {
        setDashboard(null);
      } else {
        window.showToast?.(message, 'error');
      }
    } finally {
      if (dashboardOwner.current === userId && dashboardRequest.current === requestNumber) {
        setDashboardLoading(false); setDashboardRefreshing(false);
      }
    }
  };

  useEffect(() => {
    if (isClerkLoaded && isSignedIn) {
      fetchDashboard({ silent: hasLoadedDashboardRef.current });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isClerkLoaded, isSignedIn, userId]);

  useEffect(() => {
    if (!isClerkLoaded || !isSignedIn || !location.state?.walletUpdatedAt) return;
    if (location.state.walletUserId && location.state.walletUserId !== userId) return;

    const {
      balanceCents: nextTotalCents,
      realBalanceCents: nextRealCents,
      bonusBalanceCents: nextBonusCents,
    } = location.state;

    if (
      Number.isFinite(nextTotalCents)
      || Number.isFinite(nextRealCents)
      || Number.isFinite(nextBonusCents)
    ) {
      setDashboard((current) => (
        current
          ? {
              ...current,
              wallet: {
                ...current.wallet,
                ...(Number.isFinite(nextTotalCents)
                  ? {
                      balanceCents: nextTotalCents,
                      totalAvailableCents: nextTotalCents,
                    }
                  : {}),
                ...(Number.isFinite(nextRealCents) ? { realBalanceCents: nextRealCents } : {}),
                ...(Number.isFinite(nextBonusCents) ? { bonusBalanceCents: nextBonusCents } : {}),
              },
            }
          : current
      ));
    }

    fetchDashboard({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isClerkLoaded, isSignedIn, userId, location.state?.walletUpdatedAt]);

  useEffect(() => {
    if (!Number.isFinite(balanceCents) || !dashboard?.wallet) return;
    setDashboard((current) => (
      current && current.wallet?.balanceCents === balanceCents && current.wallet?.totalAvailableCents === balanceCents
        ? current : current
        ? {
            ...current,
            wallet: {
              ...current.wallet,
              balanceCents,
              totalAvailableCents: balanceCents,
            },
          }
        : current
    ));
  }, [balanceCents, dashboard?.wallet]);

  useEffect(() => {
    if (!isClerkLoaded || !isSignedIn) return undefined;

    flowActions.current.setTelemetryEnabled(true);
    flowActions.current.pollInputs({ force: true }).catch(() => {});

    return () => {
      flowActions.current.setTelemetryEnabled(false);
    };
  }, [isClerkLoaded, isSignedIn, userId]);

  useEffect(() => {
    const scheduleRefresh = () => {
      if (refreshTimeoutRef.current) {
        window.clearTimeout(refreshTimeoutRef.current);
      }
      refreshTimeoutRef.current = window.setTimeout(() => {
        fetchDashboard({ silent: true });
      }, 250);
    };

    const onVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      scheduleRefresh();
      if (isClerkLoaded && isSignedIn) {
        flowActions.current.pollInputs({ force: true }).catch(() => {});
      }
    };

    const onWalletUpdated = (event) => {
      if (event?.detail?.userId && event.detail.userId !== userId) return;
      const nextTotalCents = event?.detail?.balanceCents;
      const nextRealCents = event?.detail?.realBalanceCents;
      const nextBonusCents = event?.detail?.bonusBalanceCents;
      if (Number.isFinite(nextRealCents) && Number.isFinite(nextBonusCents)) recordCustomerWallet(userId, event.detail);

      if (
        Number.isFinite(nextTotalCents)
        || Number.isFinite(nextRealCents)
        || Number.isFinite(nextBonusCents)
      ) {
        setDashboard((current) => (
          current
            ? {
                ...current,
                wallet: {
                  ...current.wallet,
                  ...(Number.isFinite(nextTotalCents)
                    ? {
                        balanceCents: nextTotalCents,
                        totalAvailableCents: nextTotalCents,
                      }
                    : {}),
                  ...(Number.isFinite(nextRealCents) ? { realBalanceCents: nextRealCents } : {}),
                  ...(Number.isFinite(nextBonusCents) ? { bonusBalanceCents: nextBonusCents } : {}),
                },
              }
            : current
        ));
        if (Number.isFinite(nextRealCents) && Number.isFinite(nextBonusCents)) return;
      }

      scheduleRefresh();
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('wallet:updated', onWalletUpdated);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('wallet:updated', onWalletUpdated);
      if (refreshTimeoutRef.current) {
        window.clearTimeout(refreshTimeoutRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isClerkLoaded, isSignedIn, userId]);

  const dashboardSelection = dashboard?.selection || { requiredCount: 0, selectedPromotionKeys: [], complete: true };

  const handleRecharge = () => {
    navigate('/balance-recharge');
  };
  const handleDispense = () => {
    if (dispenseLoading) return;
    setDispenseLoading(true);
    navigate('/qr-scanner-landing', {
      state: {
        fromDashboard: true,
        action: 'dispense',
        redirectAfterScan: '/water/choose',
        prepareQrOnMount: true,
      },
    });
  };

  if (!isClerkLoaded || !isSignedIn || dashboardDataOwner.current !== userId || (dashboardLoading && !dashboard)) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
          <p className="text-text-secondary text-body-sm">Cargando dashboard...</p>
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-6">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Icon name="AlertTriangle" size={24} />
          </div>
          <h1 className="mt-4 text-2xl font-black text-slate-900">No pudimos abrir tu dashboard</h1>
          <p className="mt-2 text-sm text-slate-500">
            {dashboardError || 'Intenta de nuevo. Si estas en celular, esta pantalla ya no debe quedarse trabada cargando.'}
          </p>
          <button
            type="button"
            onClick={() => fetchDashboard()}
            className="mt-5 inline-flex items-center justify-center rounded-2xl bg-[#1E3F7A] px-5 py-3 text-sm font-semibold text-white transition-colors duration-200 hover:bg-[#17325f]"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const totalBalance = Number(dashboard.wallet?.totalAvailableCents || dashboard.wallet?.balanceCents || 0);
  const realBalance = Number(dashboard.wallet?.realBalanceCents || 0);
  const bonusBalance = Number(dashboard.wallet?.bonusBalanceCents || 0);
  const lifetimeBenefits = Number(dashboard.bonusSummary?.totalBonusEarnedCents || 0);
  const selection = dashboardSelection;
  const selectedCount = Number(selection.activePromotionKeys?.length
    ?? dashboard.promotions?.filter((promotion) => promotion.requiresMonthlySelection && promotion.isEnabledForUserThisMonth).length ?? 0);
  const availableBenefits = (dashboard.promotions || []).filter((promotion) => promotion.isActive && promotion.kind !== 'membership');

  return (
    <div className="home-dashboard bg-background">
      <SeasonalOverlay />
      <header className="shrink-0 bg-card border-b border-border sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex min-w-0 items-center gap-3">
              <Agua24Brand
                variant="mark"
                className="h-14 w-auto flex-shrink-0 object-contain"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text-primary">Hola, {displayName}</p>
                <p className="text-xs text-text-secondary">
                  {dashboardRefreshing ? 'Actualizando...' : 'Resumen de tu cuenta'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
            {accountAccess?.access && accountAccess.access.role !== 'CUSTOMER' && (
              <button
                onClick={() => navigate(accountHome(accountAccess.access))}
                className="h-10 px-3 bg-muted rounded-xl flex items-center gap-2 text-xs font-semibold text-text-primary hover:bg-muted/80 transition-colors duration-200"
              >
                <Icon name="LayoutDashboard" size={16} />
                Mi panel
              </button>
            )}
            <button
              onClick={() => navigate('/complaints')}
              className="h-10 px-3 bg-muted rounded-xl flex items-center gap-1.5 text-xs font-semibold text-text-primary hover:bg-muted/80 transition-colors duration-200"
              aria-label="Quejas"
            >
              <Icon name="MessageSquareWarning" size={16} />
              Quejas
            </button>
            <button
              onClick={() => navigate('/user-profile-settings')}
              className="w-10 h-10 bg-muted rounded-xl flex items-center justify-center hover:bg-muted/80 transition-colors duration-200"
              aria-label="Perfil de usuario"
            >
              <Icon name="User" size={20} className="text-text-primary" />
            </button>
            </div>
          </div>
        </div>
      </header>

      <main className="home-dashboard-main mx-auto w-full max-w-7xl px-3 py-3 sm:px-5">
        <SeasonalGreeting />
        <SanitizationTaskBanner />
        <div className="h-full min-h-0">
          <section className="relative h-full overflow-hidden rounded-3xl bg-sky-50/60 p-2">
            <div className="absolute -left-10 top-10 h-24 w-24 rounded-full bg-sky-200/40 blur-2xl" />
            <div className="absolute right-10 top-8 h-16 w-16 rounded-[38%] bg-amber-200/40 rotate-12 blur-xl" />
            <div className="absolute bottom-0 right-0 h-36 w-36 rounded-full bg-emerald-200/30 blur-3xl" />

            <div className="home-dashboard-grid relative grid h-full min-h-0 gap-3">
              <BalanceCard
                totalBalance={totalBalance / 100}
                realBalance={realBalance / 100}
                bonusBalance={bonusBalance / 100}
                lifetimeBenefits={lifetimeBenefits / 100}
                onRecharge={handleRecharge}
                onDispense={handleDispense}
                dispenseLoading={dispenseLoading}
              />

              <div className="home-promotions-card rounded-2xl border border-sky-100 bg-white p-3 shadow-sm">
                <button
                  type="button"
                  onClick={() => navigate('/promotions')}
                  className="flex h-full w-full items-center justify-between gap-2 rounded-xl px-1 py-2 text-left text-[#1E3F7A] transition-colors hover:bg-sky-50"
                >
                  <div>
                    <p className="text-sm font-bold">Promociones y membresías</p>
                    <p className="mt-1 text-xs text-slate-700">{dashboard.partial && dashboardRefreshing ? 'Actualizando tus promociones…' : `${availableBenefits.length} promociones disponibles · ${selection.hasMembership ? 'Cashback + EVA Coins incluidos' : `${selectedCount}/${selection.requiredCount || 0} elegidas`}`}</p>
                    <p className="home-promotion-preview mt-2 text-sm font-semibold text-sky-800">{availableBenefits.slice(0, 3).map((promotion) => ({ points: 'EVA Coins', cashback: 'Cashback', topup: 'Bono por recarga', welcome: 'Regalo de bienvenida' }[promotion.kind] || promotion.title)).filter(Boolean).join(' · ') || 'Consulta tus beneficios y paquetes de agua'}</p>
                  </div>
                  <Icon name="ArrowRight" size={18} className="shrink-0" />
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>

      <BottomTabNavigation />
      <NotificationToast />
    </div>
  );
};

export default HomeDashboard;
