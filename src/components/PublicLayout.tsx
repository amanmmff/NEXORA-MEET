import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from './BrandMark';

const NAV_LINKS = [
  { to: '/features', label: 'Features' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/about', label: 'About' },
  { to: '/faq', label: 'FAQ' },
  { to: '/contact', label: 'Contact' },
];

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050807]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D084] rounded-md">
            <BrandMark />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A7B5AC]">
            {NAV_LINKS.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#F5FFF8] ${
                    active ? 'text-[#00D084]' : ''
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={user ? '/dashboard' : '/auth'}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm hover:bg-[#00A86B] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {user ? 'Open Dashboard' : 'Sign In'}
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/10 text-[#F5FFF8] hover:bg-[#101B15]"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#0B1510] px-4 py-4 space-y-2">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="block py-2.5 px-3 rounded-lg text-sm font-medium text-[#F5FFF8] hover:bg-[#101B15]"
              >
                {item.label}
              </Link>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-white/10 bg-[#050807]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="space-y-3 md:col-span-1">
            <BrandMark />
            <p className="text-sm text-[#A7B5AC] leading-relaxed">
              Connect. Meet. Collaborate. Real-time video conferencing with strict zero-recording privacy.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#F5FFF8]">Platform</h3>
            <ul className="space-y-2 text-sm text-[#A7B5AC]">
              <li><Link to="/features" className="hover:text-[#F5FFF8] transition-colors">Features</Link></li>
              <li><Link to="/pricing" className="hover:text-[#F5FFF8] transition-colors">Pricing</Link></li>
              <li><Link to="/about" className="hover:text-[#F5FFF8] transition-colors">About</Link></li>
              <li><Link to="/faq" className="hover:text-[#F5FFF8] transition-colors">FAQ</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#F5FFF8]">Workspace</h3>
            <ul className="space-y-2 text-sm text-[#A7B5AC]">
              <li><Link to="/dashboard" className="hover:text-[#F5FFF8] transition-colors">User Dashboard</Link></li>
              <li><Link to="/dashboard/new" className="hover:text-[#F5FFF8] transition-colors">Start a Meeting</Link></li>
              <li><Link to="/dashboard/join" className="hover:text-[#F5FFF8] transition-colors">Join with Meeting ID</Link></li>
              <li><Link to="/contact" className="hover:text-[#F5FFF8] transition-colors">Contact Support</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#F5FFF8]">Legal & Privacy</h3>
            <ul className="space-y-2 text-sm text-[#A7B5AC]">
              <li><Link to="/privacy" className="hover:text-[#F5FFF8] transition-colors">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-[#F5FFF8] transition-colors">Terms of Service</Link></li>
            </ul>
            <p className="text-xs text-[#A7B5AC]/80 pt-2">
              No meeting recording or audio/video archiving.
            </p>
          </div>
        </div>
        <div className="border-t border-white/10 py-5 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#A7B5AC]">
          <span>© {new Date().getFullYear()} NEXORA MEET. Built for United States teams and professionals.</span>
          <span>LiveKit SFU · Firebase Security · Zero Recording</span>
        </div>
      </footer>
    </div>
  );
}
