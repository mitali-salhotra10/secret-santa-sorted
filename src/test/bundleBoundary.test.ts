import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function collectClientFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const results: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectClientFiles(full));
    } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

describe('client/server isolation', () => {
  it('never imports node:crypto, matching engine, or server modules into browser code', () => {
    const root = resolve(process.cwd(), 'src');
    const clientFiles = [
      join(root, 'App.tsx'),
      join(root, 'main.tsx'),
      ...collectClientFiles(join(root, 'client')),
      ...collectClientFiles(join(root, 'components'))
    ];

    for (const file of clientFiles) {
      const content = readFileSync(file, 'utf8');
      expect(content).not.toMatch(/node:crypto/);
      expect(content).not.toMatch(/from\s+['"][^'"]*engine/);
      expect(content).not.toMatch(/from\s+['"][^'"]*server/);
      expect(content).not.toMatch(/localStorage|sessionStorage/);
    }
  });
});
