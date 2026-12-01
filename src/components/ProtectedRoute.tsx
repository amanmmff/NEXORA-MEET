import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: React.ReactNode;
  requireAdmin?: boolean;
}) {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050807] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-[#A7B5AC] text-sm">
          <div className="w-8 h-8 rounded-full border-2 border-[#00D084]/30 border-t-[#00D084] animate-spin" />
          <span>Verifying session...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={`/auth?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }

  if (requireAdmin && !isAdmin) {
    return (
      <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#101B15] border border-white/10 rounded-2xl p-8 space-y-4">
          <h1 className="font-display text-xl font-semibold">Administrator Access Required</h1>
          <p className="text-sm text-[#A7B5AC]">
            This console is restricted to authorized NEXORA MEET platform administrators.
          </p>
          <a
            href="/dashboard"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#00D084] text-[#050807] text-sm font-medium hover:bg-[#00A86B] transition-colors"
          >
            Return to Dashboard
          </a>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
