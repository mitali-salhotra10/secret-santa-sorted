import { describe, expect, it } from 'vitest';
import { AppError, ExchangeService } from '../server/service.ts';
import { MemoryExchangeStore } from '../server/store.ts';

describe('Exchange lifecycle, locks, and dropout repair integration', () => {
  it('runs the complete exchange lifecycle: draft -> ready -> draw -> active -> lock -> dropout -> repair -> completed', async () => {
    const store = new MemoryExchangeStore();
    const service = new ExchangeService(store);

    const { exchange: created, organizerToken } = await service.createExchange({
      name: 'Winter Hacks Team Swap',
      details: 'Homemade or $15 max'
    });
    expect(created.status).toBe('draft');
    expect(created.rulesValid).toBe(false);

    // Cannot draw while draft
    await expect(service.generateDraw(created.id, organizerToken)).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE'
    });

    const tokens: Record<string, string> = {};
    const ids: Record<string, string> = {};
    for (const name of ['Alice', 'Bob', 'Carol', 'Dan', 'Eve']) {
      const added = await service.addParticipant(created.id, organizerToken, { name });
      ids[name] = added.participant.id;
      tokens[name] = added.participantToken;
    }

    // Add mutual exclusion between Alice and Bob
    const afterExcl = await service.addExclusion(created.id, organizerToken, {
      giverId: ids.Alice,
      recipientId: ids.Bob,
      mutual: true
    });
    expect(afterExcl.status).toBe('ready_for_draw');
    expect(afterExcl.rulesValid).toBe(true);

    // Generate draw
    const drawn = await service.generateDraw(created.id, organizerToken, { samples: 100 });
    expect(drawn.status).toBe('draw_generated');
    expect(drawn.drawMetadata?.sampledValidDraws).toBe(100);

    // Cannot add participants or modify exclusions after draw generation
    await expect(
      service.addParticipant(created.id, organizerToken, { name: 'Frank' })
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE' });
    await expect(
      service.addExclusion(created.id, organizerToken, {
        giverId: ids.Carol,
        recipientId: ids.Dan
      })
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE' });

    // Activate exchange
    const active = await service.activateExchange(created.id, organizerToken);
    expect(active.status).toBe('active');

    // Inspect every participant's initial assignment
    const initialRecipientByName: Record<string, string> = {};
    for (const name of ['Alice', 'Bob', 'Carol', 'Dan', 'Eve']) {
      const view = await service.getParticipantAssignment(created.id, tokens[name]);
      expect(view.recipient).not.toBeNull();
      initialRecipientByName[name] = view.recipient!.name;
    }
    expect(initialRecipientByName.Alice).not.toBe('Bob');
    expect(initialRecipientByName.Bob).not.toBe('Alice');

    const carolSantaName = Object.keys(initialRecipientByName).find(
      name => initialRecipientByName[name] === 'Carol'
    )!;
    const otherGiverName = Object.keys(initialRecipientByName).find(
      name => name !== 'Carol' && name !== carolSantaName
    )!;

    const lockedSanta = await service.setGiftLock(created.id, tokens[carolSantaName], true);
    expect(lockedSanta.participant.giftLocked).toBe(true);

    const lockedOther = await service.setGiftLock(created.id, tokens[otherGiverName], true);
    expect(lockedOther.participant.giftLocked).toBe(true);

    // Carol drops out
    const dropoutResult = await service.processDropout(created.id, organizerToken, {
      participantId: ids.Carol
    });
    expect(dropoutResult.repairOutcome.success).toBe(true);
    expect(dropoutResult.exchange.status).toBe('repair_completed');
    expect(dropoutResult.repairOutcome.changedGiversCount).toBeGreaterThanOrEqual(1);
    expect(dropoutResult.repairOutcome.changedGiverNames).toContain(carolSantaName);
    expect(dropoutResult.repairOutcome.changedGiverNames).not.toContain(otherGiverName);

    const otherAfter = await service.getParticipantAssignment(created.id, tokens[otherGiverName]);
    expect(otherAfter.recipient!.name).toBe(initialRecipientByName[otherGiverName]);
    expect(otherAfter.participant.giftLocked).toBe(true);

    const santaAfter = await service.getParticipantAssignment(created.id, tokens[carolSantaName]);
    expect(santaAfter.recipient).not.toBeNull();
    expect(santaAfter.recipient!.name).not.toBe('Carol');
    expect(santaAfter.recipient!.name).not.toBe(carolSantaName);
    expect(santaAfter.participant.giftLocked).toBe(false);

    // Dropped-out participant now sees null recipient and cannot lock
    const carolAfter = await service.getParticipantAssignment(created.id, tokens.Carol);
    expect(carolAfter.recipient).toBeNull();
    await expect(service.setGiftLock(created.id, tokens.Carol, true)).rejects.toMatchObject({
      statusCode: 409,
      code: 'PARTICIPANT_DROPPED_OUT'
    });

    // Repeated dropout of Carol is blocked
    await expect(
      service.processDropout(created.id, organizerToken, { participantId: ids.Carol })
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'ALREADY_DROPPED_OUT'
    });

    // Complete exchange and verify further mutations are prevented
    const completed = await service.completeExchange(created.id, organizerToken);
    expect(completed.status).toBe('completed');
    await expect(
      service.processDropout(created.id, organizerToken, { participantId: ids.Alice })
    ).rejects.toBeInstanceOf(AppError);
    await expect(service.activateExchange(created.id, organizerToken)).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE'
    });
  });

  it('prevents draw generation when exclusions make matching impossible and recovers when removed', async () => {
    const store = new MemoryExchangeStore();
    const service = new ExchangeService(store);
    const { exchange, organizerToken } = await service.createExchange({ name: 'Tight Rules' });

    const ids: string[] = [];
    for (const name of ['A', 'B', 'C']) {
      const added = await service.addParticipant(exchange.id, organizerToken, { name });
      ids.push(added.participant.id);
    }

    await service.addExclusion(exchange.id, organizerToken, { giverId: ids[0], recipientId: ids[1] });
    const blocked = await service.addExclusion(exchange.id, organizerToken, {
      giverId: ids[0],
      recipientId: ids[2]
    });
    expect(blocked.rulesValid).toBe(false);
    expect(blocked.status).toBe('draft');

    await expect(service.generateDraw(exchange.id, organizerToken)).rejects.toMatchObject({
      statusCode: 409
    });

    const unblocked = await service.removeExclusion(exchange.id, organizerToken, {
      giverId: ids[0],
      recipientId: ids[2]
    });
    expect(unblocked.rulesValid).toBe(true);
    expect(unblocked.status).toBe('ready_for_draw');
  });

  it('handles repair_failed safely without corrupting assignments and supports deliberate organizer recovery', async () => {
    const store = new MemoryExchangeStore();
    const service = new ExchangeService(store);
    const { exchange, organizerToken } = await service.createExchange({ name: 'Deadlock Test' });

    const ids: Record<string, string> = {};
    const tokens: Record<string, string> = {};
    for (const name of ['A', 'B', 'C', 'D']) {
      const added = await service.addParticipant(exchange.id, organizerToken, { name });
      ids[name] = added.participant.id;
      tokens[name] = added.participantToken;
    }

    // Force a single valid 4-cycle A->B->C->D->A by restricting every participant
    await service.addExclusion(exchange.id, organizerToken, { giverId: ids.A, recipientId: ids.C });
    await service.addExclusion(exchange.id, organizerToken, { giverId: ids.A, recipientId: ids.D });
    await service.addExclusion(exchange.id, organizerToken, { giverId: ids.B, recipientId: ids.A });
    await service.addExclusion(exchange.id, organizerToken, { giverId: ids.B, recipientId: ids.D });
    await service.addExclusion(exchange.id, organizerToken, { giverId: ids.C, recipientId: ids.A });
    await service.addExclusion(exchange.id, organizerToken, { giverId: ids.C, recipientId: ids.B });
    await service.addExclusion(exchange.id, organizerToken, { giverId: ids.D, recipientId: ids.B });
    await service.addExclusion(exchange.id, organizerToken, { giverId: ids.D, recipientId: ids.C });

    await service.generateDraw(exchange.id, organizerToken, { samples: 20 });

    const storedBefore = await store.get(exchange.id);
    const outcome = await service.processDropout(exchange.id, organizerToken, {
      participantId: ids.B
    });
    expect(outcome.repairOutcome.success).toBe(false);
    expect(outcome.exchange.status).toBe('repair_failed');

    const storedAfter = await store.get(exchange.id);
    expect(storedAfter!.assignments).toEqual(storedBefore!.assignments);

    // Normal mutations are blocked in repair_failed
    await expect(
      service.processDropout(exchange.id, organizerToken, { participantId: ids.A })
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE' });
    await expect(service.setGiftLock(exchange.id, tokens.A, true)).rejects.toMatchObject({
      statusCode: 409,
      code: 'INVALID_STATE'
    });

    // Deliberate organizer recovery resets to setup with remaining 3 active participants
    const recovered = await service.recoverFromRepairFailure(exchange.id, organizerToken);
    expect(recovered.hasAssignments).toBe(false);
    expect(recovered.events.some(e => e.type === 'exchange_recovered')).toBe(true);
    expect(recovered.participants.find(p => p.id === ids.B)?.status).toBe('dropped_out');
  });
});
