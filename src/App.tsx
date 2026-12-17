import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  apiClient,
  type BenchmarkComparisonReport,
  type ExchangeSummaryView,
  type ExchangeView,
  type ParticipantAssignmentView,
  type RepairOutcomeView
} from './client/api';
import { CinematicHero } from './components/CinematicHero';
import { ExchangeHUD } from './components/ExchangeHUD';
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
  const workspaceRef = useRef<HTMLElement | null>(null);
  const howItWorksRef = useRef<HTMLElement | null>(null);

  const [activeTab, setActiveTab] = useState<Tab>('organizer');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Exchange list & active exchange
  const [exchanges, setExchanges] = useState<ExchangeSummaryView[]>([]);
  const [exchange, setExchange] = useState<ExchangeView | null>(null);
  const [organizerToken, setOrganizerToken] = useState('');
  const [issuedTokens, setIssuedTokens] = useState<Record<string, string>>({});

  // Create exchange form
  const [newName, setNewName] = useState('');
  const [newDetails, setNewDetails] = useState('');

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

  async function refreshExchanges() {
    try {
      const res = await apiClient.listExchanges();
      setExchanges(res.exchanges);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load exchanges.');
    }
  }

  async function loadLatestBenchmark() {
    setBenchmarkLoading(true);
    try {
      const res = await apiClient.getLatestBenchmark();
      setBenchmarkReport(res.report);
      setBenchmarkSource(res.source);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load benchmark report.');
    } finally {
      setBenchmarkLoading(false);
    }
  }

  useEffect(() => {
    void refreshExchanges();
    void loadLatestBenchmark();
  }, []);

  function clearMessages() {
    setError(null);
    setNotice(null);
  }

  function scrollToSection(ref: { current: HTMLElement | null }, tab?: Tab) {
    if (tab) setActiveTab(tab);
    ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  async function handleCreateExchange(e: FormEvent) {
    e.preventDefault();
    clearMessages();
    try {
      const res = await apiClient.createExchange(newName, newDetails);
      setExchange(res.exchange);
      setOrganizerToken(res.organizerToken);
      setLookupExchangeId(res.exchange.id);
      setIssuedTokens({});
      setRepairOutcome(null);
      setNewName('');
      setNewDetails('');
      setNotice(`Created exchange "${res.exchange.name}". Organizer token is active for this session.`);
      await refreshExchanges();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create exchange.');
    }
  }

  async function handleSelectExchange(id: string) {
    clearMessages();
    try {
      const res = await apiClient.getExchange(id);
      setExchange(res.exchange);
      setLookupExchangeId(res.exchange.id);
      setRepairOutcome(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load exchange.');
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
      setNotice(`Added ${res.participant.name} and generated their private access token.`);
      await refreshExchanges();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add participant.');
    }
  }

  async function handleRemoveParticipant(participantId: string) {
    if (!exchange) return;
    clearMessages();
    try {
      const res = await apiClient.removeParticipant(exchange.id, organizerToken, participantId);
      setExchange(res.exchange);
      setNotice('Participant removed.');
      await refreshExchanges();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove participant.');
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
      setNotice('Exclusion rule added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add exclusion.');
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
      setNotice('Exclusion rule removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove exclusion.');
    }
  }

  async function handleGenerateDraw() {
    if (!exchange) return;
    clearMessages();
    const res = await apiClient.generateDraw(exchange.id, organizerToken, drawSamples);
    setExchange(res.exchange);
    setNotice('Repair-ready draw generated.');
    await refreshExchanges();
  }

  async function handleActivate() {
    if (!exchange) return;
    clearMessages();
    try {
      const res = await apiClient.activateExchange(exchange.id, organizerToken);
      setExchange(res.exchange);
      setNotice('Exchange activated.');
      await refreshExchanges();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not activate exchange.');
    }
  }

  async function handleComplete() {
    if (!exchange) return;
    clearMessages();
    try {
      const res = await apiClient.completeExchange(exchange.id, organizerToken);
      setExchange(res.exchange);
      setNotice('Exchange marked completed.');
      await refreshExchanges();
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
          ? `Dropout repaired with ${res.repairOutcome.changedGiversCount} changed giver(s).`
          : `Repair failed: ${res.repairOutcome.reason ?? 'No valid repair.'}`
      );
      await refreshExchanges();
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
      setError(err instanceof Error ? err.message : 'Could not load assignment.');
    }
  }

  async function handleToggleLock(locked: boolean) {
    clearMessages();
    setLockBusy(true);
    try {
      const res = await apiClient.setGiftLock(lookupExchangeId, participantToken, locked);
      setAssignmentView(res.assignment);
      if (exchange && exchange.id === lookupExchangeId) {
        const refreshed = await apiClient.getExchange(exchange.id);
        setExchange(refreshed.exchange);
      }
      setNotice(locked ? 'Gift marked as purchased (locked).' : 'Gift lock removed.');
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
      setNotice(`Completed ${res.report.config.trials}-trial benchmark in ${res.report.durationMs} ms.`);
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
    <div className="site-root">
      <Snowfall />

      <header className="editorial-topbar">
        <div className="topbar-inner">
          <div className="brand-lockup">
            <span className="brand-crest" aria-hidden="true">SS</span>
            <span className="brand-name">SECRET SANTA, SORTED</span>
          </div>
          <nav className="topbar-nav" aria-label="Page sections">
            <a href="#how-it-works" onClick={e => { e.preventDefault(); scrollToSection(howItWorksRef); }}>
              How Repair Works
            </a>
            <a href="#workspace" onClick={e => { e.preventDefault(); scrollToSection(workspaceRef, 'organizer'); }}>
              Workspace
            </a>
            <a href="#workspace" onClick={e => { e.preventDefault(); scrollToSection(workspaceRef, 'participant'); }}>
              Gift Box
            </a>
            <a href="#workspace" onClick={e => { e.preventDefault(); scrollToSection(workspaceRef, 'benchmarks'); }}>
              Benchmarks
            </a>
          </nav>
          <span className="mono-label season-tag">WINTER EXCHANGE · 2026</span>
        </div>
      </header>

      <CinematicHero
        onStartExchange={() => scrollToSection(workspaceRef, 'organizer')}
        onExploreHow={() => scrollToSection(howItWorksRef)}
      />

      <main className="main-flow">
        {/* Scroll Storytelling & Illustrative Repair Section */}
        <section id="how-it-works" ref={howItWorksRef} className="story-section">
          <ScrollReveal variant="fade-up">
            <div className="section-intro">
              <span className="mono-label">Why Repair-Ready Matters</span>
              <h2>
                Plans change.
                <br />
                <em>Your exchange adapts without chaos.</em>
              </h2>
              <p>
                Ordinary random draws often create brittle mutual pairs or exclusion traps. When a participant drops out, everyone else can be forced to reshuffle—even after gifts are already wrapped.
              </p>
            </div>
          </ScrollReveal>

          <div className="story-pillars">
            <ScrollReveal variant="fade-up" delayMs={80}>
              <article className="pillar-card">
                <span className="mono-label">01 · Sampling Heuristic</span>
                <h3>Repair-Ready Initial Draw</h3>
                <p>
                  We sample 200 valid draws on the server and pick randomly among candidates with the fewest blocked direct handovers.
                </p>
              </article>
            </ScrollReveal>
            <ScrollReveal variant="fade-up" delayMs={160}>
              <article className="pillar-card">
                <span className="mono-label">02 · Shortest Augmenting Path</span>
                <h3>Minimum-Disruption Repair</h3>
                <p>
                  When someone drops out, BFS finds the shortest reassignment path while keeping every other locked gift untouched.
                </p>
              </article>
            </ScrollReveal>
            <ScrollReveal variant="fade-up" delayMs={240}>
              <article className="pillar-card">
                <span className="mono-label">03 · Zero-Leak Privacy</span>
                <h3>Private Tokens &amp; Locks</h3>
                <p>
                  Secret pairings stay strictly on the server. Each guest unlocks only their own recipient box with a private token.
                </p>
              </article>
            </ScrollReveal>
          </div>

          <ScrollReveal variant="scale-soft" delayMs={120}>
            <RepairAnimation mode="illustrative" />
          </ScrollReveal>
        </section>

        {/* Functional Product Workspace */}
        <section id="workspace" ref={workspaceRef} className="workspace-section">
          <ScrollReveal variant="fade-up">
            <div className="workspace-header">
              <div>
                <span className="mono-label">Live Application</span>
                <h2>Exchange &amp; Gift Console</h2>
              </div>
              <div className="tab-bar" role="tablist" aria-label="Application views">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'organizer'}
                  className={activeTab === 'organizer' ? 'tab-btn is-active' : 'tab-btn'}
                  onClick={() => setActiveTab('organizer')}
                >
                  Organizer Console
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'participant'}
                  className={activeTab === 'participant' ? 'tab-btn is-active' : 'tab-btn'}
                  onClick={() => setActiveTab('participant')}
                >
                  Participant Gift Box
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'benchmarks'}
                  className={activeTab === 'benchmarks' ? 'tab-btn is-active' : 'tab-btn'}
                  onClick={() => setActiveTab('benchmarks')}
                >
                  Benchmarks
                </button>
              </div>
            </div>
          </ScrollReveal>

          {error && <div className="banner error" role="alert">{error}</div>}
          {notice && <div className="banner notice" role="status">{notice}</div>}

          {activeTab === 'organizer' && (
            <div className="workspace-grid">
              <aside className="panel">
                <h3>1. Create or Open Exchange</h3>
                <form onSubmit={handleCreateExchange} className="stack">
                  <label>
                    Exchange Name
                    <input
                      value={newName}
                      onChange={e => setNewName(e.target.value)}
                      placeholder="e.g. Winter Hearth Gift Swap"
                      required
                    />
                  </label>
                  <label>
                    Details (optional)
                    <input
                      value={newDetails}
                      onChange={e => setNewDetails(e.target.value)}
                      placeholder="e.g. $25 budget · Dec 22"
                    />
                  </label>
                  <button type="submit" className="btn-primary">Create Exchange</button>
                </form>

                <h4 className="subhead">Saved Exchanges</h4>
                {exchanges.length === 0 ? (
                  <p className="muted small">No exchanges created yet.</p>
                ) : (
                  <ul className="plain-list">
                    {exchanges.map(item => (
                      <li key={item.id} className="exchange-list-item">
                        <div>
                          <strong>{item.name}</strong>{' '}
                          <span className="hud-chip">{item.status.replace(/_/g, ' ')}</span>
                          <div className="muted small">
                            {item.activeParticipantCount}/{item.participantCount} active ·{' '}
                            <code>{item.id.slice(0, 8)}…</code>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => void handleSelectExchange(item.id)}
                        >
                          Open
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </aside>

              <div className="panel">
                {!exchange ? (
                  <div className="empty-workspace">
                    <span className="mono-label">Ready When You Are</span>
                    <h3>Create or select an exchange to begin</h3>
                    <p className="muted">
                      Add participants, configure household exclusions, generate a repair-ready draw, and test dropout repairs live.
                    </p>
                  </div>
                ) : (
                  <div className="stack-lg">
                    <ExchangeHUD exchange={exchange} />

                    <div className="meta-box">
                      <div className="meta-row">
                        <span className="small">
                          Exchange ID: <code>{exchange.id}</code>
                        </span>
                        {exchange.details && <span className="small muted">{exchange.details}</span>}
                      </div>
                      <label className="small">
                        Organizer Token
                        <input
                          value={organizerToken}
                          onChange={e => setOrganizerToken(e.target.value)}
                          placeholder="Paste organizer token to manage"
                        />
                      </label>
                      <div className={exchange.rulesValid ? 'status-ok' : 'status-warn'}>
                        {exchange.rulesValid
                          ? 'Exact bipartite check passed: rules admit a valid Secret Santa matching.'
                          : exchange.validationReason}
                      </div>
                    </div>

                    {/* Participants */}
                    <div>
                      <div className="section-row">
                        <h3>Participants ({exchange.participants.length})</h3>
                      </div>

                      {canEditSetup && (
                        <form onSubmit={handleAddParticipant} className="inline-form" style={{ marginBottom: 12 }}>
                          <input
                            value={participantName}
                            onChange={e => setParticipantName(e.target.value)}
                            placeholder="Participant name"
                            aria-label="Participant name"
                            required
                          />
                          <button type="submit" className="btn-primary">Add Participant</button>
                        </form>
                      )}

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
                                  <span className="hud-chip">{p.status.replace(/_/g, ' ')}</span>
                                  {p.giftLocked && <span className="hud-chip chip-gold">Gift Locked</span>}
                                </div>
                              </div>
                              <div className="btn-group">
                                {canEditSetup && (
                                  <button
                                    type="button"
                                    className="btn-secondary"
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
                                    Trigger Dropout
                                  </button>
                                )}
                              </div>
                            </div>
                            {issuedTokens[p.id] && (
                              <div className="token-row small">
                                <span className="muted">
                                  Token: <code>{issuedTokens[p.id]}</code>
                                </span>
                                <button
                                  type="button"
                                  className="link-btn"
                                  onClick={() => {
                                    setLookupExchangeId(exchange.id);
                                    setParticipantToken(issuedTokens[p.id]);
                                    setAssignmentView(null);
                                    setActiveTab('participant');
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
                      <h3>Exclusions ({exchange.exclusions.length})</h3>
                      {canEditSetup && exchange.participants.length >= 2 && (
                        <form onSubmit={handleAddExclusion} className="inline-form" style={{ marginBottom: 10 }}>
                          <select value={exclGiver} onChange={e => setExclGiver(e.target.value)} aria-label="Exclusion giver" required>
                            <option value="">Giver...</option>
                            {exchange.participants.map(p => (
                              <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                          </select>
                          <select value={exclRecipient} onChange={e => setExclRecipient(e.target.value)} aria-label="Exclusion recipient" required>
                            <option value="">Cannot gift to...</option>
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
                            Mutual
                          </label>
                          <button type="submit" className="btn-secondary">Add Exclusion</button>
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
                                  className="btn-secondary"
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

                    {/* Draw Generation & Lifecycle Controls */}
                    <div>
                      <h3>Draw &amp; Lifecycle</h3>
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
                          <button type="button" className="btn-pine" onClick={() => void handleActivate()}>
                            Mark Exchange Active
                          </button>
                        )}
                        {(exchange.status === 'draw_generated' ||
                          exchange.status === 'active' ||
                          exchange.status === 'repair_completed') && (
                          <button type="button" className="btn-secondary" onClick={() => void handleComplete()}>
                            Complete Exchange
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Live Repair Outcome Diagram */}
                    {repairOutcome && (
                      <RepairAnimation
                        mode="outcome"
                        outcome={repairOutcome}
                        participants={exchange.participants}
                      />
                    )}

                    {/* Event History */}
                    <div>
                      <h3>Event Log</h3>
                      <ul className="event-log-list">
                        {[...exchange.events].reverse().map(evt => (
                          <li key={evt.id}>
                            <code>{new Date(evt.timestamp).toLocaleTimeString()}</code>{' '}
                            <span className="hud-chip">{evt.type}</span>{' '}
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
            <div className="panel participant-panel">
              <div className="participant-lookup">
                <span className="mono-label">Zero-Leak Assignment Lookup</span>
                <h3>Open Your Private Gift Box</h3>
                <p className="muted">
                  Assignments are retrieved on demand with your private participant token and kept only in memory—never saved in browser storage or URLs.
                </p>

                <form onSubmit={handleFetchAssignment} className="stack" style={{ maxWidth: 480 }}>
                  <label>
                    Exchange ID
                    <input
                      value={lookupExchangeId}
                      onChange={e => setLookupExchangeId(e.target.value)}
                      placeholder="Exchange UUID"
                      required
                    />
                  </label>
                  <label>
                    Participant Access Token
                    <input
                      value={participantToken}
                      onChange={e => setParticipantToken(e.target.value)}
                      placeholder="Paste participant access token"
                      required
                    />
                  </label>
                  <button type="submit" className="btn-primary">Fetch My Gift Box</button>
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
            <div className="panel">
              <div className="section-row">
                <div>
                  <span className="mono-label">Empirical Evidence</span>
                  <h3>Ordinary vs. Repair-Ready Benchmark</h3>
                </div>
              </div>

              <form onSubmit={handleRunBenchmark} className="inline-form" style={{ marginBottom: 16 }}>
                <label className="small">
                  Trials
                  <input type="number" min={1} max={1000} value={benchTrials} onChange={e => setBenchTrials(Number(e.target.value))} />
                </label>
                <label className="small">
                  Participants
                  <input type="number" min={3} max={30} value={benchParticipants} onChange={e => setBenchParticipants(Number(e.target.value))} />
                </label>
                <label className="small">
                  Samples
                  <input type="number" min={1} max={500} value={benchSamples} onChange={e => setBenchSamples(Number(e.target.value))} />
                </label>
                <label className="small">
                  Locked Fraction
                  <input type="number" min={0} max={1} step={0.1} value={benchLocked} onChange={e => setBenchLocked(Number(e.target.value))} />
                </label>
                <label className="small">
                  Exclusion Pairs
                  <input type="number" min={0} max={10} value={benchCouples} onChange={e => setBenchCouples(Number(e.target.value))} />
                </label>
                <button type="submit" className="btn-primary" disabled={benchmarkLoading}>
                  {benchmarkLoading ? 'Running...' : 'Run Live Benchmark'}
                </button>
              </form>

              {benchmarkReport && (
                <div className="stack-lg">
                  <div className="small muted">
                    Source: <strong>{benchmarkSource}</strong> · Node {benchmarkReport.environment.nodeVersion} ·{' '}
                    {benchmarkReport.config.trials} trials · {benchmarkReport.config.participantCount} participants ·{' '}
                    {benchmarkReport.config.repairReadySamples} samples ·{' '}
                    {Math.round(benchmarkReport.config.lockedFraction * 100)}% locked ·{' '}
                    {benchmarkReport.config.mutualExclusionPairs} exclusion pairs · {benchmarkReport.durationMs} ms
                  </div>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Metric</th>
                          <th>Ordinary Valid Draw</th>
                          <th>Repair-Ready Sampled Draw</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>Total Trials</td>
                          <td>{benchmarkReport.ordinary.trials}</td>
                          <td>{benchmarkReport.repairReady.trials}</td>
                        </tr>
                        <tr>
                          <td>Successful Repairs</td>
                          <td>{benchmarkReport.ordinary.successfulRepairs}</td>
                          <td>{benchmarkReport.repairReady.successfulRepairs}</td>
                        </tr>
                        <tr>
                          <td>One-Change Repairs</td>
                          <td>{benchmarkReport.ordinary.oneChangeRepairs}</td>
                          <td>{benchmarkReport.repairReady.oneChangeRepairs}</td>
                        </tr>
                        <tr>
                          <td>Failed Repairs</td>
                          <td>{benchmarkReport.ordinary.failedRepairs}</td>
                          <td>{benchmarkReport.repairReady.failedRepairs}</td>
                        </tr>
                        <tr>
                          <td>Average Changed Givers (Successful)</td>
                          <td>{benchmarkReport.ordinary.averageChanges.toFixed(4)}</td>
                          <td>{benchmarkReport.repairReady.averageChanges.toFixed(4)}</td>
                        </tr>
                        <tr>
                          <td>Worst-Case Changed Givers</td>
                          <td>{benchmarkReport.ordinary.worstCaseChanges}</td>
                          <td>{benchmarkReport.repairReady.worstCaseChanges}</td>
                        </tr>
                        <tr>
                          <td>Avg Blocked Direct Handovers</td>
                          <td>{benchmarkReport.ordinary.averageBlockedHandovers.toFixed(4)}</td>
                          <td>{benchmarkReport.repairReady.averageBlockedHandovers.toFixed(4)}</td>
                        </tr>
                        <tr>
                          <td>Change Distribution</td>
                          <td><code>{JSON.stringify(benchmarkReport.ordinary.changeDistribution)}</code></td>
                          <td><code>{JSON.stringify(benchmarkReport.repairReady.changeDistribution)}</code></td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="meta-box small">
                    <p><strong>Heuristic disclosure:</strong> {benchmarkReport.notes.heuristicDisclosure}</p>
                    <p><strong>Privacy trade-off:</strong> {benchmarkReport.notes.privacyTradeOff}</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      <footer className="editorial-footer">
        <div className="footer-inner">
          <span>MADE FOR THE PEOPLE ON YOUR LIST.</span>
          <span>SECRET SANTA, SORTED · WINTER 2026</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
