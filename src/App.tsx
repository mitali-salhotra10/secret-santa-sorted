import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  apiClient,
  type BenchmarkComparisonReport,
  type ExchangeSummaryView,
  type ExchangeView,
  type ParticipantAssignmentView,
  type RepairOutcomeView
} from './client/api';
import { CircularNavbar, type NavSectionId } from './components/CircularNavbar';
import { CustomCursor } from './components/CustomCursor';
import { ExchangeHUD } from './components/ExchangeHUD';
import { FestiveParade } from './components/FestiveParade';
import { GiftEntryPortal } from './components/GiftEntryPortal';
import { GiftReveal } from './components/GiftReveal';
import { InteractiveGiftCard } from './components/InteractiveGiftCard';
import { NameShuffle } from './components/NameShuffle';
import { RepairAnimation } from './components/RepairAnimation';
import { ScrollReveal } from './components/ScrollReveal';
import { Snowfall } from './components/Snowfall';
import './styles/tokens.css';
import './style.css';

type Tab = 'organizer' | 'participant' | 'benchmarks';

export function App() {
  const portalTopRef = useRef<HTMLDivElement | null>(null);
  const storyRef = useRef<HTMLElement | null>(null);
  const workspaceRef = useRef<HTMLElement | null>(null);
  const openRequestSeqRef = useRef(0);
  const activeExchangeIdRef = useRef<string | null>(null);

  const [activeSection, setActiveSection] = useState<NavSectionId>('portal');
  const [activeTab, setActiveTab] = useState<Tab>('organizer');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Exchange list & active exchange
  const [exchanges, setExchanges] = useState<ExchangeSummaryView[]>([]);
  const [exchange, setExchange] = useState<ExchangeView | null>(null);
  const [organizerToken, setOrganizerToken] = useState('');
  const [organizerTokensById, setOrganizerTokensById] = useState<Record<string, string>>({});
  const [issuedTokens, setIssuedTokens] = useState<Record<string, string>>({});

  // Create & reopen exchange forms
  const [newName, setNewName] = useState('');
  const [newDetails, setNewDetails] = useState('');
  const [reopenExchangeId, setReopenExchangeId] = useState('');
  const [reopenOrganizerToken, setReopenOrganizerToken] = useState('');
  const [reopenBusy, setReopenBusy] = useState(false);

  // Participant & exclusion forms
  const [participantName, setParticipantName] = useState('');
  const [exclGiver, setExclGiver] = useState('');
  const [exclRecipient, setExclRecipient] = useState('');
  const [exclMutual, setExclMutual] = useState(true);
  const [drawSamples, setDrawSamples] = useState(200);
  const [repairOutcome, setRepairOutcome] = useState<RepairOutcomeView | null>(null);

  // Participant private assignment view (held in memory only, never persisted in browser storage)
  const [lookupExchangeId, setLookupExchangeId] = useState('');
  const [participantToken, setParticipantToken] = useState('');
  const [assignmentView, setAssignmentView] = useState<ParticipantAssignmentView | null>(null);
  const [lockBusy, setLockBusy] = useState(false);

  // Benchmarks
  const [benchmarkReport, setBenchmarkReport] = useState<BenchmarkComparisonReport | null>(null);
  const [benchmarkSource, setBenchmarkSource] = useState<string>('');
  const [benchmarkLoading, setBenchmarkLoading] = useState(false);
  const [benchTrials, setBenchTrials] = useState(200);
  const [benchParticipants, setBenchParticipants] = useState(12);
  const [benchSamples, setBenchSamples] = useState(200);
  const [benchLocked, setBenchLocked] = useState(0.4);
  const [benchCouples, setBenchCouples] = useState(3);

  function syncSessionSummary(updated: ExchangeView) {
    const summary: ExchangeSummaryView = {
      id: updated.id,
      version: updated.version,
      name: updated.name,
      details: updated.details,
      status: updated.status,
      participantCount: updated.participants.length,
      activeParticipantCount: updated.participants.filter(p => p.status === 'active').length,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt
    };
    setExchanges(prev => [summary, ...prev.filter(item => item.id !== updated.id)]);
  }

  async function loadLatestBenchmark() {
    setBenchmarkLoading(true);
    try {
      const res = await apiClient.getLatestBenchmark();
      setBenchmarkReport(res.report);
      setBenchmarkSource(res.source);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load benchmark numbers.');
    } finally {
      setBenchmarkLoading(false);
    }
  }

  useEffect(() => {
    void loadLatestBenchmark();
  }, []);

  function clearMessages() {
    setError(null);
    setNotice(null);
  }

  function handleNavigate(section: NavSectionId) {
    setActiveSection(section);
    if (section === 'portal') {
      portalTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (section === 'story') {
      storyRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      return;
    }
    setActiveTab(section);
    workspaceRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  function formatRequestError(err: unknown, fallback: string): string {
    if (err instanceof TypeError) {
      return 'Could not reach the server. Check your connection and try again.';
    }
    if (err instanceof Error && err.message.trim().length > 0) {
      return err.message;
    }
    return fallback;
  }

  function handleOrganizerTokenChange(nextToken: string) {
    setOrganizerToken(nextToken);
    if (exchange) {
      const activeId = exchange.id;
      setOrganizerTokensById(prev => ({ ...prev, [activeId]: nextToken }));
    }
  }

  function restoreOrganizerExchange(opened: ExchangeView, token: string) {
    const isSwitchingExchange = activeExchangeIdRef.current !== opened.id;
    activeExchangeIdRef.current = opened.id;
    if (isSwitchingExchange) {
      setIssuedTokens({});
      setRepairOutcome(null);
      setParticipantToken('');
      setAssignmentView(null);
      setParticipantName('');
      setExclGiver('');
      setExclRecipient('');
    }
    setExchange(opened);
    setOrganizerToken(token);
    setOrganizerTokensById(prev => ({ ...prev, [opened.id]: token }));
    setLookupExchangeId(opened.id);
    syncSessionSummary(opened);
  }

  async function handleCreateExchange(e: FormEvent) {
    e.preventDefault();
    clearMessages();
    const reqSeq = ++openRequestSeqRef.current;
    try {
      const res = await apiClient.createExchange(newName, newDetails);
      if (reqSeq !== openRequestSeqRef.current) return;
      restoreOrganizerExchange(res.exchange, res.organizerToken);
      setNewName('');
      setNewDetails('');
      setNotice(`Created "${res.exchange.name}"! Add your friends below.`);
    } catch (err) {
      if (reqSeq !== openRequestSeqRef.current) return;
      setError(formatRequestError(err, 'Could not create exchange.'));
    }
  }

  async function handleSelectExchange(id: string) {
    clearMessages();
    const reqSeq = ++openRequestSeqRef.current;
    const tokenForSwap =
      exchange?.id === id ? organizerToken : (organizerTokensById[id] ?? organizerToken);
    try {
      const res = await apiClient.getExchange(id, tokenForSwap);
      if (reqSeq !== openRequestSeqRef.current) return;
      restoreOrganizerExchange(res.exchange, tokenForSwap);
    } catch (err) {
      if (reqSeq !== openRequestSeqRef.current) return;
      setError(formatRequestError(err, 'Could not load exchange.'));
    }
  }

  async function handleReopenExchange(e: FormEvent) {
    e.preventDefault();
    clearMessages();
    const trimmedId = reopenExchangeId.trim();
    const trimmedToken = reopenOrganizerToken.trim();
    if (!trimmedId || !trimmedToken) {
      setError('Enter both Exchange ID and Organizer Host Token.');
      return;
    }
    const reqSeq = ++openRequestSeqRef.current;
    setReopenBusy(true);
    try {
      const res = await apiClient.getExchange(trimmedId, trimmedToken);
      if (reqSeq !== openRequestSeqRef.current) return;
      restoreOrganizerExchange(res.exchange, trimmedToken);
      setReopenExchangeId('');
      setReopenOrganizerToken('');
      setNotice(`Opened "${res.exchange.name}".`);
    } catch (err) {
      if (reqSeq !== openRequestSeqRef.current) return;
      setError(formatRequestError(err, 'Could not reopen exchange.'));
    } finally {
      setReopenBusy(false);
    }
  }

  async function handleAddParticipant(e: FormEvent) {
    e.preventDefault();
    if (!exchange) return;
    clearMessages();
    try {
      const res = await apiClient.addParticipant(exchange.id, organizerToken, participantName);
      setExchange(res.exchange);
      setIssuedTokens(prev => ({ ...prev, [res.participant.id]: res.participantToken }));
      setParticipantName('');
      setNotice(`Added ${res.participant.name}! Their private gift token is ready.`);
      syncSessionSummary(res.exchange);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add friend.');
    }
  }

  async function handleRemoveParticipant(participantId: string) {
    if (!exchange) return;
    clearMessages();
    try {
      const res = await apiClient.removeParticipant(exchange.id, organizerToken, participantId);
      setExchange(res.exchange);
      setNotice('Removed from the list.');
      syncSessionSummary(res.exchange);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove friend.');
    }
  }

  async function handleAddExclusion(e: FormEvent) {
    e.preventDefault();
    if (!exchange) return;
    clearMessages();
    try {
      const res = await apiClient.addExclusion(
        exchange.id,
        organizerToken,
        exclGiver,
        exclRecipient,
        exclMutual
      );
      setExchange(res.exchange);
      setNotice('Blocked pair saved!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save blocked pair.');
    }
  }

  async function handleRemoveExclusion(giverId: string, recipientId: string) {
    if (!exchange) return;
    clearMessages();
    try {
      const res = await apiClient.removeExclusion(
        exchange.id,
        organizerToken,
        giverId,
        recipientId,
        false
      );
      setExchange(res.exchange);
      setNotice('Blocked pair removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove blocked pair.');
    }
  }

  async function handleGenerateDraw() {
    if (!exchange) return;
    clearMessages();
    const res = await apiClient.generateDraw(exchange.id, organizerToken, drawSamples);
    setExchange(res.exchange);
    setNotice('Names are drawn! Hand out the private tokens so everyone can unwrap their gift box.');
    syncSessionSummary(res.exchange);
  }

  async function handleActivate() {
    if (!exchange) return;
    clearMessages();
    try {
      const res = await apiClient.activateExchange(exchange.id, organizerToken);
      setExchange(res.exchange);
      setNotice('Swap is live — happy shopping!');
      syncSessionSummary(res.exchange);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark swap active.');
    }
  }

  async function handleComplete() {
    if (!exchange) return;
    clearMessages();
    try {
      const res = await apiClient.completeExchange(exchange.id, organizerToken);
      setExchange(res.exchange);
      setNotice('Party complete! Thanks for playing.');
      syncSessionSummary(res.exchange);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete exchange.');
    }
  }

  async function handleDropout(participantId: string) {
    if (!exchange) return;
    clearMessages();
    try {
      const res = await apiClient.processDropout(exchange.id, organizerToken, participantId);
      setExchange(res.exchange);
      setRepairOutcome(res.repairOutcome);
      setNotice(
        res.repairOutcome.success
          ? `All fixed! Only ${res.repairOutcome.changedGiversCount} person(s) needed a new match.`
          : `Could not fix cleanly: ${res.repairOutcome.reason ?? 'No valid match found.'}`
      );
      syncSessionSummary(res.exchange);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process dropout.');
    }
  }

  async function handleFetchAssignment(e?: FormEvent) {
    if (e) e.preventDefault();
    clearMessages();
    try {
      const res = await apiClient.getParticipantAssignment(lookupExchangeId, participantToken);
      setAssignmentView(res.assignment);
    } catch (err) {
      setAssignmentView(null);
      setError(err instanceof Error ? err.message : 'Could not find that gift box.');
    }
  }

  async function handleToggleLock(locked: boolean) {
    clearMessages();
    setLockBusy(true);
    try {
      const res = await apiClient.setGiftLock(lookupExchangeId, participantToken, locked);
      setAssignmentView(res.assignment);
      if (exchange && exchange.id === lookupExchangeId && organizerToken) {
        const refreshed = await apiClient.getExchange(exchange.id, organizerToken);
        setExchange(refreshed.exchange);
        syncSessionSummary(refreshed.exchange);
      }
      setNotice(locked ? 'Locked! Your match is safe even if someone drops out.' : 'Gift unlocked.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update gift lock.');
    } finally {
      setLockBusy(false);
    }
  }

  async function handleRunBenchmark(e: FormEvent) {
    e.preventDefault();
    clearMessages();
    setBenchmarkLoading(true);
    try {
      const res = await apiClient.runBenchmark({
        trials: benchTrials,
        participantCount: benchParticipants,
        repairReadySamples: benchSamples,
        lockedFraction: benchLocked,
        mutualExclusionPairs: benchCouples
      });
      setBenchmarkReport(res.report);
      setBenchmarkSource(res.source);
      setNotice(`Ran ${res.report.config.trials} practice drops in ${res.report.durationMs} ms!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Benchmark failed.');
    } finally {
      setBenchmarkLoading(false);
    }
  }

  const nameById = new Map((exchange?.participants ?? []).map(p => [p.id, p.name]));
  const canEditSetup = exchange?.status === 'draft' || exchange?.status === 'ready_for_draw';
  const canTriggerDropout =
    exchange?.status === 'draw_generated' ||
    exchange?.status === 'active' ||
    exchange?.status === 'repair_completed';

  return (
    <div className="site-root" ref={portalTopRef}>
      <Snowfall />
      <CustomCursor />
      <CircularNavbar activeSection={activeSection} onNavigate={handleNavigate} />

      {/* Scroll-into-the-Gift-Box Opening Portal */}
      <GiftEntryPortal
        onStartExchange={() => handleNavigate('organizer')}
        onOpenGiftBox={() => handleNavigate('participant')}
        onExploreHow={() => handleNavigate('story')}
      />

      {/* Overlapping Cream & Holly Rounded Landing Sheet */}
      <main className="landing-sheet">
        <FestiveParade />

        {/* Friendly Storytelling + Illustrative Repair Walkthrough */}
        <section id="story" ref={storyRef} className="story-band">
          <div className="band-inner">
            <ScrollReveal variant="fade-up">
              <div className="story-intro-row">
                <div className="story-heading-block">
                  <span className="stitched-eyebrow">How It Works (No Jargon!)</span>
                  <h2>
                    Someone dropped out?
                    <br />
                    <em>No need to restart the party.</em>
                  </h2>
                  <p>
                    Most Secret Santa websites panic when one friend cancels—forcing everyone to throw out gifts they already bought. We build a smarter circle from day one, so a dropout only changes 1 person whenever possible.
                  </p>
                </div>

                <div className="santa-breakout-callout" data-cursor="HO HO">
                  <img
                    src="/images/santa-breakout.webp"
                    alt="Santa bursting through red wrapping paper holding a gift"
                    width={170}
                    height={255}
                  />
                  <span>Santa&apos;s Promise: Already-bought gifts stay safe!</span>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal variant="scale-soft" delayMs={100}>
              <RepairAnimation mode="illustrative" />
            </ScrollReveal>
          </div>
        </section>

        {/* Interactive Host + Participant + Proof Workspace */}
        <section id="workspace" ref={workspaceRef} className="workspace-band">
          <div className="band-inner">
            <ScrollReveal variant="fade-up">
              <div className="workspace-header">
                <div>
                  <span className="stitched-eyebrow">Let&apos;s Play</span>
                  <h2>Your Gift Exchange Table</h2>
                </div>

                <div className="tab-bar" role="tablist" aria-label="Application views">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'organizer'}
                    className={activeTab === 'organizer' ? 'tab-btn is-active' : 'tab-btn'}
                    onClick={() => {
                      setActiveTab('organizer');
                      setActiveSection('organizer');
                    }}
                  >
                    🎄 Host a Swap
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'participant'}
                    className={activeTab === 'participant' ? 'tab-btn is-active' : 'tab-btn'}
                    onClick={() => {
                      setActiveTab('participant');
                      setActiveSection('participant');
                    }}
                  >
                    🎁 Open My Gift Box
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'benchmarks'}
                    className={activeTab === 'benchmarks' ? 'tab-btn is-active' : 'tab-btn'}
                    onClick={() => {
                      setActiveTab('benchmarks');
                      setActiveSection('benchmarks');
                    }}
                  >
                    🍪 Does It Work? (Proof)
                  </button>
                </div>
              </div>
            </ScrollReveal>

            {error && <div className="banner error" role="alert">{error}</div>}
            {notice && <div className="banner notice" role="status">{notice}</div>}

            {activeTab === 'organizer' && (
              <div className="workspace-grid">
                <aside className="craft-panel">
                  <h3>1. Start or Pick a Swap</h3>
                  <form onSubmit={handleCreateExchange} className="stack">
                    <label>
                      Party Name
                      <input
                        value={newName}
                        onChange={e => setNewName(e.target.value)}
                        placeholder="e.g. Cozy House Swap"
                        required
                      />
                    </label>
                    <label>
                      Budget or Note (optional)
                      <input
                        value={newDetails}
                        onChange={e => setNewDetails(e.target.value)}
                        placeholder="e.g. $20 max · Meet Dec 22"
                      />
                    </label>
                    <button type="submit" className="btn-stitched-red" data-cursor="CREATE">
                      Create New Swap
                    </button>
                  </form>

                  <h4 className="subhead">Open Existing Swap</h4>
                  <form onSubmit={handleReopenExchange} className="stack">
                    <label>
                      Exchange ID
                      <input
                        value={reopenExchangeId}
                        onChange={e => setReopenExchangeId(e.target.value)}
                        placeholder="Paste swap ID"
                        autoComplete="off"
                        required
                      />
                    </label>
                    <label>
                      Organizer Host Token
                      <input
                        type="password"
                        value={reopenOrganizerToken}
                        onChange={e => setReopenOrganizerToken(e.target.value)}
                        placeholder="Paste organizer host token"
                        autoComplete="off"
                        required
                      />
                    </label>
                    <button
                      type="submit"
                      className="btn-stitched-cream"
                      disabled={reopenBusy}
                    >
                      {reopenBusy ? 'Opening...' : 'Open Existing Swap'}
                    </button>
                  </form>

                  <h4 className="subhead">Saved Swaps</h4>
                  {exchanges.length === 0 ? (
                    <p className="muted small">No swaps started yet—make one above!</p>
                  ) : (
                    <ul className="plain-list">
                      {exchanges.map(item => (
                        <li key={item.id} className="exchange-list-item">
                          <div>
                            <strong>{item.name}</strong>{' '}
                            <span className="hud-chip">{item.status.replace(/_/g, ' ')}</span>
                            <div className="muted small">
                              {item.activeParticipantCount}/{item.participantCount} friends ·{' '}
                              <code>{item.id.slice(0, 8)}…</code>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn-stitched-cream"
                            onClick={() => void handleSelectExchange(item.id)}
                          >
                            Open
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </aside>

                <div className="craft-panel">
                  {!exchange ? (
                    <div className="empty-workspace">
                      <img
                        src="/images/gingerbread.webp"
                        alt=""
                        width={110}
                        height={143}
                        aria-hidden="true"
                      />
                      <h3>Pick or create a swap on the left!</h3>
                      <p className="muted">
                        Add your friends, set couples who shouldn&apos;t get each other, draw names, and test what happens if someone cancels.
                      </p>
                    </div>
                  ) : (
                    <div className="stack-lg">
                      <ExchangeHUD exchange={exchange} />

                      <div className="meta-box">
                        <div className="meta-row">
                          <span className="small">
                            Swap ID: <code>{exchange.id}</code>
                          </span>
                          {exchange.details && <span className="small muted">{exchange.details}</span>}
                        </div>
                        <label className="small">
                          Host Secret Key (needed to edit or draw)
                          <input
                            value={organizerToken}
                            onChange={e => handleOrganizerTokenChange(e.target.value)}
                            placeholder="Paste host token to manage"
                          />
                        </label>
                        <div className={exchange.rulesValid ? 'status-ok' : 'status-warn'}>
                          {exchange.rulesValid
                            ? 'Everything checks out — ready to draw names!'
                            : exchange.validationReason}
                        </div>
                      </div>

                      {/* Friends / Participants */}
                      <div>
                        <h3>Who&apos;s Playing? ({exchange.participants.length})</h3>
                        {canEditSetup && (
                          <form onSubmit={handleAddParticipant} className="inline-form" style={{ marginBottom: 14 }}>
                            <input
                              value={participantName}
                              onChange={e => setParticipantName(e.target.value)}
                              placeholder="Friend's name"
                              aria-label="Friend's name"
                              required
                            />
                            <button type="submit" className="btn-stitched-green">
                              + Add Friend
                            </button>
                          </form>
                        )}

                        <div className="garland-line" aria-hidden="true" />
                        <div className="participant-cards-grid">
                          {exchange.participants.map(p => (
                            <InteractiveGiftCard
                              key={p.id}
                              locked={p.giftLocked}
                              droppedOut={p.status === 'dropped_out'}
                            >
                              <div className="participant-card-top">
                                <div>
                                  <strong>{p.name}</strong>
                                  <div className="chip-row">
                                    <span className="hud-chip">
                                      {p.status === 'active' ? 'In' : 'Dropped Out'}
                                    </span>
                                    {p.giftLocked && <span className="hud-chip chip-gold">Gift Bought</span>}
                                  </div>
                                </div>
                                <div className="btn-group">
                                  {canEditSetup && (
                                    <button
                                      type="button"
                                      className="btn-stitched-cream"
                                      onClick={() => void handleRemoveParticipant(p.id)}
                                    >
                                      Remove
                                    </button>
                                  )}
                                  {canTriggerDropout && p.status === 'active' && (
                                    <button
                                      type="button"
                                      className="btn-danger"
                                      onClick={() => void handleDropout(p.id)}
                                    >
                                      Dropped Out
                                    </button>
                                  )}
                                </div>
                              </div>
                              {issuedTokens[p.id] && (
                                <div className="token-row small">
                                  <span className="muted">
                                    Key: <code>{issuedTokens[p.id]}</code>
                                  </span>
                                  <button
                                    type="button"
                                    className="link-btn"
                                    onClick={() => {
                                      setLookupExchangeId(exchange.id);
                                      setParticipantToken(issuedTokens[p.id]);
                                      setAssignmentView(null);
                                      setActiveTab('participant');
                                      setActiveSection('participant');
                                    }}
                                  >
                                    Open gift box →
                                  </button>
                                </div>
                              )}
                            </InteractiveGiftCard>
                          ))}
                        </div>
                      </div>

                      {/* Exclusions */}
                      <div>
                        <h3>Who Shouldn&apos;t Get Each Other? ({exchange.exclusions.length})</h3>
                        {canEditSetup && exchange.participants.length >= 2 && (
                          <form onSubmit={handleAddExclusion} className="inline-form" style={{ marginBottom: 10 }}>
                            <select value={exclGiver} onChange={e => setExclGiver(e.target.value)} aria-label="First friend" required>
                              <option value="">Pick friend...</option>
                              {exchange.participants.map(p => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                            </select>
                            <select value={exclRecipient} onChange={e => setExclRecipient(e.target.value)} aria-label="Blocked friend" required>
                              <option value="">Shouldn&apos;t get...</option>
                              {exchange.participants.map(p => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                            </select>
                            <label className="checkbox">
                              <input
                                type="checkbox"
                                checked={exclMutual}
                                onChange={e => setExclMutual(e.target.checked)}
                              />
                              Both ways
                            </label>
                            <button type="submit" className="btn-stitched-cream">Block Pair</button>
                          </form>
                        )}

                        {exchange.exclusions.length > 0 && (
                          <ul className="plain-list">
                            {exchange.exclusions.map(rule => (
                              <li key={`${rule.giverId}->${rule.recipientId}`} className="exchange-list-item">
                                <span>
                                  {nameById.get(rule.giverId) ?? rule.giverId} ↛{' '}
                                  {nameById.get(rule.recipientId) ?? rule.recipientId}
                                </span>
                                {canEditSetup && (
                                  <button
                                    type="button"
                                    className="btn-stitched-cream"
                                    onClick={() => void handleRemoveExclusion(rule.giverId, rule.recipientId)}
                                  >
                                    Remove
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {/* Draw Generation & Lifecycle */}
                      <div>
                        <h3>Draw Names &amp; Party Status</h3>
                        <NameShuffle
                          participants={exchange.participants}
                          samples={drawSamples}
                          onSamplesChange={setDrawSamples}
                          canDraw={exchange.status === 'ready_for_draw'}
                          drawMetadata={exchange.drawMetadata}
                          onExecuteDraw={handleGenerateDraw}
                        />

                        <div className="btn-group" style={{ marginTop: 12 }}>
                          {(exchange.status === 'draw_generated' || exchange.status === 'repair_completed') && (
                            <button type="button" className="btn-stitched-green" onClick={() => void handleActivate()}>
                              Start Shopping!
                            </button>
                          )}
                          {(exchange.status === 'draw_generated' ||
                            exchange.status === 'active' ||
                            exchange.status === 'repair_completed') && (
                            <button type="button" className="btn-stitched-cream" onClick={() => void handleComplete()}>
                              Finish Party
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Live Dropout Repair Outcome */}
                      {repairOutcome && (
                        <RepairAnimation
                          mode="outcome"
                          outcome={repairOutcome}
                          participants={exchange.participants}
                        />
                      )}

                      {/* Event Log */}
                      <div>
                        <h3>What Happened So Far</h3>
                        <ul className="event-log-list">
                          {[...exchange.events].reverse().map(evt => (
                            <li key={evt.id}>
                              <code>{new Date(evt.timestamp).toLocaleTimeString()}</code>{' '}
                              <span className="hud-chip">{evt.type.replace(/_/g, ' ')}</span>{' '}
                              <span>{evt.message}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'participant' && (
              <div className="craft-panel participant-panel">
                <div className="participant-lookup">
                  <span className="stitched-eyebrow">Shh! Secret Box</span>
                  <h3>Unwrap Who You&apos;re Buying For</h3>
                  <p className="muted">
                    Paste your Swap ID and private token below. Only you can see your match—and we never save secrets in your browser.
                  </p>

                  <form onSubmit={handleFetchAssignment} className="stack" style={{ maxWidth: 480 }}>
                    <label>
                      Swap ID
                      <input
                        value={lookupExchangeId}
                        onChange={e => setLookupExchangeId(e.target.value)}
                        placeholder="Swap ID"
                        required
                      />
                    </label>
                    <label>
                      Your Private Token
                      <input
                        value={participantToken}
                        onChange={e => setParticipantToken(e.target.value)}
                        placeholder="Paste your private token"
                        required
                      />
                    </label>
                    <button type="submit" className="btn-stitched-red" data-cursor="OPEN">
                      🎁 Find My Gift Box
                    </button>
                  </form>
                </div>

                {assignmentView && (
                  <GiftReveal
                    assignment={assignmentView}
                    onToggleLock={handleToggleLock}
                    lockBusy={lockBusy}
                  />
                )}
              </div>
            )}

            {activeTab === 'benchmarks' && (
              <div className="craft-panel">
                <div className="section-row">
                  <div>
                    <span className="stitched-eyebrow">Real Numbers</span>
                    <h3>Does Our Smart Draw Really Reduce Chaos?</h3>
                    <p className="muted">
                      Yes! We simulate hundreds of random dropouts under identical rules and locks to compare a normal random draw against our repair-ready draw.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleRunBenchmark} className="inline-form" style={{ margin: '16px 0' }}>
                  <label className="small">
                    Test Runs
                    <input type="number" min={1} max={1000} value={benchTrials} onChange={e => setBenchTrials(Number(e.target.value))} />
                  </label>
                  <label className="small">
                    Friends
                    <input type="number" min={3} max={30} value={benchParticipants} onChange={e => setBenchParticipants(Number(e.target.value))} />
                  </label>
                  <label className="small">
                    Draw Tries
                    <input type="number" min={1} max={500} value={benchSamples} onChange={e => setBenchSamples(Number(e.target.value))} />
                  </label>
                  <label className="small">
                    Bought %
                    <input type="number" min={0} max={1} step={0.1} value={benchLocked} onChange={e => setBenchLocked(Number(e.target.value))} />
                  </label>
                  <label className="small">
                    Couples
                    <input type="number" min={0} max={10} value={benchCouples} onChange={e => setBenchCouples(Number(e.target.value))} />
                  </label>
                  <button type="submit" className="btn-stitched-green" disabled={benchmarkLoading}>
                    {benchmarkLoading ? 'Testing...' : '🍪 Run Live Test'}
                  </button>
                </form>

                {benchmarkReport && (
                  <div className="stack-lg">
                    <div className="small muted">
                      Source: <strong>{benchmarkSource}</strong> · {benchmarkReport.config.trials} test runs ·{' '}
                      {benchmarkReport.config.participantCount} friends · {benchmarkReport.config.repairReadySamples} draw tries ·{' '}
                      {Math.round(benchmarkReport.config.lockedFraction * 100)}% gifts already bought ·{' '}
                      {benchmarkReport.durationMs} ms
                    </div>

                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>What We Measured</th>
                            <th>Normal Random Draw</th>
                            <th>Our Repair-Ready Draw</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>Total Dropouts Tested</td>
                            <td>{benchmarkReport.ordinary.trials}</td>
                            <td>{benchmarkReport.repairReady.trials}</td>
                          </tr>
                          <tr>
                            <td>Fixed Successfully</td>
                            <td>{benchmarkReport.ordinary.successfulRepairs}</td>
                            <td>{benchmarkReport.repairReady.successfulRepairs}</td>
                          </tr>
                          <tr>
                            <td>Fixed in Just 1 Change</td>
                            <td>{benchmarkReport.ordinary.oneChangeRepairs}</td>
                            <td>{benchmarkReport.repairReady.oneChangeRepairs}</td>
                          </tr>
                          <tr>
                            <td>Could Not Fix</td>
                            <td>{benchmarkReport.ordinary.failedRepairs}</td>
                            <td>{benchmarkReport.repairReady.failedRepairs}</td>
                          </tr>
                          <tr>
                            <td>Average People Changed</td>
                            <td>{benchmarkReport.ordinary.averageChanges.toFixed(4)}</td>
                            <td>{benchmarkReport.repairReady.averageChanges.toFixed(4)}</td>
                          </tr>
                          <tr>
                            <td>Worst-Case People Changed</td>
                            <td>{benchmarkReport.ordinary.worstCaseChanges}</td>
                            <td>{benchmarkReport.repairReady.worstCaseChanges}</td>
                          </tr>
                          <tr>
                            <td>Tricky Handovers Before Dropout</td>
                            <td>{benchmarkReport.ordinary.averageBlockedHandovers.toFixed(4)}</td>
                            <td>{benchmarkReport.repairReady.averageBlockedHandovers.toFixed(4)}</td>
                          </tr>
                          <tr>
                            <td>Change Breakdown</td>
                            <td><code>{JSON.stringify(benchmarkReport.ordinary.changeDistribution)}</code></td>
                            <td><code>{JSON.stringify(benchmarkReport.repairReady.changeDistribution)}</code></td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <div className="meta-box small">
                      <p><strong>Good to know:</strong> {benchmarkReport.notes.heuristicDisclosure}</p>
                      <p><strong>Privacy note:</strong> {benchmarkReport.notes.privacyTradeOff}</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        <footer className="holiday-footer">
          <div className="footer-inner">
            <span>🎄 SECRET SANTA, SORTED · CRAFTED FOR COZY HOLIDAY PARTIES</span>
            <span>NO REAL SECRETS EVER LEAVE THE SERVER</span>
          </div>
        </footer>
      </main>
    </div>
  );
}

export default App;
