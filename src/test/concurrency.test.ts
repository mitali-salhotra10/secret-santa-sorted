import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ConcurrencyError, ExchangeService } from '../server/service.ts';
import { FileExchangeStore, MemoryExchangeStore, type ExchangeStore } from '../server/store.ts';
import type { StoredExchange } from '../server/types.ts';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

/**
 * Store wrapper that injects an artificial delay between get() and save()
 * to deterministically force overlapping read-modify-write races.
 */
class DelayedReadStore implements ExchangeStore {
  private readonly inner: ExchangeStore;
  private readonly delayMs: number;

  constructor(inner: ExchangeStore, delayMs = 20) {
    this.inner = inner;
    this.delayMs = delayMs;
  }

  async get(id: string): Promise<StoredExchange | null> {
    const res = await this.inner.get(id);
    await new Promise(resolve => setTimeout(resolve, this.delayMs));
    return res;
  }

  save(exchange: StoredExchange, expectedVersion: number): Promise<void> {
    return this.inner.save(exchange, expectedVersion);
  }

  list(limit?: number): Promise<StoredExchange[]> {
    return this.inner.list(limit);
  }

  delete(id: string, expectedVersion?: number): Promise<boolean> {
    return this.inner.delete(id, expectedVersion);
  }
}

describe('Optimistic concurrency control & store serialization', () => {
  it('rejects stale version writes without overwriting the winning update in MemoryExchangeStore and FileExchangeStore', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'santa-occ-'));
    tempDirs.push(dir);

    for (const store of [new MemoryExchangeStore(), new FileExchangeStore(dir)]) {
      const service = new ExchangeService(store);
      const { exchange } = await service.createExchange({ name: 'OCC Test' });

      const v1a = (await store.get(exchange.id))!;
      const v1b = (await store.get(exchange.id))!;

      v1a.name = 'Winner Update';
      v1a.version = 2;
      await store.save(v1a, 1);

      v1b.name = 'Stale Overwrite Attempt';
      v1b.version = 2;
      await expect(store.save(v1b, 1)).rejects.toBeInstanceOf(ConcurrencyError);

      const persisted = (await store.get(exchange.id))!;
      expect(persisted.name).toBe('Winner Update');
      expect(persisted.version).toBe(2);
    }
  });

  it('prevents lost updates during two simultaneous participant additions', async () => {
    const backing = new MemoryExchangeStore();
    const racingStore = new DelayedReadStore(backing, 15);
    const service = new ExchangeService(racingStore);

    const { exchange, organizerToken } = await service.createExchange({ name: 'Race Participants' });

    const results = await Promise.allSettled([
      service.addParticipant(exchange.id, organizerToken, { name: 'Alice' }),
      service.addParticipant(exchange.id, organizerToken, { name: 'Bob' })
    ]);

    const fulfilled = results.filter(r => r.status === 'fulfilled');
    const rejected = results.filter(r => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConcurrencyError);

    const latest = (await backing.get(exchange.id))!;
    expect(latest.participants).toHaveLength(1);
    expect(latest.version).toBe(2);
  });

  it('preserves both updates on simultaneous gift locks via bounded retry', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'santa-lock-race-'));
    tempDirs.push(dir);

    const backing = new FileExchangeStore(dir);
    const racingStore = new DelayedReadStore(backing, 15);
    const service = new ExchangeService(racingStore);

    const { exchange, organizerToken } = await service.createExchange({ name: 'Lock Race' });
    const a = await service.addParticipant(exchange.id, organizerToken, { name: 'Alice' });
    const b = await service.addParticipant(exchange.id, organizerToken, { name: 'Bob' });
    await service.addParticipant(exchange.id, organizerToken, { name: 'Carol' });
    await service.generateDraw(exchange.id, organizerToken, { samples: 20 });

    const [resA, resB] = await Promise.all([
      service.setGiftLock(exchange.id, a.participantToken, true),
      service.setGiftLock(exchange.id, b.participantToken, true)
    ]);

    expect(resA.participant.giftLocked).toBe(true);
    expect(resB.participant.giftLocked).toBe(true);

    const latest = (await backing.get(exchange.id))!;
    expect(latest.participants.filter(p => p.giftLocked)).toHaveLength(2);
  });

  it('prevents duplicate dropout processing during simultaneous dropout requests', async () => {
    const backing = new MemoryExchangeStore();
    const racingStore = new DelayedReadStore(backing, 15);
    const service = new ExchangeService(racingStore);

    const { exchange, organizerToken } = await service.createExchange({ name: 'Dropout Race' });
    const p1 = await service.addParticipant(exchange.id, organizerToken, { name: 'Alice' });
    await service.addParticipant(exchange.id, organizerToken, { name: 'Bob' });
    await service.addParticipant(exchange.id, organizerToken, { name: 'Carol' });
    await service.addParticipant(exchange.id, organizerToken, { name: 'Dan' });
    await service.generateDraw(exchange.id, organizerToken, { samples: 30 });

    const results = await Promise.allSettled([
      service.processDropout(exchange.id, organizerToken, { participantId: p1.participant.id }),
      service.processDropout(exchange.id, organizerToken, { participantId: p1.participant.id })
    ]);

    const fulfilled = results.filter(r => r.status === 'fulfilled');
    const rejected = results.filter(r => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConcurrencyError);

    const persisted = (await backing.get(exchange.id))!;
    expect(persisted.events.filter(e => e.type === 'participant_dropped_out')).toHaveLength(1);
  });

  it('rejects conflicting concurrent exclusion updates safely', async () => {
    const backing = new MemoryExchangeStore();
    const racingStore = new DelayedReadStore(backing, 15);
    const service = new ExchangeService(racingStore);

    const { exchange, organizerToken } = await service.createExchange({ name: 'Excl Race' });
    const a = await service.addParticipant(exchange.id, organizerToken, { name: 'A' });
    const b = await service.addParticipant(exchange.id, organizerToken, { name: 'B' });
    const c = await service.addParticipant(exchange.id, organizerToken, { name: 'C' });

    const results = await Promise.allSettled([
      service.addExclusion(exchange.id, organizerToken, {
        giverId: a.participant.id,
        recipientId: b.participant.id
      }),
      service.addExclusion(exchange.id, organizerToken, {
        giverId: b.participant.id,
        recipientId: c.participant.id
      })
    ]);

    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(r => r.status === 'rejected')).toHaveLength(1);
    const persisted = (await backing.get(exchange.id))!;
    expect(persisted.exclusions).toHaveLength(1);
  });
});
