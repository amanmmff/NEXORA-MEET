import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Calendar,
  Clock,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from './BrandMark';

export function DashboardLayout({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { user, profile, isAdmin, resendVerification, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [verifSent, setVerifSent] = useState(false);

  const navItems = [
    { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/dashboard/new', label: 'New Meeting', icon: PlusCircle },
    { to: '/dashboard/join', label: 'Join Meeting', icon: LogIn },
    { to: '/dashboard/upcoming', label: 'Upcoming Meetings', icon: Calendar },
    { to: '/dashboard/history', label: 'Meeting History', icon: Clock },
    { to: '/dashboard/contacts', label: 'Contacts', icon: Users },
    { to: '/dashboard/settings', label: 'Settings', icon: Settings },
  ];

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  async function handleResend() {
    await resendVerification();
    setVerifSent(true);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-4 bg-[#0B1510] border-r border-white/10">
      <div className="space-y-6">
        <div className="px-2 pt-1 flex items-center justify-between">
          <Link to="/">
            <BrandMark />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[#A7B5AC] hover:text-[#F5FFF8]"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#00D084]/15 text-[#00D084] border border-[#00D084]/30'
                    : 'text-[#A7B5AC] hover:text-[#F5FFF8] hover:bg-white/[0.03]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {isAdmin && (
            <Link
              to="/admin"
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                location.pathname.startsWith('/admin')
                  ? 'bg-[#00D084]/15 text-[#00D084] border border-[#00D084]/30'
                  : 'text-[#A7B5AC] hover:text-[#F5FFF8] hover:bg-white/[0.03]'
              }`}
            >
              <Shield className="w-4 h-4 shrink-0" />
              <span>Admin Console</span>
            </Link>
          )}
        </nav>
      </div>

      <div className="space-y-3 border-t border-white/10 pt-4">
        <div className="px-2 space-y-0.5">
          <div className="text-sm font-medium text-[#F5FFF8] truncate">
            {profile?.displayName || user?.displayName || 'NEXORA Member'}
          </div>
          <div className="text-xs text-[#A7B5AC] truncate">{user?.email}</div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-[#A7B5AC] hover:text-red-300 hover:bg-red-500/10 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/70"
            onClick={() => setSidebarOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-white/10 bg-[#050807]/90 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-white/10 text-[#F5FFF8]"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-lg font-semibold truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/dashboard/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-xs sm:text-sm hover:bg-[#00A86B] transition-colors whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4" />
              New Meeting
            </Link>
          </div>
        </header>

        {user && !user.emailVerified && (
          <div className="bg-amber-500/10 border-b border-amber-500/25 px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
            <span>
              Your email address is not verified yet. Please check your inbox for a verification link.
            </span>
            <button
              type="button"
              onClick={handleResend}
              disabled={verifSent}
              className="px-3 py-1.5 rounded-md bg-amber-400/20 border border-amber-400/40 font-medium hover:bg-amber-400/30 disabled:opacity-60"
            >
              {verifSent ? 'Verification Email Sent' : 'Resend Verification Email'}
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
