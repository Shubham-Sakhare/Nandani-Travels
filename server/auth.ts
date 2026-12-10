import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

const SCRYPT_KEYLEN = 64;
const SESSION_TTL_HOURS = 72;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createSession(userId: number, role: 'customer' | 'admin'): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000).toISOString();

  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, role, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, userId, role, expiresAt);

  // Clean up expired sessions periodically
  db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).run(new Date().toISOString());

  return rawToken;
}

export function revokeSession(rawToken: string): void {
  const tokenHash = hashToken(rawToken);
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export interface AuthenticatedUser {
  id: number;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  authProvider: 'local' | 'google';
  isActive: boolean;
  createdAt: string;
  address?: string;
  city?: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
  authToken?: string;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function resolveSessionUser(rawToken: string): AuthenticatedUser | null {
  const tokenHash = hashToken(rawToken);
  const row = db.prepare(`
    SELECT
      u.id, u.full_name, u.username, u.email, u.phone, u.role, u.auth_provider,
      u.is_active, u.created_at,
      cp.address, cp.city,
      s.expires_at
    FROM sessions s
    INNER JOIN users u ON u.id = s.user_id
    LEFT JOIN customer_profiles cp ON cp.user_id = u.id
    WHERE s.token_hash = ? AND s.role = u.role
  `).get(tokenHash) as Record<string, any> | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  if (!row.is_active) return null;

  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    email: row.email,
    phone: row.phone,
    role: row.role,
    authProvider: row.auth_provider,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    address: row.address || '',
    city: row.city || '',
  };
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (token) {
    const user = resolveSessionUser(token);
    if (user) {
      req.user = user;
      req.authToken = token;
    }
  }
  next();
}

export function requireCustomerAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const user = resolveSessionUser(token);
  if (!user) {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
  if (user.role !== 'customer') {
    return res.status(403).json({ error: 'Customer account access required.' });
  }
  req.user = user;
  req.authToken = token;
  next();
}

export function requireAdminAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Admin authentication required.' });
  }
  const user = resolveSessionUser(token);
  if (!user || user.role !== 'admin') {
    return res.status(403).json({ error: 'Authorized administrator privileges required.' });
  }
  req.user = user;
  req.authToken = token;
  next();
}

export function hasEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length >= 6);
}

export function hasClaimedAdmin(): boolean {
  const row = db.prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'admin'`).get() as { count: number };
  return row.count > 0;
}

export function verifyEnvAdminCredentials(identifier: string, password: string): AuthenticatedUser | null {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (!envPass) return null;
  const envEmail = (process.env.ADMIN_EMAIL || 'admin@nandinitravel.com').trim().toLowerCase();
  const envUsername = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();

  const normalizedId = identifier.trim().toLowerCase();
  if (normalizedId !== envEmail && normalizedId !== envUsername) return null;

  const inputBuf = Buffer.from(password);
  const expectedBuf = Buffer.from(envPass);
  if (inputBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(inputBuf, expectedBuf)) {
    return null;
  }

  // Ensure matching admin user record exists for session foreign key
  let existing = db.prepare(`SELECT * FROM users WHERE role = 'admin' AND (LOWER(email) = ? OR LOWER(username) = ?)`).get(
    envEmail,
    envUsername
  ) as Record<string, any> | undefined;

  if (!existing) {
    const info = db.prepare(`
      INSERT INTO users (full_name, username, email, phone, password_hash, role, auth_provider, is_active)
      VALUES (?, ?, ?, ?, ?, 'admin', 'local', 1)
    `).run('Nandini Travel Admin', envUsername, envEmail, '', hashPassword(envPass));
    existing = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid) as Record<string, any>;
  }

  return {
    id: existing.id,
    fullName: existing.full_name,
    username: existing.username,
    email: existing.email,
    phone: existing.phone,
    role: 'admin',
    authProvider: 'local',
    isActive: true,
    createdAt: existing.created_at,
  };
}
