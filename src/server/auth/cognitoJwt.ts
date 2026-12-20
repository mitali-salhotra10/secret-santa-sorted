import { createPublicKey, verify, type webcrypto } from 'node:crypto';
import type { CognitoAuthConfig } from '../config.ts';
import { AppError } from '../errors.ts';

export type AppRole = 'organizer' | 'participant' | 'admin';

export interface JsonWebKeyLike {
  kty: string;
  kid?: string;
  use?: string;
  alg?: string;
  n?: string;
  e?: string;
  [key: string]: unknown;
}

export interface JwksDocument {
  keys: JsonWebKeyLike[];
}

export interface VerifiedJwtIdentity {
  sub: string;
  issuer: string;
  audience: string;
  tokenUse: 'id' | 'access';
  email?: string;
  username?: string;
  groups: string[];
  roles: AppRole[];
  exp: number;
  claims: Record<string, unknown>;
}

export interface CognitoJwtVerifier {
  verifyToken(rawToken: string): Promise<VerifiedJwtIdentity>;
  clearCache(): void;
}

export interface CreateCognitoJwtVerifierOptions {
  issuer: string;
  audience: string;
  jwksUri: string;
  allowedTokenUses?: Array<'id' | 'access'>;
  clockToleranceSec?: number;
  jwksCacheTtlMs?: number;
  jwksRefreshCooldownMs?: number;
  fetchFn?: (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
  nowFn?: () => number;
}

interface JwtHeader {
  alg?: unknown;
  kid?: unknown;
  typ?: unknown;
}

function decodeBase64UrlJson<T>(segment: string, label: string): T {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new AppError(401, 'INVALID_TOKEN', `Malformed JWT ${label} encoding.`);
  }
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Not a JSON object');
    }
    return parsed as T;
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', `Malformed JWT ${label}.`);
  }
}

export function isJwtLike(token: string | undefined): boolean {
  if (!token) return false;
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  return parts.length === 3 && parts.every(part => part.length > 0 && /^[A-Za-z0-9_-]+$/.test(part));
}

export function mapClaimsToRoles(claims: Record<string, unknown>): {
  groups: string[];
  roles: AppRole[];
} {
  const rawGroups = claims['cognito:groups'];
  const groups = Array.isArray(rawGroups)
    ? rawGroups.filter((item): item is string => typeof item === 'string').map(g => g.trim()).filter(Boolean)
    : [];

  const normalizedGroups = new Set(groups.map(g => g.toLowerCase()));
  const customRole =
    typeof claims['custom:role'] === 'string' ? claims['custom:role'].trim().toLowerCase() : '';

  const roles = new Set<AppRole>();
  if (normalizedGroups.has('admins') || normalizedGroups.has('admin') || customRole === 'admin') {
    roles.add('admin');
    roles.add('organizer');
  }
  if (
    normalizedGroups.has('organizers') ||
    normalizedGroups.has('organizer') ||
    customRole === 'organizer'
  ) {
    roles.add('organizer');
  }
  if (
    normalizedGroups.has('participants') ||
    normalizedGroups.has('participant') ||
    customRole === 'participant'
  ) {
    roles.add('participant');
  }

  // Standard Cognito User Pool users without explicit group scoping may create and organize their
  // own swaps; tenant isolation is still enforced by exchange.organizerSubject ownership checks.
  if (roles.size === 0) {
    roles.add('organizer');
  }

  return { groups, roles: [...roles] };
}

export function createCognitoJwtVerifier(
  options: CreateCognitoJwtVerifierOptions
): CognitoJwtVerifier {
  const expectedIssuer = options.issuer.trim().replace(/\/+$/, '');
  const expectedAudience = options.audience.trim();
  const jwksUri = options.jwksUri.trim();
  const allowedTokenUses = new Set(options.allowedTokenUses ?? ['id', 'access']);
  const clockToleranceSec = options.clockToleranceSec ?? 5;
  const jwksCacheTtlMs = options.jwksCacheTtlMs ?? 5 * 60 * 1000;
  const jwksRefreshCooldownMs = options.jwksRefreshCooldownMs ?? 30 * 1000;
  const fetchFn = options.fetchFn ?? ((url: string) => fetch(url));
  const nowFn = options.nowFn ?? (() => Date.now());

  let cachedKeys: JsonWebKeyLike[] | null = null;
  let cacheExpiresAtMs = 0;
  let lastForcedRefreshMs = -Infinity;
  let inflightFetch: Promise<JsonWebKeyLike[]> | null = null;

  function isMatchingRsaKey(key: JsonWebKeyLike, kid: string): boolean {
    return (
      key.kid === kid &&
      key.kty === 'RSA' &&
      (!key.use || key.use === 'sig') &&
      (!key.alg || key.alg === 'RS256')
    );
  }

  async function loadJwks(forceRefresh: boolean): Promise<JsonWebKeyLike[]> {
    const now = nowFn();
    if (!forceRefresh && cachedKeys && now < cacheExpiresAtMs) {
      return cachedKeys;
    }
    if (inflightFetch) {
      return inflightFetch;
    }

    if (forceRefresh) {
      lastForcedRefreshMs = now;
    }

    inflightFetch = (async () => {
      let response: { ok: boolean; status: number; json(): Promise<unknown> };
      try {
        response = await fetchFn(jwksUri);
      } catch {
        throw new AppError(503, 'AUTH_UNAVAILABLE', 'Unable to fetch JWKS signing keys.');
      }

      if (!response.ok) {
        throw new AppError(
          503,
          'AUTH_UNAVAILABLE',
          `JWKS endpoint returned HTTP ${response.status}.`
        );
      }

      let payload: Partial<JwksDocument> | null = null;
      try {
        payload = (await response.json()) as Partial<JwksDocument> | null;
      } catch {
        throw new AppError(503, 'AUTH_UNAVAILABLE', 'JWKS response contained invalid JSON.');
      }
      if (!payload || !Array.isArray(payload.keys)) {
        throw new AppError(503, 'AUTH_UNAVAILABLE', 'JWKS response does not contain a valid key set.');
      }

      cachedKeys = payload.keys;
      cacheExpiresAtMs = nowFn() + jwksCacheTtlMs;
      return cachedKeys;
    })();

    try {
      return await inflightFetch;
    } finally {
      inflightFetch = null;
    }
  }

  async function findSigningKey(kid: string): Promise<JsonWebKeyLike> {
    const keys = await loadJwks(false);
    let match = keys.find(key => isMatchingRsaKey(key, kid));
    if (!match) {
      if (inflightFetch) {
        const refreshed = await inflightFetch;
        match = refreshed.find(key => isMatchingRsaKey(key, kid));
      } else if (nowFn() - lastForcedRefreshMs >= jwksRefreshCooldownMs) {
        const refreshed = await loadJwks(true);
        match = refreshed.find(key => isMatchingRsaKey(key, kid));
      }
    }
    if (!match) {
      throw new AppError(401, 'INVALID_TOKEN', 'JWT signing key was not found in JWKS.');
    }
    return match;
  }

  return {
    clearCache() {
      cachedKeys = null;
      cacheExpiresAtMs = 0;
      lastForcedRefreshMs = -Infinity;
    },

    async verifyToken(rawToken: string): Promise<VerifiedJwtIdentity> {
      const token = rawToken.trim();
      const parts = token.split('.');
      if (parts.length !== 3 || parts.some(part => !part)) {
        throw new AppError(401, 'INVALID_TOKEN', 'Invalid JWT token format.');
      }

      const [encodedHeader, encodedPayload, encodedSignature] = parts;
      const header = decodeBase64UrlJson<JwtHeader>(encodedHeader, 'header');

      // Reject algorithm confusion attacks ("none", "HS256", etc.). Cognito User Pools sign with RS256.
      if (header.alg !== 'RS256') {
        throw new AppError(401, 'INVALID_TOKEN', 'Unsupported JWT signing algorithm.');
      }
      if (typeof header.kid !== 'string' || !header.kid.trim()) {
        throw new AppError(401, 'INVALID_TOKEN', 'JWT header must specify a signing key id (kid).');
      }
      if (!/^[A-Za-z0-9_-]+$/.test(encodedSignature)) {
        throw new AppError(401, 'INVALID_TOKEN', 'Malformed JWT signature.');
      }

      const jwk = await findSigningKey(header.kid);
      let isSignatureValid = false;
      try {
        const publicKey = createPublicKey({
          key: jwk as unknown as webcrypto.JsonWebKey,
          format: 'jwk'
        });
        isSignatureValid = verify(
          'RSA-SHA256',
          Buffer.from(`${encodedHeader}.${encodedPayload}`, 'utf8'),
          publicKey,
          Buffer.from(encodedSignature, 'base64url')
        );
      } catch {
        isSignatureValid = false;
      }

      if (!isSignatureValid) {
        throw new AppError(401, 'INVALID_TOKEN', 'Invalid JWT signature.');
      }

      const claims = decodeBase64UrlJson<Record<string, unknown>>(encodedPayload, 'claims');
      const nowSec = Math.floor(nowFn() / 1000);

      const iss = typeof claims.iss === 'string' ? claims.iss.trim().replace(/\/+$/, '') : '';
      if (!iss || iss !== expectedIssuer) {
        throw new AppError(401, 'INVALID_TOKEN', 'Untrusted JWT issuer.');
      }

      const exp = claims.exp;
      if (typeof exp !== 'number' || !Number.isFinite(exp)) {
        throw new AppError(401, 'INVALID_TOKEN', 'JWT must contain a valid exp claim.');
      }
      if (nowSec >= exp + clockToleranceSec) {
        throw new AppError(401, 'TOKEN_EXPIRED', 'JWT token has expired.');
      }

      if (claims.nbf !== undefined) {
        if (typeof claims.nbf !== 'number' || !Number.isFinite(claims.nbf)) {
          throw new AppError(401, 'INVALID_TOKEN', 'JWT nbf claim must be numeric.');
        }
        if (nowSec + clockToleranceSec < claims.nbf) {
          throw new AppError(401, 'INVALID_TOKEN', 'JWT token is not yet valid.');
        }
      }

      if (claims.token_use !== 'id' && claims.token_use !== 'access') {
        throw new AppError(
          401,
          'INVALID_TOKEN',
          'JWT must contain a valid Cognito token_use claim ("id" or "access").'
        );
      }
      if (!allowedTokenUses.has(claims.token_use)) {
        throw new AppError(401, 'INVALID_TOKEN', 'JWT token_use is not permitted.');
      }
      const tokenUse: 'id' | 'access' = claims.token_use;

      const audClaim = claims.aud;
      const audMatches =
        typeof audClaim === 'string'
          ? audClaim === expectedAudience
          : Array.isArray(audClaim)
            ? audClaim.includes(expectedAudience)
            : false;

      if (tokenUse === 'access') {
        const clientIdMatches =
          typeof claims.client_id === 'string' && claims.client_id === expectedAudience;
        if (!clientIdMatches || (audClaim !== undefined && !audMatches)) {
          throw new AppError(401, 'INVALID_TOKEN', 'JWT client_id/aud does not match expected client.');
        }
      } else if (!audMatches) {
        throw new AppError(401, 'INVALID_TOKEN', 'JWT audience does not match expected client.');
      }

      const sub = typeof claims.sub === 'string' ? claims.sub.trim() : '';
      if (!sub) {
        throw new AppError(401, 'INVALID_TOKEN', 'JWT must contain a non-empty sub claim.');
      }

      const { groups, roles } = mapClaimsToRoles(claims);

      return {
        sub,
        issuer: iss,
        audience: expectedAudience,
        tokenUse,
        ...(typeof claims.email === 'string' ? { email: claims.email } : {}),
        ...(typeof claims['cognito:username'] === 'string'
          ? { username: claims['cognito:username'] }
          : typeof claims.username === 'string'
            ? { username: claims.username }
            : {}),
        groups,
        roles,
        exp,
        claims
      };
    }
  };
}

export function createCognitoVerifierFromConfig(
  config: CognitoAuthConfig | undefined
): CognitoJwtVerifier | undefined {
  if (!config) return undefined;
  return createCognitoJwtVerifier({
    issuer: config.issuer,
    audience: config.audience,
    jwksUri: config.jwksUri
  });
}
