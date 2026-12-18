import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Compass, ArrowLeft } from 'lucide-react';
import { useAuth } from './context/AuthContext.jsx';
import Layout, { BrandMark } from './components/Layout.jsx';
import { Button, Spinner } from './components/ui.jsx';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from './pages/AuthPages.jsx';
import DashboardPage from './pages/Dashboard.jsx';
import ProductsPage from './pages/Products.jsx';
import ProductDetailPage from './pages/ProductDetail.jsx';
import CategoriesPage from './pages/Categories.jsx';
import MovementsPage from './pages/Movements.jsx';
import SuppliersPage from './pages/Suppliers.jsx';
import SupplierDetailPage from './pages/SupplierDetail.jsx';
import HistoryPage from './pages/History.jsx';
import ReportsPage from './pages/Reports.jsx';
import SettingsPage from './pages/Settings.jsx';
import DownloadPage from './pages/Download.jsx';

function FullScreenLoader({ label = 'Chargement de StockPilot…' }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas">
      <div className="flex items-center gap-3">
        <BrandMark size={42} />
        <div className="leading-tight">
          <p className="text-lg font-bold tracking-tight text-ink">
            Stock<span className="text-electric-500">Pilot</span>
          </p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Gestion de stock</p>
        </div>
      </div>
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner size={18} /> {label}
      </div>
    </div>
  );
}

function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return <Layout />;
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (user) return <Navigate to="/" replace />;
  return children;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

function NotFoundPage() {
  return (
    <div className="page-enter flex min-h-[60vh] flex-col items-center justify-center text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-electric-50 text-electric-600">
        <Compass size={30} />
      </span>
      <p className="mt-5 text-[13px] font-bold uppercase tracking-widest text-electric-600">Erreur 404</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Cette page est introuvable</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500">
        La page que vous recherchez n&apos;existe pas ou a été déplacée. Revenez au tableau de bord pour retrouver votre stock.
      </p>
      <Link to="/" className="mt-6">
        <Button icon={ArrowLeft}>Retour au tableau de bord</Button>
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/telecharger" element={<DownloadPage />} />
        <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
        <Route path="/inscription" element={<PublicOnlyRoute><RegisterPage /></PublicOnlyRoute>} />
        <Route path="/mot-de-passe-oublie" element={<PublicOnlyRoute><ForgotPasswordPage /></PublicOnlyRoute>} />
        <Route path="/reinitialiser-mot-de-passe" element={<PublicOnlyRoute><ResetPasswordPage /></PublicOnlyRoute>} />

        <Route element={<ProtectedRoute />}>
          <Route index element={<DashboardPage />} />
          <Route path="/produits" element={<ProductsPage />} />
          <Route path="/produits/:id" element={<ProductDetailPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/mouvements" element={<MovementsPage />} />
          <Route path="/fournisseurs" element={<SuppliersPage />} />
          <Route path="/fournisseurs/:id" element={<SupplierDetailPage />} />
          <Route path="/historique" element={<HistoryPage />} />
          <Route path="/rapports" element={<ReportsPage />} />
          <Route path="/parametres" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
