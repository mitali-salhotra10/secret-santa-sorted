import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { ConcurrencyError } from './errors.ts';
import type { StoredExchange } from './types.ts';

export interface ExchangeStore {
  get(id: string): Promise<StoredExchange | null>;
  /**
   * Optimistically saves an exchange record.
   * - expectedVersion === 0 asserts creation (must not already exist; stored version must be 1).
   * - expectedVersion >= 1 asserts update (existing version must match expectedVersion).
   */
  save(exchange: StoredExchange, expectedVersion: number): Promise<void>;
  list(limit?: number): Promise<StoredExchange[]>;
  delete(id: string, expectedVersion?: number): Promise<boolean>;
}

function cloneExchange(exchange: StoredExchange): StoredExchange {
  return structuredClone(exchange);
}

function assertVersionTransition(
  existing: StoredExchange | undefined,
  next: StoredExchange,
  expectedVersion: number
): void {
  if (!Number.isInteger(expectedVersion) || expectedVersion < 0) {
    throw new ConcurrencyError('expectedVersion must be a non-negative integer.');
  }
  if (expectedVersion === 0) {
    if (existing) {
      throw new ConcurrencyError('Exchange already exists.');
    }
    if (next.version !== 1) {
      throw new ConcurrencyError('New exchange must start at version 1.');
    }
    return;
  }
  if (!existing) {
    throw new ConcurrencyError('Exchange no longer exists.');
  }
  if (existing.version !== expectedVersion) {
    throw new ConcurrencyError(
      `Version conflict: expected ${expectedVersion}, found ${existing.version}.`
    );
  }
  if (next.version !== expectedVersion + 1) {
    throw new ConcurrencyError('Updated exchange version must increment by 1.');
  }
}

export class MemoryExchangeStore implements ExchangeStore {
  private readonly records = new Map<string, StoredExchange>();

  async get(id: string): Promise<StoredExchange | null> {
    const found = this.records.get(id);
    return found ? cloneExchange(found) : null;
  }

  async save(exchange: StoredExchange, expectedVersion: number): Promise<void> {
    const existing = this.records.get(exchange.id);
    assertVersionTransition(existing, exchange, expectedVersion);
    this.records.set(exchange.id, cloneExchange(exchange));
  }

  async list(limit?: number): Promise<StoredExchange[]> {
    const sorted = [...this.records.values()]
      .map(cloneExchange)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return typeof limit === 'number' && limit > 0 ? sorted.slice(0, limit) : sorted;
  }

  async delete(id: string, expectedVersion?: number): Promise<boolean> {
    const existing = this.records.get(id);
    if (!existing) return false;
    if (expectedVersion !== undefined && existing.version !== expectedVersion) {
      throw new ConcurrencyError(
        `Delete conflict: expected ${expectedVersion}, found ${existing.version}.`
      );
    }
    return this.records.delete(id);
  }
}

export class FileExchangeStore implements ExchangeStore {
  private readonly filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(dataDir = process.env.DATA_DIR || resolve(process.cwd(), '.data')) {
    this.filePath = resolve(dataDir, 'exchanges.json');
  }

  private enqueue<T>(task: () => T): Promise<T> {
    const next = this.writeQueue.then(task, task);
    this.writeQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private readAll(): Record<string, StoredExchange> {
    if (!existsSync(this.filePath)) return {};
    const raw = readFileSync(this.filePath, 'utf8');
    if (!raw.trim()) return {};
    return JSON.parse(raw) as Record<string, StoredExchange>;
  }

  private writeAll(records: Record<string, StoredExchange>): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.${process.pid}.${randomUUID()}.tmp`;
    writeFileSync(tempPath, JSON.stringify(records, null, 2), 'utf8');
    renameSync(tempPath, this.filePath);
  }

  async get(id: string): Promise<StoredExchange | null> {
    return this.enqueue(() => {
      const all = this.readAll();
      return all[id] ? cloneExchange(all[id]) : null;
    });
  }

  async save(exchange: StoredExchange, expectedVersion: number): Promise<void> {
    return this.enqueue(() => {
      const all = this.readAll();
      const existing = Object.hasOwn(all, exchange.id) ? all[exchange.id] : undefined;
      assertVersionTransition(existing, exchange, expectedVersion);
      all[exchange.id] = cloneExchange(exchange);
      this.writeAll(all);
    });
  }

  async list(limit?: number): Promise<StoredExchange[]> {
    return this.enqueue(() => {
      const all = this.readAll();
      const sorted = Object.values(all)
        .map(cloneExchange)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return typeof limit === 'number' && limit > 0 ? sorted.slice(0, limit) : sorted;
    });
  }

  async delete(id: string, expectedVersion?: number): Promise<boolean> {
    return this.enqueue(() => {
      const all = this.readAll();
      if (!Object.hasOwn(all, id)) return false;
      const existing = all[id];
      if (expectedVersion !== undefined && existing.version !== expectedVersion) {
        throw new ConcurrencyError(
          `Delete conflict: expected ${expectedVersion}, found ${existing.version}.`
        );
      }
      delete all[id];
      this.writeAll(all);
      return true;
    });
  }
}
