import { useEffect, useState, type FormEvent } from 'react';
import {
  apiClient,
  type BenchmarkComparisonReport,
  type ExchangeSummaryView,
  type ExchangeView,
  type ParticipantAssignmentView,
  type RepairOutcomeView
} from './client/api';
import './style.css';

type Tab = 'organizer' | 'participant' | 'benchmarks';

export function App() {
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
      setNotice(`Created exchange "${res.exchange.name}". Organizer token is loaded in this session.`);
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
      const res = await apiClient.removeExclusion(exchange.id, organizerToken, giverId, recipientId, false);
      setExchange(res.exchange);
      setNotice('Exclusion rule removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove exclusion.');
    }
  }

  async function handleGenerateDraw() {
    if (!exchange) return;
    clearMessages();
    try {
      const res = await apiClient.generateDraw(exchange.id, organizerToken, drawSamples);
      setExchange(res.exchange);
      setNotice('Repair-ready draw generated.');
      await refreshExchanges();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate draw.');
    }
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
    <main className="app-shell">
      <header className="app-header">
        <div>
          <h1>Secret Santa, Sorted</h1>
          <p className="subtitle">
            Functional MVP — Repair-ready Secret Santa draw and shortest augmenting-path dropout repair
          </p>
        </div>
        <nav className="tab-bar" aria-label="Primary views">
          <button
            type="button"
            className={activeTab === 'organizer' ? 'active' : ''}
            onClick={() => setActiveTab('organizer')}
          >
            Organizer Console
          </button>
          <button
            type="button"
            className={activeTab === 'participant' ? 'active' : ''}
            onClick={() => setActiveTab('participant')}
          >
            Participant Assignment
          </button>
          <button
            type="button"
            className={activeTab === 'benchmarks' ? 'active' : ''}
            onClick={() => setActiveTab('benchmarks')}
          >
            Benchmarks
          </button>
        </nav>
      </header>

      {error && <div className="banner error" role="alert">{error}</div>}
      {notice && <div className="banner notice" role="status">{notice}</div>}

      {activeTab === 'organizer' && (
        <div className="grid-two">
          <section className="panel">
            <h2>1. Create or Select Exchange</h2>
            <form onSubmit={handleCreateExchange} className="stack">
              <label>
                Exchange Name
                <input
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  placeholder="e.g. Winter Hacks Gift Swap"
                  required
                />
              </label>
              <label>
                Details (optional)
                <input
                  value={newDetails}
                  onChange={e => setNewDetails(e.target.value)}
                  placeholder="e.g. $20 budget, exchange Dec 20"
                />
              </label>
              <button type="submit">Create Exchange</button>
            </form>

            <h3>Existing Exchanges</h3>
            {exchanges.length === 0 ? (
              <p className="muted">No exchanges yet.</p>
            ) : (
              <ul className="plain-list">
                {exchanges.map(item => (
                  <li key={item.id} className="list-row">
                    <div>
                      <strong>{item.name}</strong>{' '}
                      <span className="badge">{item.status}</span>
                      <div className="muted small">
                        {item.activeParticipantCount}/{item.participantCount} active · ID: <code>{item.id}</code>
                      </div>
                    </div>
                    <button type="button" onClick={() => void handleSelectExchange(item.id)}>
                      Open
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel">
            <h2>2. Manage Selected Exchange</h2>
            {!exchange ? (
              <p className="muted">Create or open an exchange on the left.</p>
            ) : (
              <div className="stack">
                <div className="meta-box">
                  <div><strong>{exchange.name}</strong> <span className="badge">{exchange.status}</span></div>
                  {exchange.details && <div className="muted">{exchange.details}</div>}
                  <div className="small">Exchange ID: <code>{exchange.id}</code></div>
                  <label className="small">
                    Organizer Token
                    <input
                      value={organizerToken}
                      onChange={e => setOrganizerToken(e.target.value)}
                      placeholder="Paste organizer token to manage"
                    />
                  </label>
                </div>

                <div className={exchange.rulesValid ? 'status-ok' : 'status-warn'}>
                  Rule Check: {exchange.rulesValid ? 'Valid matching exists (Ready for draw)' : exchange.validationReason}
                </div>

                <h3>Participants ({exchange.participants.length})</h3>
                {canEditSetup && (
                  <form onSubmit={handleAddParticipant} className="inline-form">
                    <input
                      value={participantName}
                      onChange={e => setParticipantName(e.target.value)}
                      placeholder="Participant name"
                      required
                    />
                    <button type="submit">Add Participant</button>
                  </form>
                )}

                <ul className="plain-list">
                  {exchange.participants.map(p => (
                    <li key={p.id} className="list-row">
                      <div>
                        <strong>{p.name}</strong>{' '}
                        <span className="badge">{p.status}</span>{' '}
                        {p.giftLocked && <span className="badge lock">Gift Locked</span>}
                        {issuedTokens[p.id] && (
                          <div className="small muted">
                            Token: <code>{issuedTokens[p.id]}</code>{' '}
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
                              Open private view
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="btn-group">
                        {canEditSetup && (
                          <button type="button" onClick={() => void handleRemoveParticipant(p.id)}>
                            Remove
                          </button>
                        )}
                        {canTriggerDropout && p.status === 'active' && (
                          <button
                            type="button"
                            className="danger"
                            onClick={() => void handleDropout(p.id)}
                          >
                            Trigger Dropout
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>

                <h3>Exclusions ({exchange.exclusions.length})</h3>
                {canEditSetup && exchange.participants.length >= 2 && (
                  <form onSubmit={handleAddExclusion} className="inline-form">
                    <select value={exclGiver} onChange={e => setExclGiver(e.target.value)} required>
                      <option value="">Giver...</option>
                      {exchange.participants.map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <select value={exclRecipient} onChange={e => setExclRecipient(e.target.value)} required>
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
                    <button type="submit">Add Exclusion</button>
                  </form>
                )}

                {exchange.exclusions.length > 0 && (
                  <ul className="plain-list">
                    {exchange.exclusions.map(rule => (
                      <li key={`${rule.giverId}->${rule.recipientId}`} className="list-row">
                        <span>
                          {nameById.get(rule.giverId) ?? rule.giverId} →{' '}
                          {nameById.get(rule.recipientId) ?? rule.recipientId}
                        </span>
                        {canEditSetup && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveExclusion(rule.giverId, rule.recipientId)}
                          >
                            Remove
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                <h3>Draw &amp; Lifecycle Controls</h3>
                <div className="btn-group">
                  {exchange.status === 'ready_for_draw' && (
                    <>
                      <label className="small">
                        Samples
                        <input
                          type="number"
                          min={1}
                          max={2000}
                          value={drawSamples}
                          onChange={e => setDrawSamples(Number(e.target.value))}
                          style={{ width: 80 }}
                        />
                      </label>
                      <button type="button" onClick={() => void handleGenerateDraw()}>
                        Generate Repair-Ready Draw
                      </button>
                    </>
                  )}
                  {(exchange.status === 'draw_generated' || exchange.status === 'repair_completed') && (
                    <button type="button" onClick={() => void handleActivate()}>
                      Mark Active
                    </button>
                  )}
                  {(exchange.status === 'draw_generated' ||
                    exchange.status === 'active' ||
                    exchange.status === 'repair_completed') && (
                    <button type="button" onClick={() => void handleComplete()}>
                      Complete Exchange
                    </button>
                  )}
                </div>

                {exchange.drawMetadata && (
                  <div className="meta-box">
                    <div>
                      <strong>Draw Generated</strong> · Sampled {exchange.drawMetadata.sampledValidDraws}/
                      {exchange.drawMetadata.samplesRequested} valid draws · Blocked direct handovers:{' '}
                      <strong>{exchange.drawMetadata.blockedHandovers}</strong>
                    </div>
                    <div className="small muted">{exchange.drawMetadata.heuristicNote}</div>
                  </div>
                )}

                {repairOutcome && (
                  <div className={repairOutcome.success ? 'banner notice' : 'banner error'}>
                    <strong>
                      {repairOutcome.success ? 'Dropout Repair Completed' : 'Dropout Repair Failed'}
                    </strong>
                    <div>
                      Departing participant: {repairOutcome.dropoutName}
                    </div>
                    {repairOutcome.success ? (
                      <div>
                        Changed givers: <strong>{repairOutcome.changedGiversCount}</strong> (
                        {repairOutcome.changedGiverNames.join(', ')})
                      </div>
                    ) : (
                      <div>Reason: {repairOutcome.reason}</div>
                    )}
                  </div>
                )}

                <h3>Event History</h3>
                <ul className="plain-list">
                  {[...exchange.events].reverse().map(evt => (
                    <li key={evt.id} className="small">
                      <code>{new Date(evt.timestamp).toLocaleTimeString()}</code> [{evt.type}] {evt.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'participant' && (
        <section className="panel">
          <h2>Private Participant Assignment</h2>
          <p className="muted">
            Assignments are fetched privately using your participant token and never stored in browser storage or public URLs.
          </p>
          <form onSubmit={handleFetchAssignment} className="stack" style={{ maxWidth: 520 }}>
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
            <button type="submit">View My Assignment</button>
          </form>

          {assignmentView && (
            <div className="meta-box" style={{ marginTop: 16, maxWidth: 520 }}>
              <div>
                <strong>{assignmentView.exchangeName}</strong>{' '}
                <span className="badge">{assignmentView.exchangeStatus}</span>
              </div>
              <div>
                Signed in as: <strong>{assignmentView.participant.name}</strong> ({assignmentView.participant.status})
              </div>
              <hr />
              {assignmentView.recipient ? (
                <p className="assignment-reveal">
                  Your recipient is: <strong>{assignmentView.recipient.name}</strong>
                </p>
              ) : (
                <p className="muted">No active recipient assigned.</p>
              )}

              {assignmentView.participant.status === 'active' && assignmentView.recipient && (
                <div className="btn-group">
                  <span>
                    Gift status:{' '}
                    <strong>{assignmentView.participant.giftLocked ? 'Purchased (Locked)' : 'Not purchased yet'}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleToggleLock(!assignmentView.participant.giftLocked)}
                  >
                    {assignmentView.participant.giftLocked ? 'Unlock Gift' : 'Mark Gift as Purchased'}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {activeTab === 'benchmarks' && (
        <section className="panel">
          <h2>Reproducible Benchmark Comparison</h2>
          <form onSubmit={handleRunBenchmark} className="inline-form">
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
              Locked %
              <input type="number" min={0} max={1} step={0.1} value={benchLocked} onChange={e => setBenchLocked(Number(e.target.value))} />
            </label>
            <label className="small">
              Couples
              <input type="number" min={0} max={10} value={benchCouples} onChange={e => setBenchCouples(Number(e.target.value))} />
            </label>
            <button type="submit" disabled={benchmarkLoading}>
              {benchmarkLoading ? 'Running...' : 'Run Live Benchmark'}
            </button>
          </form>

          {benchmarkReport && (
            <div className="stack" style={{ marginTop: 16 }}>
              <div className="small muted">
                Source: <strong>{benchmarkSource}</strong> · Node {benchmarkReport.environment.nodeVersion} ·{' '}
                {benchmarkReport.config.trials} trials · {benchmarkReport.config.participantCount} participants ·{' '}
                {benchmarkReport.config.repairReadySamples} samples · {Math.round(benchmarkReport.config.lockedFraction * 100)}% locked ·{' '}
                {benchmarkReport.config.mutualExclusionPairs} exclusion pairs · {benchmarkReport.durationMs} ms
              </div>

              <table>
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>Ordinary Random Draw</th>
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

              <div className="meta-box">
                <strong>{benchmarkReport.illustrativeExample.label}</strong>
                <p className="small">
                  Participants: {benchmarkReport.illustrativeExample.participants.join(', ')} · Dropout:{' '}
                  {benchmarkReport.illustrativeExample.dropout}
                </p>
                <p className="small">
                  <strong>Conventional Draw:</strong> {benchmarkReport.illustrativeExample.conventionalOutcome}
                </p>
                <p className="small">
                  <strong>Repair-Ready Draw:</strong> {benchmarkReport.illustrativeExample.repairReadyOutcome}
                </p>
              </div>

              <div className="small muted">
                <p><strong>Heuristic disclosure:</strong> {benchmarkReport.notes.heuristicDisclosure}</p>
                <p><strong>Privacy trade-off:</strong> {benchmarkReport.notes.privacyTradeOff}</p>
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

export default App;
