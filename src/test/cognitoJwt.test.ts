import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createApiHandler } from '../server/app.ts';
import {
  createCognitoJwtVerifier,
  isJwtLike,
  type JsonWebKeyLike
} from '../server/auth/cognitoJwt.ts';
import { validateRuntimeConfig } from '../server/config.ts';
import { MemoryExchangeStore } from '../server/store.ts';
import type { ExchangeView, ParticipantAssignmentView } from '../server/types.ts';

function generateRsaSigningKey(kid: string) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const exported = publicKey.export({ format: 'jwk' }) as JsonWebKeyLike;
  return {
    kid,
    privateKey,
    jwk: {
      ...exported,
      kid,
      use: 'sig',
      alg: 'RS256'
    }
  };
}

function signJwt(
  payload: Record<string, unknown>,
  privateKey: ReturnType<typeof generateRsaSigningKey>['privateKey'],
  headerOverrides: Record<string, unknown> = { alg: 'RS256', typ: 'JWT' }
): string {
  const encodedHeader = Buffer.from(JSON.stringify(headerOverrides), 'utf8').toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKey).toString(
    'base64url'
  );
  return `${signingInput}.${signature}`;
}

describe('Cognito-compatible JWT verification adapter & role isolation', () => {
  const ISSUER = 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_SantaPool';
  const AUDIENCE = 'santa-web-client-123';
  const JWKS_URI = `${ISSUER}/.well-known/jwks.json`;

  it('validates RS256 signatures, issuer, audience/client_id, expiry, and JWKS rotation', async () => {
    const key1 = generateRsaSigningKey('kid-1');
    const key2 = generateRsaSigningKey('kid-2');
    let activeKeys: JsonWebKeyLike[] = [key1.jwk];
    let jwksFetchCount = 0;
    let nowMs = 1_700_000_000_000;

    const verifier = createCognitoJwtVerifier({
      issuer: ISSUER,
      audience: AUDIENCE,
      jwksUri: JWKS_URI,
      nowFn: () => nowMs,
      fetchFn: async url => {
        expect(url).toBe(JWKS_URI);
        jwksFetchCount++;
        return {
          ok: true,
          status: 200,
          json: async () => ({ keys: activeKeys })
        };
      }
    });

    const nowSec = Math.floor(nowMs / 1000);

    // Valid Cognito ID token
    const idToken = signJwt(
      {
        sub: 'org-sub-1',
        iss: ISSUER,
        aud: AUDIENCE,
        token_use: 'id',
        email: 'host@example.com',
        'cognito:groups': ['organizers'],
        exp: nowSec + 300
      },
      key1.privateKey,
      { alg: 'RS256', kid: key1.kid, typ: 'JWT' }
    );
    expect(isJwtLike(idToken)).toBe(true);
    const idIdentity = await verifier.verifyToken(idToken);
    expect(idIdentity.sub).toBe('org-sub-1');
    expect(idIdentity.tokenUse).toBe('id');
    expect(idIdentity.roles).toEqual(['organizer']);
    expect(idIdentity.email).toBe('host@example.com');
    expect(jwksFetchCount).toBe(1);

    // Cached JWKS reused on subsequent verification
    const accessToken = signJwt(
      {
        sub: 'admin-sub-1',
        iss: ISSUER,
        client_id: AUDIENCE,
        token_use: 'access',
        username: 'santa-admin',
        'cognito:groups': ['admins'],
        exp: nowSec + 300
      },
      key1.privateKey,
      { alg: 'RS256', kid: key1.kid, typ: 'JWT' }
    );
    const accessIdentity = await verifier.verifyToken(accessToken);
    expect(accessIdentity.tokenUse).toBe('access');
    expect(accessIdentity.roles).toEqual(['admin', 'organizer']);
    expect(jwksFetchCount).toBe(1);

    // Unknown kid triggers automatic JWKS refresh once
    activeKeys = [key1.jwk, key2.jwk];
    const rotatedToken = signJwt(
      {
        sub: 'org-sub-2',
        iss: ISSUER,
        aud: AUDIENCE,
        token_use: 'id',
        exp: nowSec + 300
      },
      key2.privateKey,
      { alg: 'RS256', kid: key2.kid, typ: 'JWT' }
    );
    const rotatedIdentity = await verifier.verifyToken(rotatedToken);
    expect(rotatedIdentity.sub).toBe('org-sub-2');
    expect(jwksFetchCount).toBe(2);

    // Tampered payload rejected
    const [h, , s] = idToken.split('.');
    const tamperedPayload = Buffer.from(
      JSON.stringify({
        sub: 'attacker',
        iss: ISSUER,
        aud: AUDIENCE,
        token_use: 'id',
        exp: nowSec + 300
      }),
      'utf8'
    ).toString('base64url');
    await expect(verifier.verifyToken(`${h}.${tamperedPayload}.${s}`)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_TOKEN'
    });

    // Algorithm confusion ("none" / "HS256") rejected
    const noneToken = `${Buffer.from(JSON.stringify({ alg: 'none', kid: key1.kid })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: 'x', iss: ISSUER, aud: AUDIENCE, exp: nowSec + 300 })).toString('base64url')}.sig`;
    await expect(verifier.verifyToken(noneToken)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_TOKEN'
    });
    const hsToken = signJwt(
      { sub: 'x', iss: ISSUER, aud: AUDIENCE, exp: nowSec + 300 },
      key1.privateKey,
      { alg: 'HS256', kid: key1.kid }
    );
    await expect(verifier.verifyToken(hsToken)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_TOKEN'
    });

    // Wrong issuer & wrong audience rejected
    const badIss = signJwt(
      { sub: 'x', iss: 'https://evil.example.com', aud: AUDIENCE, exp: nowSec + 300 },
      key1.privateKey,
      { alg: 'RS256', kid: key1.kid }
    );
    await expect(verifier.verifyToken(badIss)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_TOKEN'
    });

    const badAud = signJwt(
      { sub: 'x', iss: ISSUER, aud: 'wrong-client', token_use: 'id', exp: nowSec + 300 },
      key1.privateKey,
      { alg: 'RS256', kid: key1.kid }
    );
    await expect(verifier.verifyToken(badAud)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_TOKEN'
    });

    // Not-yet-valid nbf rejected
    const futureNbf = signJwt(
      { sub: 'x', iss: ISSUER, aud: AUDIENCE, token_use: 'id', exp: nowSec + 300, nbf: nowSec + 60 },
      key1.privateKey,
      { alg: 'RS256', kid: key1.kid }
    );
    await expect(verifier.verifyToken(futureNbf)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_TOKEN'
    });

    // Missing or unsupported token_use rejected strictly
    const missingTokenUse = signJwt(
      { sub: 'x', iss: ISSUER, aud: AUDIENCE, exp: nowSec + 300 },
      key1.privateKey,
      { alg: 'RS256', kid: key1.kid }
    );
    await expect(verifier.verifyToken(missingTokenUse)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_TOKEN'
    });

    const invalidTokenUse = signJwt(
      { sub: 'x', iss: ISSUER, aud: AUDIENCE, token_use: 'refresh', exp: nowSec + 300 },
      key1.privateKey,
      { alg: 'RS256', kid: key1.kid }
    );
    await expect(verifier.verifyToken(invalidTokenUse)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_TOKEN'
    });

    const idOnlyVerifier = createCognitoJwtVerifier({
      issuer: ISSUER,
      audience: AUDIENCE,
      jwksUri: JWKS_URI,
      allowedTokenUses: ['id'],
      nowFn: () => nowMs,
      fetchFn: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ keys: activeKeys })
      })
    });
    await expect(idOnlyVerifier.verifyToken(accessToken)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_TOKEN'
    });

    // Expired token rejected with TOKEN_EXPIRED
    nowMs += 400_000;
    await expect(verifier.verifyToken(idToken)).rejects.toMatchObject({
      statusCode: 401,
      code: 'TOKEN_EXPIRED'
    });
  });

  it('preserves organizer/participant/tenant isolation and hybrid local token auth', async () => {
    const key = generateRsaSigningKey('kid-main');
    const nowSec = Math.floor(Date.now() / 1000);
    const verifier = createCognitoJwtVerifier({
      issuer: ISSUER,
      audience: AUDIENCE,
      jwksUri: JWKS_URI,
      fetchFn: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ keys: [key.jwk] })
      })
    });

    const orgAJwt = signJwt(
      {
        sub: 'cognito-org-A',
        iss: ISSUER,
        aud: AUDIENCE,
        token_use: 'id',
        'cognito:groups': ['organizers'],
        exp: nowSec + 600
      },
      key.privateKey,
      { alg: 'RS256', kid: key.kid }
    );
    const orgBJwt = signJwt(
      {
        sub: 'cognito-org-B',
        iss: ISSUER,
        aud: AUDIENCE,
        token_use: 'id',
        'cognito:groups': ['organizers'],
        exp: nowSec + 600
      },
      key.privateKey,
      { alg: 'RS256', kid: key.kid }
    );
    const aliceJwt = signJwt(
      {
        sub: 'cognito-part-alice',
        iss: ISSUER,
        aud: AUDIENCE,
        token_use: 'id',
        'cognito:groups': ['participants'],
        exp: nowSec + 600
      },
      key.privateKey,
      { alg: 'RS256', kid: key.kid }
    );

    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false,
      authMode: 'hybrid',
      cognitoVerifier: verifier
    });

    // Participants-only Cognito identity cannot create an exchange
    const partCreate = await api({
      method: 'POST',
      path: '/api/exchanges',
      headers: { authorization: `Bearer ${aliceJwt}` },
      body: { name: 'Unauthorized Party' }
    });
    expect(partCreate.status).toBe(403);

    // Organizer A creates swap via Cognito JWT
    const created = await api({
      method: 'POST',
      path: '/api/exchanges',
      headers: { authorization: `Bearer ${orgAJwt}` },
      body: { name: 'Cognito Swap' }
    });
    expect(created.status).toBe(201);
    const { exchange, organizerToken } = (created.body as {
      data: { exchange: ExchangeView; organizerToken: string };
    }).data;

    // Organizer B cannot read or manage Organizer A's swap (tenant isolation)
    const crossTenant = await api({
      method: 'GET',
      path: `/api/exchanges/${exchange.id}`,
      headers: { authorization: `Bearer ${orgBJwt}` }
    });
    expect(crossTenant.status).toBe(403);

    // Organizer A adds Alice (bound to aliceJwt sub) and Bob (using standard opaque token fallback)
    const addAlice = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/participants`,
      headers: { authorization: `Bearer ${orgAJwt}` },
      body: { name: 'Alice', cognitoSubject: 'cognito-part-alice' }
    });
    expect(addAlice.status).toBe(201);
    const aliceId = (addAlice.body as { data: { participant: { id: string } } }).data.participant.id;

    const addBob = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/participants`,
      headers: { authorization: `Bearer ${orgAJwt}` },
      body: { name: 'Bob' }
    });
    expect(addBob.status).toBe(201);
    const bobToken = (addBob.body as { data: { participantToken: string } }).data.participantToken;

    // Hybrid mode preserves local X-Organizer-Token access too
    const drawRes = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/draw`,
      headers: { 'x-organizer-token': organizerToken },
      body: { samples: 20 }
    });
    expect(drawRes.status).toBe(200);
    expect(JSON.stringify(drawRes.body)).not.toContain('"assignments"');

    // Organizer A cannot read participant assignment with their organizer JWT (role isolation)
    const orgAsParticipant = await api({
      method: 'GET',
      path: `/api/exchanges/${exchange.id}/assignment`,
      headers: { authorization: `Bearer ${orgAJwt}` }
    });
    expect(orgAsParticipant.status).toBe(403);

    // Alice opens her own assignment via Cognito JWT, Bob opens via X-Participant-Token
    const aliceAssign = await api({
      method: 'GET',
      path: `/api/exchanges/${exchange.id}/assignment`,
      headers: { authorization: `Bearer ${aliceJwt}` }
    });
    expect(aliceAssign.status).toBe(200);
    expect(
      (aliceAssign.body as { data: { assignment: ParticipantAssignmentView } }).data.assignment
        .recipient?.name
    ).toBe('Bob');

    const bobAssign = await api({
      method: 'GET',
      path: `/api/exchanges/${exchange.id}/assignment`,
      headers: { 'x-participant-token': bobToken }
    });
    expect(bobAssign.status).toBe(200);

    // Revoking Alice's access blocks her Cognito JWT too
    const revokeAlice = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/participants/${aliceId}/revoke-token`,
      headers: { authorization: `Bearer ${orgAJwt}` }
    });
    expect(revokeAlice.status).toBe(200);

    const revokedLookup = await api({
      method: 'GET',
      path: `/api/exchanges/${exchange.id}/assignment`,
      headers: { authorization: `Bearer ${aliceJwt}` }
    });
    expect(revokedLookup.status).toBe(403);

    // Invalid JWT header rejected cleanly with 401
    const badJwtReq = await api({
      method: 'GET',
      path: `/api/exchanges/${exchange.id}`,
      headers: { authorization: 'Bearer a.b.c' }
    });
    expect(badJwtReq.status).toBe(401);
  });

  it('derives Cognito runtime config cleanly and validates AUTH_MODE requirements', () => {
    const cfg = validateRuntimeConfig({
      STORAGE_DRIVER: 'memory',
      COGNITO_USER_POOL_ID: 'us-west-2_PoolXYZ',
      COGNITO_CLIENT_ID: 'client-xyz'
    });
    expect(cfg.authMode).toBe('hybrid');
    expect(cfg.cognito).toEqual({
      region: 'us-west-2',
      userPoolId: 'us-west-2_PoolXYZ',
      issuer: 'https://cognito-idp.us-west-2.amazonaws.com/us-west-2_PoolXYZ',
      audience: 'client-xyz',
      jwksUri: 'https://cognito-idp.us-west-2.amazonaws.com/us-west-2_PoolXYZ/.well-known/jwks.json'
    });

    expect(() =>
      validateRuntimeConfig({
        STORAGE_DRIVER: 'memory',
        AUTH_MODE: 'cognito'
      })
    ).toThrow(/COGNITO_USER_POOL_ID/);
  });

  it('throttles repeated unknown-kid JWKS refreshes, rejects non-RS256 JWKs, and fails closed on JWKS errors', async () => {
    const key1 = generateRsaSigningKey('kid-1');
    const key2 = generateRsaSigningKey('kid-2');
    const nonRs256Key: JsonWebKeyLike = { ...key2.jwk, kid: 'kid-ps256', alg: 'PS256' };
    let keys: JsonWebKeyLike[] = [key1.jwk, nonRs256Key];
    let fetchCount = 0;
    let nowMs = 1_700_000_000_000;

    const verifier = createCognitoJwtVerifier({
      issuer: ISSUER,
      audience: AUDIENCE,
      jwksUri: JWKS_URI,
      jwksRefreshCooldownMs: 30_000,
      nowFn: () => nowMs,
      fetchFn: async () => {
        fetchCount++;
        return {
          ok: true,
          status: 200,
          json: async () => ({ keys })
        };
      }
    });

    const nowSec = Math.floor(nowMs / 1000);
    const makeToken = (kid: string, key = key1.privateKey) =>
      signJwt(
        { sub: 'org-1', iss: ISSUER, aud: AUDIENCE, token_use: 'id', exp: nowSec + 300 },
        key,
        { alg: 'RS256', kid }
      );

    await expect(verifier.verifyToken(makeToken('kid-1'))).resolves.toMatchObject({ sub: 'org-1' });
    expect(fetchCount).toBe(1);

    // Non-RS256 JWK alg rejected even if kid matches
    await expect(verifier.verifyToken(makeToken('kid-ps256', key2.privateKey))).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_TOKEN'
    });
    expect(fetchCount).toBe(2); // Triggered one forced refresh at t=0

    // Simultaneous & repeated unknown-kid requests inside 30s cooldown must NOT trigger refresh storm
    await Promise.all([
      expect(verifier.verifyToken(makeToken('attacker-1'))).rejects.toMatchObject({ statusCode: 401 }),
      expect(verifier.verifyToken(makeToken('attacker-2'))).rejects.toMatchObject({ statusCode: 401 }),
      expect(verifier.verifyToken(makeToken('attacker-3'))).rejects.toMatchObject({ statusCode: 401 })
    ]);
    expect(fetchCount).toBe(2);

    // After cooldown expires, legitimate key rotation succeeds cleanly
    nowMs += 31_000;
    keys = [key1.jwk, key2.jwk];
    await expect(verifier.verifyToken(makeToken('kid-2', key2.privateKey))).resolves.toMatchObject({
      sub: 'org-1'
    });
    expect(fetchCount).toBe(3);

    // Network/HTTP JWKS failures fail closed (503 AUTH_UNAVAILABLE)
    const failingVerifier = createCognitoJwtVerifier({
      issuer: ISSUER,
      audience: AUDIENCE,
      jwksUri: JWKS_URI,
      fetchFn: async () => ({
        ok: false,
        status: 500,
        json: async () => ({})
      })
    });
    await expect(failingVerifier.verifyToken(makeToken('kid-1'))).rejects.toMatchObject({
      statusCode: 503,
      code: 'AUTH_UNAVAILABLE'
    });
  });

  it('enforces organizer identity preservation on rotation, strict cognito mode, token default, and conflicting credentials', async () => {
    const key = generateRsaSigningKey('kid-auth');
    const nowSec = Math.floor(Date.now() / 1000);
    const verifier = createCognitoJwtVerifier({
      issuer: ISSUER,
      audience: AUDIENCE,
      jwksUri: JWKS_URI,
      fetchFn: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ keys: [key.jwk] })
      })
    });

    const orgAJwt = signJwt(
      {
        sub: 'cognito-org-A',
        iss: ISSUER,
        aud: AUDIENCE,
        token_use: 'id',
        'cognito:groups': ['organizers'],
        exp: nowSec + 600
      },
      key.privateKey,
      { alg: 'RS256', kid: key.kid }
    );
    const orgBJwt = signJwt(
      {
        sub: 'cognito-org-B',
        iss: ISSUER,
        aud: AUDIENCE,
        token_use: 'id',
        'cognito:groups': ['organizers'],
        exp: nowSec + 600
      },
      key.privateKey,
      { alg: 'RS256', kid: key.kid }
    );
    const aliceJwt = signJwt(
      {
        sub: 'cognito-alice',
        iss: ISSUER,
        aud: AUDIENCE,
        token_use: 'id',
        'cognito:groups': ['participants'],
        exp: nowSec + 600
      },
      key.privateKey,
      { alg: 'RS256', kid: key.kid }
    );

    // 1. Default token mode preserves existing frontend X-Organizer-Token & X-Participant-Token flows
    const defaultCfg = validateRuntimeConfig({ STORAGE_DRIVER: 'memory' });
    expect(defaultCfg.authMode).toBe('token');
    const tokenModeApi = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false,
      authMode: defaultCfg.authMode
    });
    const tokCreate = await tokenModeApi({
      method: 'POST',
      path: '/api/exchanges',
      headers: {},
      body: { name: 'Legacy Frontend Swap' }
    });
    expect(tokCreate.status).toBe(201);
    const tokData = (tokCreate.body as { data: { exchange: ExchangeView; organizerToken: string } }).data;
    expect(
      (
        await tokenModeApi({
          method: 'GET',
          path: `/api/exchanges/${tokData.exchange.id}`,
          headers: { 'x-organizer-token': tokData.organizerToken }
        })
      ).status
    ).toBe(200);

    // 2. Hybrid mode: rotateOrganizerToken revokes prior symmetric token while preserving legitimate organizerSubject
    const hybridApi = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false,
      authMode: 'hybrid',
      cognitoVerifier: verifier
    });
    const hyCreate = await hybridApi({
      method: 'POST',
      path: '/api/exchanges',
      headers: { authorization: `Bearer ${orgAJwt}` },
      body: { name: 'Hybrid Rotation Swap' }
    });
    const hyData = (hyCreate.body as { data: { exchange: ExchangeView; organizerToken: string } }).data;

    const pAlice = await hybridApi({
      method: 'POST',
      path: `/api/exchanges/${hyData.exchange.id}/participants`,
      headers: { authorization: `Bearer ${orgAJwt}` },
      body: { name: 'Alice', cognitoSubject: 'cognito-alice' }
    });
    const aliceToken = (pAlice.body as { data: { participantToken: string } }).data.participantToken;
    await hybridApi({
      method: 'POST',
      path: `/api/exchanges/${hyData.exchange.id}/participants`,
      headers: { authorization: `Bearer ${orgAJwt}` },
      body: { name: 'Bob' }
    });
    await hybridApi({
      method: 'POST',
      path: `/api/exchanges/${hyData.exchange.id}/draw`,
      headers: { authorization: `Bearer ${orgAJwt}` },
      body: { samples: 20 }
    });

    // Organizer A rotates symmetric token using Cognito JWT (no X-Organizer-Token needed)
    const rotated = await hybridApi({
      method: 'POST',
      path: `/api/exchanges/${hyData.exchange.id}/rotate-organizer-token`,
      headers: { authorization: `Bearer ${orgAJwt}` }
    });
    expect(rotated.status).toBe(200);
    const newOrgToken = (rotated.body as { data: { organizerToken: string } }).data.organizerToken;

    // Old symmetric token rejected; new symmetric token and Org A's Cognito JWT both remain valid; Org B rejected
    expect(
      (
        await hybridApi({
          method: 'GET',
          path: `/api/exchanges/${hyData.exchange.id}`,
          headers: { 'x-organizer-token': hyData.organizerToken }
        })
      ).status
    ).toBe(403);
    expect(
      (
        await hybridApi({
          method: 'GET',
          path: `/api/exchanges/${hyData.exchange.id}`,
          headers: { 'x-organizer-token': newOrgToken }
        })
      ).status
    ).toBe(200);
    expect(
      (
        await hybridApi({
          method: 'GET',
          path: `/api/exchanges/${hyData.exchange.id}`,
          headers: { authorization: `Bearer ${orgAJwt}` }
        })
      ).status
    ).toBe(200);
    expect(
      (
        await hybridApi({
          method: 'GET',
          path: `/api/exchanges/${hyData.exchange.id}`,
          headers: { authorization: `Bearer ${orgBJwt}` }
        })
      ).status
    ).toBe(403);

    // 3. Conflicting Bearer + legacy credentials fail closed (even if one half is valid)
    expect(
      (
        await hybridApi({
          method: 'GET',
          path: `/api/exchanges/${hyData.exchange.id}`,
          headers: {
            'x-organizer-token': newOrgToken,
            authorization: `Bearer ${orgBJwt}`
          }
        })
      ).status
    ).toBe(403);
    expect(
      (
        await hybridApi({
          method: 'GET',
          path: `/api/exchanges/${hyData.exchange.id}`,
          headers: {
            'x-organizer-token': 'wrong-token',
            authorization: `Bearer ${orgAJwt}`
          }
        })
      ).status
    ).toBe(403);
    expect(
      (
        await hybridApi({
          method: 'GET',
          path: `/api/exchanges/${hyData.exchange.id}/assignment`,
          headers: {
            'x-participant-token': aliceToken,
            authorization: `Bearer ${orgAJwt}`
          }
        })
      ).status
    ).toBe(403);
    expect(
      (
        await hybridApi({
          method: 'GET',
          path: `/api/exchanges/${hyData.exchange.id}`,
          headers: {
            'x-organizer-token': newOrgToken,
            authorization: 'Bearer some-other-opaque-token'
          }
        })
      ).status
    ).toBe(403);

    // 4. Strict cognito mode rejects unauthenticated & legacy token headers even when JWT is also supplied
    const cognitoApi = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false,
      authMode: 'cognito',
      cognitoVerifier: verifier
    });

    expect(
      (
        await cognitoApi({
          method: 'POST',
          path: '/api/exchanges',
          headers: {},
          body: { name: 'Anonymous Blocked' }
        })
      ).status
    ).toBe(401);

    const strictCreate = await cognitoApi({
      method: 'POST',
      path: '/api/exchanges',
      headers: { authorization: `Bearer ${orgAJwt}` },
      body: { name: 'Strict Cognito Swap' }
    });
    expect(strictCreate.status).toBe(201);
    const strictData = (strictCreate.body as { data: { exchange: ExchangeView; organizerToken: string } })
      .data;

    // Legacy X-Organizer-Token rejected without JWT and rejected even alongside a valid JWT
    expect(
      (
        await cognitoApi({
          method: 'GET',
          path: `/api/exchanges/${strictData.exchange.id}`,
          headers: { 'x-organizer-token': strictData.organizerToken }
        })
      ).status
    ).toBe(403);
    expect(
      (
        await cognitoApi({
          method: 'GET',
          path: `/api/exchanges/${strictData.exchange.id}`,
          headers: {
            'x-organizer-token': strictData.organizerToken,
            authorization: `Bearer ${orgAJwt}`
          }
        })
      ).status
    ).toBe(403);

    // Participant identity cannot invoke organizer route; organizer cannot read participant assignment
    expect(
      (
        await cognitoApi({
          method: 'GET',
          path: `/api/exchanges/${strictData.exchange.id}`,
          headers: { authorization: `Bearer ${aliceJwt}` }
        })
      ).status
    ).toBe(403);
    expect(
      (
        await cognitoApi({
          method: 'GET',
          path: `/api/exchanges/${strictData.exchange.id}/assignment`,
          headers: { authorization: `Bearer ${orgAJwt}` }
        })
      ).status
    ).toBe(403);
  });
});
