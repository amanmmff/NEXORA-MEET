import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { getServerConfig } from './config.ts';
import { verifyFirebaseIdToken } from './firebaseAuth.ts';
import { getState, saveState } from './stateStore.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  isAdmin: boolean;
  idToken: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

async function resolveUserFromToken(token: string): Promise<AuthenticatedUser> {
  const decoded = await verifyFirebaseIdToken(token);
  const cfg = getServerConfig();
  const email = (decoded.email || '').toLowerCase();
  const emailVerified = Boolean(decoded.email_verified);
  const isAdmin =
    Boolean(decoded.admin === true) ||
    (emailVerified && cfg.adminEmails.includes(email));

  const displayName =
    (typeof decoded.name === 'string' && decoded.name.trim()) ||
    (email ? email.split('@')[0] : 'NEXORA Member');

  const state = getState();
  state.knownUsers[decoded.uid] = {
    uid: decoded.uid,
    email: decoded.email || '',
    displayName,
    lastSeenAt: new Date().toISOString(),
  };
  saveState();

  return {
    uid: decoded.uid,
    email: decoded.email || '',
    emailVerified,
    displayName,
    isAdmin,
    idToken: token,
  };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  try {
    req.user = await resolveUserFromToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (token) {
    try {
      req.user = await resolveUserFromToken(token);
    } catch {
      // Proceed unauthenticated for guest routes
    }
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user || !req.user.isAdmin) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self)');
  next();
}

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});

export const joinRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many meeting join attempts. Please wait a minute.' },
});
