import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { StoredExchange } from './types.ts';

export interface ExchangeStore {
  get(id: string): Promise<StoredExchange | null>;
  save(exchange: StoredExchange): Promise<void>;
  list(): Promise<StoredExchange[]>;
  delete(id: string): Promise<boolean>;
}

function cloneExchange(exchange: StoredExchange): StoredExchange {
  return structuredClone(exchange);
}

export class MemoryExchangeStore implements ExchangeStore {
  private readonly records = new Map<string, StoredExchange>();

  async get(id: string): Promise<StoredExchange | null> {
    const found = this.records.get(id);
    return found ? cloneExchange(found) : null;
  }

  async save(exchange: StoredExchange): Promise<void> {
    this.records.set(exchange.id, cloneExchange(exchange));
  }

  async list(): Promise<StoredExchange[]> {
    return [...this.records.values()]
      .map(cloneExchange)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async delete(id: string): Promise<boolean> {
    return this.records.delete(id);
  }
}

export class FileExchangeStore implements ExchangeStore {
  private readonly filePath: string;

  constructor(dataDir = process.env.DATA_DIR || resolve(process.cwd(), '.data')) {
    this.filePath = resolve(dataDir, 'exchanges.json');
  }

  private readAll(): Record<string, StoredExchange> {
    if (!existsSync(this.filePath)) return {};
    const raw = readFileSync(this.filePath, 'utf8');
    if (!raw.trim()) return {};
    return JSON.parse(raw) as Record<string, StoredExchange>;
  }

  private writeAll(records: Record<string, StoredExchange>): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    writeFileSync(tempPath, JSON.stringify(records, null, 2), 'utf8');
    renameSync(tempPath, this.filePath);
  }

  async get(id: string): Promise<StoredExchange | null> {
    const all = this.readAll();
    return all[id] ? cloneExchange(all[id]) : null;
  }

  async save(exchange: StoredExchange): Promise<void> {
    const all = this.readAll();
    all[exchange.id] = cloneExchange(exchange);
    this.writeAll(all);
  }

  async list(): Promise<StoredExchange[]> {
    const all = this.readAll();
    return Object.values(all)
      .map(cloneExchange)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async delete(id: string): Promise<boolean> {
    const all = this.readAll();
    if (!Object.hasOwn(all, id)) return false;
    delete all[id];
    this.writeAll(all);
    return true;
  }
}
