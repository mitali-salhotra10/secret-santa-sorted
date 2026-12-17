import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function generateAccessToken(): string {
  return randomBytes(24).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function verifyToken(rawToken: string | undefined | null, expectedHash: string): boolean {
  if (!rawToken || !expectedHash) return false;
  const candidateHash = hashToken(rawToken.trim());
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
