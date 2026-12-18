import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  BarChart3,
  Bell,
  BellOff,
  Boxes,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PackageX,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Tags,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { get, post } from '../lib/api.js';
import { relativeTime } from '../lib/format.js';
import { Avatar, Badge, cx, Spinner } from './ui.jsx';

export const NAV_ITEMS = [
  { to: '/', label: 'Tableau de bord', icon: LayoutDashboard, end: true },
  { to: '/produits', label: 'Produits', icon: Package },
  { to: '/categories', label: 'Catégories', icon: Tags },
  { to: '/mouvements', label: 'Mouvements de stock', icon: ArrowLeftRight },
  { to: '/fournisseurs', label: 'Fournisseurs', icon: Truck },
  { to: '/historique', label: 'Historique', icon: History },
  { to: '/rapports', label: 'Rapports', icon: BarChart3 },
  { to: '/parametres', label: 'Paramètres', icon: Settings },
];

const PAGE_TITLES = [
  { test: (p) => p === '/', title: 'Tableau de bord' },
  { test: (p) => p.startsWith('/produits'), title: 'Produits' },
  { test: (p) => p.startsWith('/categories'), title: 'Catégories' },
  { test: (p) => p.startsWith('/mouvements'), title: 'Mouvements de stock' },
  { test: (p) => p.startsWith('/fournisseurs'), title: 'Fournisseurs' },
  { test: (p) => p.startsWith('/historique'), title: 'Historique' },
  { test: (p) => p.startsWith('/rapports'), title: 'Rapports' },
  { test: (p) => p.startsWith('/parametres'), title: 'Paramètres' },
];

const NOTIF_STYLES = {
  low_stock: { icon: AlertTriangle, wrap: 'bg-amber-50 text-amber-600' },
  out_of_stock: { icon: PackageX, wrap: 'bg-red-50 text-red-600' },
  entry: { icon: ArrowDownToLine, wrap: 'bg-emerald-50 text-emerald-600' },
  exit: { icon: ArrowUpFromLine, wrap: 'bg-blue-50 text-blue-600' },
};

export function BrandMark({ size = 36 }) {
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-electric-500 to-navy-950 shadow-lg shadow-electric-900/30" style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} fill="none" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z" />
        <path d="M4 8.5 12 13l8-4.5M12 13v7" stroke="#9DB8FF" />
      </svg>
    </span>
  );
}

function SidebarContent({ collapsed, isAdmin, company, onNavigate }) {
  return (
    <>
      <div className={cx('flex h-16 items-center gap-3 px-4', collapsed && 'lg:justify-center lg:px-2')}>
        <BrandMark size={36} />
        <div className={cx('min-w-0 leading-tight', collapsed && 'lg:hidden')}>
          <p className="truncate text-[15px] font-bold tracking-tight text-white">
            Stock<span className="text-electric-300">Pilot</span>
          </p>
          <p className="truncate text-[10.5px] font-medium uppercase tracking-[0.14em] text-slate-400">Gestion de stock</p>
        </div>
      </div>

      <div className="mx-4 mt-3 rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 py-2.5 lg:mx-3">
        <div className={cx('flex items-center gap-2.5', collapsed && 'lg:justify-center')}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/10">
            {company?.logo ? <img src={company.logo} alt="" className="h-full w-full object-cover" /> : <Boxes size={16} className="text-electric-300" />}
          </span>
          <div className={cx('min-w-0', collapsed && 'lg:hidden')}>
            <p className="truncate text-xs font-semibold text-white">{company?.name || 'Mon entreprise'}</p>
            <p className="truncate text-[10.5px] text-slate-400">{company?.currency || 'FCFA'} · Espace {isAdmin ? 'admin' : 'gestion'}</p>
          </div>
        </div>
      </div>

      <nav className="mt-5 flex-1 space-y-1 overflow-y-auto px-3 pb-4" aria-label="Navigation principale">
        <p className={cx('mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500', collapsed && 'lg:hidden')}>Navigation</p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) => cx('nav-item', isActive && 'nav-item-active', collapsed && 'lg:justify-center lg:px-0')}
            >
              <Icon size={19} strokeWidth={2} className="shrink-0" />
              <span className={cx('truncate', collapsed && 'lg:hidden')}>{item.label}</span>
              {item.to === '/parametres' && !isAdmin ? <span className={cx('ml-auto text-[10px] text-slate-500', collapsed && 'lg:hidden')}>limité</span> : null}
            </NavLink>
          );
        })}
      </nav>

      <div className={cx('mx-3 mb-3 rounded-xl bg-gradient-to-br from-electric-600/25 to-electric-500/5 p-3.5 ring-1 ring-inset ring-electric-400/20', collapsed && 'lg:hidden')}>
        <div className="flex items-center gap-2 text-white">
          <CircleHelp size={16} className="text-electric-300" />
          <p className="text-xs font-semibold">Astuce du jour</p>
        </div>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-300">
          Enregistrez chaque entrée et sortie dans <span className="font-semibold text-white">Mouvements</span> pour garder un stock toujours juste.
        </p>
      </div>
    </>
  );
}

export default function Layout() {
  const { user, company, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sp_sidebar_collapsed') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef(null);
  const searchInputRef = useRef(null);

  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);

  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  const pageTitle = useMemo(() => PAGE_TITLES.find((t) => t.test(location.pathname))?.title || 'StockPilot', [location.pathname]);

  useEffect(() => {
    localStorage.setItem('sp_sidebar_collapsed', collapsed ? '1' : '0');
  }, [collapsed]);

  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  }, [location.pathname, location.search]);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await get('/notifications?limit=30');
      setNotifications(data.items);
      setUnread(data.unread);
    } catch {
      /* silent polling failure */
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000);
    const onDataChanged = () => loadNotifications();
    window.addEventListener('sp:data-changed', onDataChanged);
    return () => {
      clearInterval(interval);
      window.removeEventListener('sp:data-changed', onDataChanged);
    };
  }, [loadNotifications]);

  // Global search with debounce
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      setSearching(false);
      return undefined;
    }
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const data = await get(`/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        setResults(data);
      } catch (error) {
        if (error?.name !== 'AbortError') setResults(null);
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    const onDown = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const submitSearch = (e) => {
    e?.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearchOpen(false);
    navigate(`/produits?search=${encodeURIComponent(q)}`);
  };

  const openNotification = async (n) => {
    if (!n.is_read) {
      setNotifications((list) => list.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      try {
        await post(`/notifications/${n.id}/read`);
      } catch {
        /* ignore */
      }
    }
    setNotifOpen(false);
    if (n.product_id) navigate(`/produits/${n.product_id}`);
  };

  const markAllRead = async () => {
    try {
      await post('/notifications/read-all');
      setNotifications((list) => list.map((x) => ({ ...x, is_read: true })));
      setUnread(0);
    } catch {
      /* ignore */
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const hasResults = results && (results.products.length || results.suppliers.length || results.categories.length);

  return (
    <div className="min-h-screen bg-canvas">
      {/* Mobile backdrop */}
      {mobileOpen ? <div className="fixed inset-0 z-40 bg-navy-950/55 backdrop-blur-sm lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden="true" /> : null}

      {/* Sidebar */}
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-50 flex w-[266px] flex-col bg-gradient-to-b from-navy-950 via-navy-900 to-[#0A1838] transition-all duration-300 ease-out lg:translate-x-0',
          collapsed ? 'lg:w-[78px]' : 'lg:w-[256px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Barre latérale"
      >
        <button type="button" onClick={() => setMobileOpen(false)} className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden" aria-label="Fermer le menu">
          <X size={19} />
        </button>
        <SidebarContent collapsed={collapsed} isAdmin={isAdmin} company={company} onNavigate={() => setMobileOpen(false)} />
        <div className="border-t border-white/[0.07] p-3">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className={cx('hidden w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[12.5px] font-medium text-slate-400 transition hover:bg-white/[0.06] hover:text-white lg:flex', collapsed && 'justify-center px-0')}
            title={collapsed ? 'Agrandir la barre latérale' : 'Réduire la barre latérale'}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            <span className={cx(collapsed && 'hidden')}>Réduire le menu</span>
          </button>
          <p className={cx('mt-1 px-3 text-[10px] text-slate-600', collapsed && 'lg:hidden')}>StockPilot v1.0 · Démo</p>
        </div>
      </aside>

      {/* Main column */}
      <div className={cx('flex min-h-screen flex-col transition-all duration-300 ease-out', collapsed ? 'lg:pl-[78px]' : 'lg:pl-[256px]')}>
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/85 px-4 backdrop-blur-xl sm:gap-4 sm:px-6 lg:px-8">
          <button type="button" onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 lg:hidden" aria-label="Ouvrir le menu">
            <Menu size={21} />
          </button>

          <div className="hidden min-w-0 md:block">
            <p className="truncate text-[15px] font-bold tracking-tight text-ink">{pageTitle}</p>
            <p className="hidden truncate text-[11px] text-slate-400 xl:block">Espace de travail · {company?.name}</p>
          </div>

          <div ref={searchRef} className="relative ml-auto w-full max-w-[420px] md:ml-4 lg:ml-8">
            <form onSubmit={submitSearch}>
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                {searching ? (
                  <Spinner size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2" />
                ) : (
                  <span className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:inline">Ctrl K</span>
                )}
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  onFocus={() => setSearchOpen(true)}
                  placeholder="Rechercher un produit, un fournisseur…"
                  aria-label="Recherche globale"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/80 pl-10 pr-16 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-electric-400 focus:bg-white focus:ring-4 focus:ring-electric-500/10"
                />
              </div>
            </form>
            {searchOpen && query.trim().length >= 2 ? (
              <div className="absolute left-0 right-0 top-12 z-50 max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-2 shadow-pop animate-scale-in">
                {!hasResults && !searching ? (
                  <div className="px-3 py-6 text-center">
                    <p className="text-sm font-semibold text-slate-700">Aucun résultat</p>
                    <p className="mt-1 text-xs text-slate-500">Essayez un autre nom, un SKU ou un fournisseur.</p>
                  </div>
                ) : null}
                {results?.products?.length ? (
                  <div>
                    <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Produits</p>
                    {results.products.map((p) => (
                      <button key={p.id} type="button" onClick={() => { setSearchOpen(false); navigate(`/produits/${p.id}`); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                          {p.image ? <img src={p.image} alt="" className="h-full w-full object-cover" /> : <Package size={16} className="text-slate-400" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold text-ink">{p.name}</span>
                          <span className="block truncate text-[11px] text-slate-500">{p.sku} · {p.category_name || 'Sans catégorie'}</span>
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-slate-500">{p.quantity} en stock</span>
                      </button>
                    ))}
                  </div>
                ) : null}
                {results?.suppliers?.length ? (
                  <div>
                    <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Fournisseurs</p>
                    {results.suppliers.map((s) => (
                      <button key={s.id} type="button" onClick={() => { setSearchOpen(false); navigate(`/fournisseurs/${s.id}`); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600"><Truck size={16} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold text-ink">{s.company_name || s.name}</span>
                          <span className="block truncate text-[11px] text-slate-500">{s.name} · {s.phone || 'Téléphone non renseigné'}</span>
                        </span>
                        <ChevronRight size={15} className="text-slate-300" />
                      </button>
                    ))}
                  </div>
                ) : null}
                {results?.categories?.length ? (
                  <div>
                    <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Catégories</p>
                    {results.categories.map((c) => (
                      <button key={c.id} type="button" onClick={() => { setSearchOpen(false); navigate(`/produits?category=${c.id}`); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: c.color }} />
                        <span className="flex-1 truncate text-[13px] font-semibold text-ink">{c.name}</span>
                        <ChevronRight size={15} className="text-slate-300" />
                      </button>
                    ))}
                  </div>
                ) : null}
                {hasResults ? (
                  <button type="button" onClick={submitSearch} className="mt-1 flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-electric-600 transition hover:bg-electric-50">
                    Voir tous les résultats pour « {query.trim()} »
                    <ChevronRight size={14} />
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Notifications */}
          <div ref={notifRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => { setNotifOpen((o) => !o); setProfileOpen(false); if (!notifOpen) loadNotifications(); }}
              className={cx('relative flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-ink', notifOpen && 'bg-slate-100 text-ink')}
              aria-label={`Notifications${unread ? ` (${unread} non lues)` : ''}`}
              aria-expanded={notifOpen}
            >
              <Bell size={19} />
              {unread > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                  {unread > 99 ? '99+' : unread}
                </span>
              ) : null}
            </button>
            {notifOpen ? (
              <div className="fixed inset-x-3 top-[68px] z-50 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-pop animate-scale-in sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[380px]">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-ink">Notifications</h3>
                    {unread > 0 ? <Badge tone="red">{unread} non lue{unread > 1 ? 's' : ''}</Badge> : null}
                  </div>
                  <button type="button" onClick={markAllRead} disabled={unread === 0} className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-electric-600 transition hover:text-electric-700 disabled:cursor-default disabled:text-slate-300">
                    <Check size={13} /> Tout marquer comme lu
                  </button>
                </div>
                <div className="max-h-[440px] overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="flex flex-col items-center px-6 py-10 text-center">
                      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400"><BellOff size={20} /></span>
                      <p className="text-sm font-semibold text-slate-700">Aucune notification</p>
                      <p className="mt-1 text-xs text-slate-500">Les alertes de stock et les opérations apparaîtront ici.</p>
                    </div>
                  ) : (
                    notifications.map((n) => {
                      const cfg = NOTIF_STYLES[n.type] || NOTIF_STYLES.entry;
                      const Icon = cfg.icon;
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => openNotification(n)}
                          className={cx('flex w-full items-start gap-3 border-b border-slate-50 px-4 py-3 text-left transition last:border-0 hover:bg-slate-50', !n.is_read && 'bg-electric-50/40')}
                        >
                          <span className={cx('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', cfg.wrap)}>
                            <Icon size={15} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-start justify-between gap-2">
                              <span className={cx('text-[13px] leading-snug text-ink', !n.is_read ? 'font-bold' : 'font-semibold')}>{n.title}</span>
                              {!n.is_read ? <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-electric-500" /> : null}
                            </span>
                            <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{n.message}</span>
                            <span className="mt-1 block text-[10.5px] font-medium text-slate-400">{relativeTime(n.created_at)}</span>
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
                <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-center text-[11px] text-slate-400">Mise à jour automatique des alertes de stock</div>
              </div>
            ) : null}
          </div>

          {/* Profile */}
          <div ref={profileRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => { setProfileOpen((o) => !o); setNotifOpen(false); }}
              className={cx('flex items-center gap-2.5 rounded-xl p-1 pr-1 transition hover:bg-slate-100 sm:pr-2', profileOpen && 'bg-slate-100')}
              aria-label="Menu du profil"
              aria-expanded={profileOpen}
            >
              <Avatar name={user?.name} size="sm" />
              <span className="hidden text-left leading-tight xl:block">
                <span className="block max-w-[130px] truncate text-[12.5px] font-semibold text-ink">{user?.name}</span>
                <span className="block text-[10.5px] text-slate-500">{isAdmin ? 'Administrateur' : 'Gestionnaire de stock'}</span>
              </span>
              <ChevronDown size={14} className="hidden text-slate-400 xl:block" />
            </button>
            {profileOpen ? (
              <div className="absolute right-0 top-12 z-50 w-64 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-pop animate-scale-in">
                <div className="flex items-center gap-3 px-2.5 py-2.5">
                  <Avatar name={user?.name} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{user?.name}</p>
                    <p className="truncate text-xs text-slate-500">{user?.email}</p>
                    <span className="mt-1 inline-block rounded-md bg-electric-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-electric-700">{isAdmin ? 'Administrateur' : 'Gestionnaire'}</span>
                  </div>
                </div>
                <div className="my-1 h-px bg-slate-100" />
                <button type="button" onClick={() => navigate('/parametres?tab=profil')} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-slate-700 transition hover:bg-slate-50">
                  <UserRound size={16} className="text-slate-400" /> Mon profil
                </button>
                {isAdmin ? (
                  <button type="button" onClick={() => navigate('/parametres?tab=entreprise')} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-slate-700 transition hover:bg-slate-50">
                    <Settings size={16} className="text-slate-400" /> Paramètres de l&apos;entreprise
                  </button>
                ) : (
                  <button type="button" onClick={() => navigate('/parametres?tab=notifications')} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-slate-700 transition hover:bg-slate-50">
                    <Settings size={16} className="text-slate-400" /> Préférences de notification
                  </button>
                )}
                <div className="my-1 h-px bg-slate-100" />
                <button type="button" onClick={handleLogout} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-red-600 transition hover:bg-red-50">
                  <LogOut size={16} /> Se déconnecter
                </button>
              </div>
            ) : null}
          </div>
        </header>

        <main className="flex-1 px-4 pb-10 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pt-7">
          <Outlet />
        </main>
        <footer className="border-t border-slate-200/60 px-6 py-4 text-center text-[11px] text-slate-400 lg:px-8">
          StockPilot — Gardez le contrôle sur votre stock. Les données de démonstration sont fictives.
          <span className="mx-1.5 text-slate-300">·</span>
          <Link
            to="/telecharger"
            className="font-semibold text-slate-500 underline-offset-2 transition hover:text-electric-600 hover:underline"
          >
            Télécharger l&apos;application
          </Link>
          <span className="mx-1.5 text-slate-300">·</span>
          <a
            href="https://dameo.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-slate-500 underline-offset-2 transition hover:text-electric-600 hover:underline"
          >
            Réalisé par DAMEO
          </a>
        </footer>
      </div>
    </div>
  );
}
