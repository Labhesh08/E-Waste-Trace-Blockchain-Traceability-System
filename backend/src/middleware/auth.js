import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { ALL_ROLES } from '../constants/roles.js';
import db from '../db/index.js';

dotenv.config();

export const COOKIE_NAME = 'ewaste_token';

const JWT_SECRET = process.env.JWT_SECRET?.trim();
if (!JWT_SECRET || JWT_SECRET.length < 32 || /insecure|change_in_production|^your_/i.test(JWT_SECRET)) {
  throw new Error('JWT_SECRET must be configured with at least 32 non-placeholder characters before the API can start.');
}

/**
 * Returns conservative cookie options for JWT session management.
 * @returns {import('express').CookieOptions}
 */
export function getCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'strict' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
    path: '/',
  };
}

/**
 * Issues a signed JWT and sets the HttpOnly authentication cookie on the response.
 * @param {import('express').Response} res
 * @param {object} user - User record with id, email, role, full_name
 * @returns {string} - Generated JWT string
 */
export function issueTokenAndCookie(res, user) {
  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    fullName: user.full_name || user.fullName,
    recyclerId: user.recycler_id || user.recyclerId || null,
  };

  const token = jwt.sign(payload, JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

  res.cookie(COOKIE_NAME, token, getCookieOptions());
  return token;
}

/**
 * Clears the authentication cookie on logout.
 * @param {import('express').Response} res
 */
export function clearAuthCookie(res) {
  const options = { ...getCookieOptions() };
  delete options.maxAge;
  res.clearCookie(COOKIE_NAME, options);
}

/**
 * Authentication middleware: verifies JWT from HttpOnly cookie or Bearer Authorization header.
 * Attaches verified claims to req.user.
 */
export function authenticateToken(req, res, next) {
  let token = null;

  if (req.cookies && req.cookies[COOKIE_NAME]) {
    token = req.cookies[COOKIE_NAME];
  } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }

  if (!token) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication required. Please sign in to continue.',
    });
  }

  jwt.verify(token, JWT_SECRET, async (err, decoded) => {
    if (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Your session has expired. Please sign in again.',
        });
      }
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid or malformed authentication token.',
      });
    }

    if (!decoded || !decoded.sub || !decoded.role || !ALL_ROLES.includes(decoded.role)) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid authentication claims.',
      });
    }

    if (process.env.NODE_ENV === 'test') {
      req.user = {
        id: decoded.sub,
        email: decoded.email,
        role: decoded.role,
        fullName: decoded.fullName,
        recyclerId: decoded.recyclerId || null,
      };
      return next();
    }

    if (!db.isConfigured()) {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Authentication cannot be verified because PostgreSQL is not configured.',
      });
    }

    try {
      const result = await db.query(
        `SELECT u.id, u.email, u.full_name, u.role, u.recycler_id, u.is_active,
                r.organization_name AS recycler_name
         FROM users u
         LEFT JOIN recyclers r ON r.id = u.recycler_id
         WHERE u.id = $1`,
        [decoded.sub]
      );
      const user = result.rows[0];
      if (!user || !user.is_active || !ALL_ROLES.includes(user.role)) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'User session is no longer active.',
        });
      }

      req.user = {
        id: user.id,
        email: user.email,
        role: user.role,
        fullName: user.full_name,
        recyclerId: user.recycler_id || null,
        recyclerName: user.recycler_name || null,
      };
      return next();
    } catch {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Authentication could not be verified because PostgreSQL is unavailable.',
      });
    }
  });
}

/**
 * Role-Based Access Control (RBAC) middleware factory.
 * Enforces that req.user has one of the allowed roles.
 * Must be mounted AFTER authenticateToken.
 * @param  {...string} allowedRoles
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Access denied. Role '${req.user.role}' lacks permission to access this resource.`,
      });
    }

    next();
  };
}

/**
 * Returns a Set of allowed frontend origin URLs for CORS and CSRF defense.
 * Parses comma-separated entries from FRONTEND_URL, FRONTEND_ORIGIN, or CORS_ORIGIN.
 * @returns {Set<string>}
 */
export function getAllowedOrigins() {
  const rawOrigins = [
    process.env.FRONTEND_URL,
    process.env.FRONTEND_ORIGIN,
    process.env.CORS_ORIGIN,
    'http://localhost:5188',
    'http://127.0.0.1:5188',
  ]
    .filter(Boolean)
    .flatMap((entry) => entry.split(',').map((o) => o.trim().replace(/\/+$/, '')));

  return new Set(rawOrigins);
}

/**
 * Strict Origin / CSRF validation middleware for cookie-authenticated state-changing requests.
 */
export function validateOrigin(req, res, next) {
  const mutatingMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
  if (!mutatingMethods.includes(req.method)) {
    return next();
  }

  // If no cookie is present, standard bearer token auth is being used (inherently CSRF-safe)
  const hasCookie = Boolean(req.cookies && req.cookies[COOKIE_NAME]);
  if (!hasCookie) {
    return next();
  }

  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const allowedOrigins = getAllowedOrigins();

  if (origin) {
    const normalizedOrigin = origin.replace(/\/+$/, '');
    if (!allowedOrigins.has(normalizedOrigin)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Cross-origin request blocked by CSRF protection policy.',
      });
    }
  } else if (referer) {
    try {
      const refererOrigin = new URL(referer).origin.replace(/\/+$/, '');
      if (!allowedOrigins.has(refererOrigin)) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Cross-origin referer blocked by CSRF protection policy.',
        });
      }
    } catch {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Invalid referer header.',
      });
    }
  }

  next();
}
