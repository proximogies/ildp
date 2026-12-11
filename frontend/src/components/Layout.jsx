import { useEffect, useState, Suspense } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  LayoutDashboard, Building2, ClipboardList, FileText, ShieldCheck, SlidersHorizontal,
  BarChart3, CheckSquare, Bell, Users, LogOut, Sprout, History, Menu, X
} from 'lucide-react';
import { Loader } from './ui.jsx';
import clsx from 'clsx';

// Navigation follows the workflow: Setup → Rounds → LQoR → Review → Canvas/Action Plan → Reports
const STAFF = ['super_admin', 'program_manager'];
const REVIEW = ['super_admin', 'program_manager', 'reviewer'];
const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/associations', label: 'Associations', icon: Building2 },
  { to: '/assessment-rounds', label: 'Assessment Rounds', icon: ClipboardList },
  { to: '/assessments', label: 'LQoR Assessments', icon: FileText },
  { to: '/review', label: 'Review Queue', icon: ShieldCheck, roles: REVIEW },
  { to: '/action-plans', label: 'Action Plans', icon: CheckSquare },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings/rules', label: 'Diagnosis Rules', icon: SlidersHorizontal, roles: STAFF },
  { to: '/settings/audit', label: 'Audit Log', icon: History, roles: STAFF },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/users', label: 'Users', icon: Users, roles: ['super_admin'] },
];

export default function Layout() {
  const { user, logout, hasRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="flex h-screen bg-gradient-to-br from-earth-50 via-white to-growth-50/30 overflow-hidden print:block print:h-auto print:overflow-visible">
      {/* Mobile top bar */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-earth-100 flex items-center gap-3 px-4 print:hidden">
        <button onClick={() => setOpen(true)} className="p-2 -ml-2 rounded-lg hover:bg-earth-50" aria-label="Open menu"><Menu size={20} /></button>
        <Sprout className="text-growth-700" size={20} />
        <span className="font-display font-bold">ILMDP</span>
      </div>
      {open && <div className="lg:hidden fixed inset-0 bg-black/30 z-40" onClick={() => setOpen(false)} />}
      {/* Sidebar */}
      <aside className={clsx('w-72 bg-white lg:bg-white/80 backdrop-blur-xl border-r border-earth-100/50 flex flex-col shadow-soft print:hidden',
        'fixed inset-y-0 left-0 z-50 transition-transform lg:static lg:translate-x-0', open ? 'translate-x-0' : '-translate-x-full')}>
        <button onClick={() => setOpen(false)} className="lg:hidden absolute top-4 right-3 p-2 rounded-lg hover:bg-earth-50" aria-label="Close menu"><X size={18} /></button>
        {/* Logo */}
        <div className="p-6 border-b border-earth-100/50">
          <div className="flex items-center gap-3 group">
            <div className="w-11 h-11 bg-gradient-to-br from-growth-600 to-growth-700 rounded-2xl flex items-center justify-center shadow-medium group-hover:shadow-glow transition-all duration-300 group-hover:scale-105">
              <Sprout className="text-white" size={22} strokeWidth={2.5} />
            </div>
            <div>
              <p className="font-display font-bold text-gray-900 text-base leading-tight tracking-tight">ILMDP</p>
              <p className="text-xs text-earth-600 font-medium mt-0.5">Inclusive Leadership Model</p>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item, idx) => {
            if (item.roles && !item.roles.some(r => hasRole(r))) return null;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => clsx(
                  'flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200 group animate-slide-up',
                  isActive
                    ? 'bg-gradient-to-r from-growth-50 to-growth-100/50 text-growth-700 shadow-soft'
                    : 'text-gray-600 hover:bg-earth-50/50 hover:text-gray-900'
                )}
                style={{ animationDelay: `${idx * 50}ms` }}
              >
                <item.icon size={19} className="transition-transform duration-200 group-hover:scale-110" strokeWidth={2.2} />
                <span className="tracking-tight">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* User */}
        <div className="p-4 border-t border-earth-100/50 bg-gradient-to-br from-earth-50/30 to-transparent">
          <div className="flex items-center gap-3 mb-3 p-3 rounded-xl bg-white/60 backdrop-blur-sm border border-earth-100/50">
            <div className="w-10 h-10 bg-gradient-to-br from-growth-100 to-growth-200 rounded-xl flex items-center justify-center shadow-soft">
              <span className="text-growth-700 font-bold text-sm">
                {user?.firstName?.[0]}{user?.lastName?.[0]}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-900 truncate">{user?.firstName} {user?.lastName}</p>
              <p className="text-xs text-earth-600 truncate capitalize font-medium">{user?.roles?.map(r => r.replace(/_/g, ' ')).join(', ')}</p>
            </div>
          </div>
          <button 
            onClick={handleLogout} 
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-red-600 transition-all duration-200 w-full px-3 py-2 rounded-lg hover:bg-red-50 font-medium"
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto pt-14 lg:pt-0 print:pt-0 print:overflow-visible">
        <div className="min-h-full">
          <Suspense fallback={<Loader />}><Outlet /></Suspense>
        </div>
      </main>
    </div>
  );
}
