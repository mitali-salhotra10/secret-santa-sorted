import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  apiClient,
  type BenchmarkComparisonReport,
  type ExchangeSummaryView,
  type ExchangeView,
  type ParticipantAssignmentView,
  type RepairOutcomeView
} from './client/api';
import { playHolidayChime } from './client/soundEffects';
import { Act1GiftPortal } from './components/Act1GiftPortal';
import { CircularNavbar, type NavSectionId } from './components/CircularNavbar';
import { Snowfall } from './components/Snowfall';
import { WorldCommandDrawer } from './components/WorldCommandDrawer';
import { WorldExperienceShell } from './components/WorldExperienceShell';
import './styles/tokens.css';
import './style.css';

type Tab = 'organizer' | 'participant' | 'benchmarks';

export function App() {
  const portalTopRef = useRef<HTMLDivElement | null>(null);
  const storyRef = useRef<HTMLDivElement | null>(null);
  const openRequestSeqRef = useRef(0);
  const rotateHostSeqRef = useRef(0);
  const dropoutSeqRef = useRef(0);
  const completeSeqRef = useRef(0);
  const recoverSeqRef = useRef(0);
  const participantAddSeqRef = useRef(0);
  const removeParticipantSeqRef = useRef<Record<string, number>>({});
  const exclusionSeqRef = useRef(0);
  const activateSeqRef = useRef(0);
  const drawSeqRef = useRef(0);
  const lookupSeqRef = useRef(0);
  const activeExchangeIdRef = useRef<string | null>(null);

  const [activeSection, setActiveSection] = useState<NavSectionId>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? 'organizer'
      : 'portal'
  );
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('organizer');
  const [participantRevealed, setParticipantRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Exchange list & active exchange
  const [exchanges, setExchanges] = useState<ExchangeSummaryView[]>([]);
  const [exchange, setExchange] = useState<ExchangeView | null>(null);
  const [organizerToken, setOrganizerToken] = useState('');
  const [organizerTokensById, setOrganizerTokensById] = useState<Record<string, string>>({});
  const [issuedTokens, setIssuedTokens] = useState<Record<string, string>>({});
  const [revokeConfirmingId, setRevokeConfirmingId] = useState<string | null>(null);
  const [tokenActionBusyById, setTokenActionBusyById] = useState<Record<string, 'rotate' | 'revoke'>>({});
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);
  const [rotateOrganizerConfirming, setRotateOrganizerConfirming] = useState(false);
  const [rotateOrganizerBusy, setRotateOrganizerBusy] = useState(false);
  const [copiedHostField, setCopiedHostField] = useState<'swapId' | 'hostToken' | null>(null);
  const [freshHostCredential, setFreshHostCredential] = useState<{
    exchangeId: string;
    token: string;
    reason: 'created' | 'rotated';
  } | null>(null);

  // Create & reopen exchange forms
  const [newName, setNewName] = useState('');
  const [newDetails, setNewDetails] = useState('');
  const [reopenExchangeId, setReopenExchangeId] = useState('');
  const [reopenOrganizerToken, setReopenOrganizerToken] = useState('');
  const [reopenBusy, setReopenBusy] = useState(false);

  // Participant & exclusion forms
  const [participantName, setParticipantName] = useState('');
  const [addParticipantBusy, setAddParticipantBusy] = useState(false);
  const [removingParticipantById, setRemovingParticipantById] = useState<Record<string, boolean>>({});
  const [exclGiver, setExclGiver] = useState('');
  const [exclRecipient, setExclRecipient] = useState('');
  const [exclMutual, setExclMutual] = useState(true);
  const [exclusionBusy, setExclusionBusy] = useState(false);
  const [drawSamples, setDrawSamples] = useState(200);
  const [drawBusy, setDrawBusy] = useState(false);
  const [repairOutcome, setRepairOutcome] = useState<RepairOutcomeView | null>(null);
  const [recoverConfirming, setRecoverConfirming] = useState(false);
  const [recoverBusy, setRecoverBusy] = useState(false);
  const [dropoutConfirmingId, setDropoutConfirmingId] = useState<string | null>(null);
  const [dropoutBusy, setDropoutBusy] = useState(false);
  const [activateBusy, setActivateBusy] = useState(false);
  const [completeConfirming, setCompleteConfirming] = useState(false);
  const [completeBusy, setCompleteBusy] = useState(false);

  // Participant private assignment view (held in memory only, never persisted in browser storage)
  const [lookupExchangeId, setLookupExchangeId] = useState('');
  const [participantToken, setParticipantToken] = useState('');
  const [assignmentView, setAssignmentView] = useState<ParticipantAssignmentView | null>(null);
  const [previewParticipant, setPreviewParticipant] = useState<{
    exchangeId: string;
    participantId: string;
  } | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);

  // Benchmarks
  const [benchmarkReport, setBenchmarkReport] = useState<BenchmarkComparisonReport | null>(null);
  const [benchmarkSource, setBenchmarkSource] = useState<string>('');
  const [benchmarkLoading, setBenchmarkLoading] = useState(false);
  const [liveBenchmarksMode, setLiveBenchmarksMode] = useState<
    'unknown' | 'available' | 'disabled' | 'admin_only'
  >('unknown');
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
      if (res.liveBenchmarksEnabled === true && res.liveBenchmarkRequiresAdmin === true) {
        setLiveBenchmarksMode('admin_only');
      } else if (res.liveBenchmarksEnabled === true && res.liveBenchmarkRequiresAdmin !== true) {
        setLiveBenchmarksMode('available');
      } else {
        setLiveBenchmarksMode('disabled');
      }
    } catch (err) {
      setLiveBenchmarksMode('disabled');
      setError(formatRequestError(err, 'Could not load benchmark numbers.'));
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
    if (section === 'organizer' || section === 'participant' || section === 'benchmarks') {
      setActiveTab(section);
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  function handleOpenSaved() {
    setActiveSection('organizer');
    setActiveTab('organizer');
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        document.getElementById('saved-swaps-section')?.scrollIntoView?.({ behavior: 'smooth' });
      }, 60);
    }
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
    setCopiedHostField(prev => (prev === 'hostToken' ? null : prev));
    if (freshHostCredential && nextToken !== freshHostCredential.token) {
      setFreshHostCredential(null);
    }
    if (exchange) {
      const activeId = exchange.id;
      setOrganizerTokensById(prev => ({ ...prev, [activeId]: nextToken }));
    }
  }

  function restoreOrganizerExchange(opened: ExchangeView, token: string) {
    const isSwitchingExchange = activeExchangeIdRef.current !== opened.id;
    activeExchangeIdRef.current = opened.id;
    if (isSwitchingExchange) {
      rotateHostSeqRef.current += 1;
      dropoutSeqRef.current += 1;
      completeSeqRef.current += 1;
      recoverSeqRef.current += 1;
      participantAddSeqRef.current += 1;
      removeParticipantSeqRef.current = {};
      exclusionSeqRef.current += 1;
      activateSeqRef.current += 1;
      drawSeqRef.current += 1;
      lookupSeqRef.current += 1;
      setIssuedTokens({});
      setRevokeConfirmingId(null);
      setTokenActionBusyById({});
      setCopiedTokenId(null);
      setRotateOrganizerBusy(false);
      setRotateOrganizerConfirming(false);
      setCopiedHostField(null);
      setFreshHostCredential(null);
      setAddParticipantBusy(false);
      setRemovingParticipantById({});
      setExclusionBusy(false);
      setActivateBusy(false);
      setDrawBusy(false);
      setRepairOutcome(null);
      setRecoverConfirming(false);
      setRecoverBusy(false);
      setDropoutConfirmingId(null);
      setDropoutBusy(false);
      setCompleteConfirming(false);
      setCompleteBusy(false);
      setParticipantToken('');
      setAssignmentView(null);
      setPreviewParticipant(null);
      setLookupBusy(false);
      setLockBusy(false);
      setParticipantName('');
      setExclGiver('');
      setExclRecipient('');
    } else if (opened.status !== 'repair_failed') {
      setRecoverConfirming(false);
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
      setFreshHostCredential({
        exchangeId: res.exchange.id,
        token: res.organizerToken,
        reason: 'created'
      });
      setNewName('');
      setNewDetails('');
      setNotice(`Created "${res.exchange.name}"! Save your Swap ID and Host Token below, then add your friends.`);
    } catch (err) {
      if (reqSeq !== openRequestSeqRef.current) return;
      setError(formatRequestError(err, 'Could not create exchange.'));
    }
  }

  async function handleSelectExchange(id: string) {
    clearMessages();
    const reqSeq = ++openRequestSeqRef.current;
    const tokenForSwap =
      exchange?.id === id ? organizerToken : (organizerTokensById[id] ?? '');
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
      setFreshHostCredential(null);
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
    if (!exchange || addParticipantBusy) return;
    clearMessages();
    const targetExchangeId = exchange.id;
    const targetToken = organizerToken;
    const expectedOpenSeq = openRequestSeqRef.current;
    const reqSeq = ++participantAddSeqRef.current;
    setAddParticipantBusy(true);
    try {
      const res = await apiClient.addParticipant(targetExchangeId, targetToken, participantName);
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        reqSeq !== participantAddSeqRef.current
      ) {
        return;
      }
      setExchange(res.exchange);
      setIssuedTokens(prev => ({ ...prev, [res.participant.id]: res.participantToken }));
      setParticipantName('');
      setNotice(`Added ${res.participant.name}! Their private gift token is ready.`);
      syncSessionSummary(res.exchange);
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        reqSeq !== participantAddSeqRef.current
      ) {
        return;
      }
      setError(formatRequestError(err, 'Could not add friend.'));
    } finally {
      if (reqSeq === participantAddSeqRef.current) {
        setAddParticipantBusy(false);
      }
    }
  }

  function clearStaleParticipantPreview(
    targetExchangeId: string,
    participantId: string,
    previousIssuedToken?: string
  ) {
    const matchesAssignment =
      assignmentView?.exchangeId === targetExchangeId &&
      assignmentView.participant.id === participantId;
    const matchesPreviewOrigin =
      previewParticipant?.exchangeId === targetExchangeId &&
      previewParticipant.participantId === participantId;
    const matchesPreviousToken =
      Boolean(previousIssuedToken) &&
      lookupExchangeId.trim() === targetExchangeId &&
      participantToken.trim() === previousIssuedToken;

    if (matchesAssignment || matchesPreviewOrigin || matchesPreviousToken) {
      lookupSeqRef.current += 1;
      setLookupBusy(false);
      setLockBusy(false);
    }
    if (matchesAssignment) {
      setAssignmentView(null);
    }
    if (matchesPreviewOrigin || matchesPreviousToken) {
      setParticipantToken('');
      setPreviewParticipant(null);
    }
  }

  async function handleRemoveParticipant(participantId: string) {
    if (!exchange || removingParticipantById[participantId]) return;
    clearMessages();
    const targetExchangeId = exchange.id;
    const targetToken = organizerToken;
    const expectedOpenSeq = openRequestSeqRef.current;
    const previousIssuedToken = issuedTokens[participantId];
    const reqSeq = (removeParticipantSeqRef.current[participantId] ?? 0) + 1;
    removeParticipantSeqRef.current[participantId] = reqSeq;
    setRemovingParticipantById(prev => ({ ...prev, [participantId]: true }));
    try {
      const res = await apiClient.removeParticipant(targetExchangeId, targetToken, participantId);
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        removeParticipantSeqRef.current[participantId] !== reqSeq
      ) {
        return;
      }
      setExchange(res.exchange);
      setIssuedTokens(prev => {
        if (!(participantId in prev)) return prev;
        const next = { ...prev };
        delete next[participantId];
        return next;
      });
      clearStaleParticipantPreview(targetExchangeId, participantId, previousIssuedToken);
      setRevokeConfirmingId(prev => (prev === participantId ? null : prev));
      setCopiedTokenId(prev => (prev === participantId ? null : prev));
      setNotice('Removed from the list.');
      syncSessionSummary(res.exchange);
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        removeParticipantSeqRef.current[participantId] !== reqSeq
      ) {
        return;
      }
      setError(formatRequestError(err, 'Could not remove friend.'));
    } finally {
      if (
        openRequestSeqRef.current === expectedOpenSeq &&
        activeExchangeIdRef.current === targetExchangeId &&
        removeParticipantSeqRef.current[participantId] === reqSeq
      ) {
        setRemovingParticipantById(prev => {
          if (!(participantId in prev)) return prev;
          const next = { ...prev };
          delete next[participantId];
          return next;
        });
      }
    }
  }

  async function handleRotateParticipantToken(participantId: string, participantName: string) {
    if (!exchange || tokenActionBusyById[participantId]) return;
    clearMessages();
    const targetExchangeId = exchange.id;
    const targetToken = organizerToken;
    const expectedOpenSeq = openRequestSeqRef.current;
    const previousIssuedToken = issuedTokens[participantId];
    setTokenActionBusyById(prev => ({ ...prev, [participantId]: 'rotate' }));
    try {
      const res = await apiClient.rotateParticipantToken(targetExchangeId, targetToken, participantId);
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId
      ) {
        return;
      }
      clearStaleParticipantPreview(targetExchangeId, participantId, previousIssuedToken);
      setIssuedTokens(prev => ({ ...prev, [res.participantId]: res.participantToken }));
      setRevokeConfirmingId(prev => (prev === participantId ? null : prev));
      setCopiedTokenId(prev => (prev === participantId ? null : prev));
      setExchange(prev =>
        prev && prev.id === targetExchangeId
          ? {
              ...prev,
              participants: prev.participants.map(p =>
                p.id === participantId ? { ...p, tokenRevoked: false } : p
              )
            }
          : prev
      );
      try {
        const refreshed = await apiClient.getExchange(targetExchangeId, targetToken);
        if (
          openRequestSeqRef.current === expectedOpenSeq &&
          activeExchangeIdRef.current === targetExchangeId
        ) {
          setExchange(refreshed.exchange);
          syncSessionSummary(refreshed.exchange);
        }
      } catch {
        // Rotation already succeeded and new plaintext key is held in memory.
      }
      setNotice(`Rotated key for ${participantName}. Share the new key — their previous key no longer works.`);
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId
      ) {
        return;
      }
      setError(formatRequestError(err, `Could not rotate key for ${participantName}.`));
    } finally {
      if (
        openRequestSeqRef.current === expectedOpenSeq &&
        activeExchangeIdRef.current === targetExchangeId
      ) {
        setTokenActionBusyById(prev => {
          if (!(participantId in prev)) return prev;
          const next = { ...prev };
          delete next[participantId];
          return next;
        });
      }
    }
  }

  async function handleRevokeParticipantToken(participantId: string, participantName: string) {
    if (!exchange || tokenActionBusyById[participantId]) return;
    clearMessages();
    const targetExchangeId = exchange.id;
    const targetToken = organizerToken;
    const expectedOpenSeq = openRequestSeqRef.current;
    const previousIssuedToken = issuedTokens[participantId];
    setTokenActionBusyById(prev => ({ ...prev, [participantId]: 'revoke' }));
    try {
      const res = await apiClient.revokeParticipantToken(targetExchangeId, targetToken, participantId);
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId
      ) {
        return;
      }
      clearStaleParticipantPreview(targetExchangeId, participantId, previousIssuedToken);
      setExchange(res.exchange);
      setIssuedTokens(prev => {
        if (!(participantId in prev)) return prev;
        const next = { ...prev };
        delete next[participantId];
        return next;
      });
      setRevokeConfirmingId(prev => (prev === participantId ? null : prev));
      setCopiedTokenId(prev => (prev === participantId ? null : prev));
      syncSessionSummary(res.exchange);
      setNotice(`Revoked access key for ${participantName}. Rotate a new key to restore access.`);
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId
      ) {
        return;
      }
      setError(formatRequestError(err, `Could not revoke key for ${participantName}.`));
    } finally {
      if (
        openRequestSeqRef.current === expectedOpenSeq &&
        activeExchangeIdRef.current === targetExchangeId
      ) {
        setTokenActionBusyById(prev => {
          if (!(participantId in prev)) return prev;
          const next = { ...prev };
          delete next[participantId];
          return next;
        });
      }
    }
  }

  async function copyTextToClipboard(
    text: string,
    onSuccess: () => void,
    successNotice: string,
    failureMessage: string
  ) {
    clearMessages();
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      setError(failureMessage);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      onSuccess();
      setNotice(successNotice);
    } catch {
      setError(failureMessage);
    }
  }

  async function handleCopyParticipantKey(participantId: string, participantName: string, token: string) {
    await copyTextToClipboard(
      token,
      () => setCopiedTokenId(participantId),
      `Copied ${participantName}'s private key to clipboard.`,
      'Could not copy key to clipboard. Please copy the key manually.'
    );
  }

  async function handleCopyHostField(field: 'swapId' | 'hostToken', value: string, label: string) {
    if (!value.trim()) {
      setError(`No ${label} is currently available to copy.`);
      return;
    }
    await copyTextToClipboard(
      value,
      () => setCopiedHostField(field),
      `Copied ${label} to clipboard.`,
      `Could not copy ${label} to clipboard. Please copy it manually.`
    );
  }

  async function handleRotateOrganizerToken() {
    if (!exchange || rotateOrganizerBusy) return;
    if (!organizerToken.trim()) {
      setError('Enter your current Organizer Host Token before rotating.');
      return;
    }
    clearMessages();
    const targetExchangeId = exchange.id;
    const currentToken = organizerToken;
    const expectedOpenSeq = openRequestSeqRef.current;
    const rotateSeq = ++rotateHostSeqRef.current;
    setRotateOrganizerBusy(true);
    try {
      const res = await apiClient.rotateOrganizerToken(targetExchangeId, currentToken);
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        rotateSeq !== rotateHostSeqRef.current
      ) {
        return;
      }
      setOrganizerToken(res.organizerToken);
      setOrganizerTokensById(prev => ({ ...prev, [targetExchangeId]: res.organizerToken }));
      setRotateOrganizerConfirming(false);
      setCopiedHostField(null);
      setFreshHostCredential({
        exchangeId: res.exchangeId,
        token: res.organizerToken,
        reason: 'rotated'
      });
      try {
        const refreshed = await apiClient.getExchange(targetExchangeId, res.organizerToken);
        if (
          openRequestSeqRef.current === expectedOpenSeq &&
          activeExchangeIdRef.current === targetExchangeId &&
          rotateSeq === rotateHostSeqRef.current
        ) {
          setExchange(refreshed.exchange);
          syncSessionSummary(refreshed.exchange);
        }
      } catch {
        // Rotation succeeded and the new token is already active in memory.
      }
      setNotice('Host token rotated! Your old token is no longer valid — copy and save the new token securely.');
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        rotateSeq !== rotateHostSeqRef.current
      ) {
        return;
      }
      setError(formatRequestError(err, 'Could not rotate organizer host token.'));
    } finally {
      if (rotateSeq === rotateHostSeqRef.current) {
        setRotateOrganizerBusy(false);
      }
    }
  }

  async function handleAddExclusion(e: FormEvent) {
    e.preventDefault();
    if (!exchange || exclusionBusy) return;
    clearMessages();
    const targetExchangeId = exchange.id;
    const targetToken = organizerToken;
    const expectedOpenSeq = openRequestSeqRef.current;
    const reqSeq = ++exclusionSeqRef.current;
    setExclusionBusy(true);
    try {
      const res = await apiClient.addExclusion(
        targetExchangeId,
        targetToken,
        exclGiver,
        exclRecipient,
        exclMutual
      );
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        reqSeq !== exclusionSeqRef.current
      ) {
        return;
      }
      setExchange(res.exchange);
      setNotice('Blocked pair saved!');
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        reqSeq !== exclusionSeqRef.current
      ) {
        return;
      }
      setError(formatRequestError(err, 'Could not save blocked pair.'));
    } finally {
      if (reqSeq === exclusionSeqRef.current) {
        setExclusionBusy(false);
      }
    }
  }

  async function handleRemoveExclusion(giverId: string, recipientId: string) {
    if (!exchange || exclusionBusy) return;
    clearMessages();
    const targetExchangeId = exchange.id;
    const targetToken = organizerToken;
    const expectedOpenSeq = openRequestSeqRef.current;
    const reqSeq = ++exclusionSeqRef.current;
    setExclusionBusy(true);
    try {
      const res = await apiClient.removeExclusion(
        targetExchangeId,
        targetToken,
        giverId,
        recipientId,
        false
      );
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        reqSeq !== exclusionSeqRef.current
      ) {
        return;
      }
      setExchange(res.exchange);
      setNotice('Blocked pair removed.');
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        reqSeq !== exclusionSeqRef.current
      ) {
        return;
      }
      setError(formatRequestError(err, 'Could not remove blocked pair.'));
    } finally {
      if (reqSeq === exclusionSeqRef.current) {
        setExclusionBusy(false);
      }
    }
  }

  async function handleGenerateDraw() {
    if (!exchange || drawBusy) return;
    clearMessages();
    const targetExchangeId = exchange.id;
    const targetToken = organizerToken;
    const expectedOpenSeq = openRequestSeqRef.current;
    const reqSeq = ++drawSeqRef.current;
    setDrawBusy(true);
    try {
      const res = await apiClient.generateDraw(targetExchangeId, targetToken, drawSamples);
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        reqSeq !== drawSeqRef.current
      ) {
        return;
      }
      setExchange(res.exchange);
      playHolidayChime('draw', soundEnabled);
      setNotice('Names are drawn! Hand out the private tokens so everyone can unwrap their gift box.');
      syncSessionSummary(res.exchange);
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        reqSeq !== drawSeqRef.current
      ) {
        return;
      }
      throw new Error(formatRequestError(err, 'Draw generation failed.'));
    } finally {
      if (reqSeq === drawSeqRef.current) {
        setDrawBusy(false);
      }
    }
  }

  async function handleActivate() {
    if (!exchange || activateBusy) return;
    clearMessages();
    const targetExchangeId = exchange.id;
    const targetToken = organizerToken;
    const expectedOpenSeq = openRequestSeqRef.current;
    const reqSeq = ++activateSeqRef.current;
    setActivateBusy(true);
    try {
      const res = await apiClient.activateExchange(targetExchangeId, targetToken);
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        reqSeq !== activateSeqRef.current
      ) {
        return;
      }
      setExchange(res.exchange);
      setNotice('Swap is live — happy shopping!');
      syncSessionSummary(res.exchange);
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        reqSeq !== activateSeqRef.current
      ) {
        return;
      }
      setError(formatRequestError(err, 'Could not mark swap active.'));
    } finally {
      if (reqSeq === activateSeqRef.current) {
        setActivateBusy(false);
      }
    }
  }

  async function handleComplete() {
    if (!exchange || completeBusy) return;
    clearMessages();
    const targetExchangeId = exchange.id;
    const expectedOpenSeq = openRequestSeqRef.current;
    const completeSeq = ++completeSeqRef.current;
    setCompleteBusy(true);
    try {
      const res = await apiClient.completeExchange(targetExchangeId, organizerToken);
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        completeSeq !== completeSeqRef.current
      ) {
        return;
      }
      setExchange(res.exchange);
      setCompleteConfirming(false);
      setDropoutConfirmingId(null);
      setRevokeConfirmingId(null);
      setNotice('Party complete! Thanks for playing.');
      syncSessionSummary(res.exchange);
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        completeSeq !== completeSeqRef.current
      ) {
        return;
      }
      setError(formatRequestError(err, 'Could not complete exchange.'));
    } finally {
      if (completeSeq === completeSeqRef.current) {
        setCompleteBusy(false);
      }
    }
  }

  async function handleDropout(participantId: string) {
    if (!exchange || dropoutBusy) return;
    clearMessages();
    setRecoverConfirming(false);
    const targetExchangeId = exchange.id;
    const expectedOpenSeq = openRequestSeqRef.current;
    const dropoutSeq = ++dropoutSeqRef.current;
    setDropoutBusy(true);
    try {
      const res = await apiClient.processDropout(targetExchangeId, organizerToken, participantId);
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        dropoutSeq !== dropoutSeqRef.current
      ) {
        return;
      }
      setExchange(res.exchange);
      setRepairOutcome(res.repairOutcome);
      playHolidayChime(res.repairOutcome.success ? 'repair' : 'dropout', soundEnabled);
      setDropoutConfirmingId(null);
      setNotice(
        res.repairOutcome.success
          ? `HO HO, FIXED! Only ${res.repairOutcome.changedGiversCount} person(s) needed a new match.`
          : `Could not fix cleanly: ${res.repairOutcome.reason ?? 'No valid match found.'}`
      );
      syncSessionSummary(res.exchange);
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        dropoutSeq !== dropoutSeqRef.current
      ) {
        return;
      }
      setError(formatRequestError(err, 'Could not process dropout.'));
    } finally {
      if (dropoutSeq === dropoutSeqRef.current) {
        setDropoutBusy(false);
      }
    }
  }

  async function handleRecoverFromRepairFailure() {
    if (!exchange || exchange.status !== 'repair_failed' || recoverBusy) return;
    clearMessages();
    const targetExchangeId = exchange.id;
    const expectedOpenSeq = openRequestSeqRef.current;
    const recoverSeq = ++recoverSeqRef.current;
    setRecoverBusy(true);
    try {
      const res = await apiClient.recoverFromRepairFailure(targetExchangeId, organizerToken);
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        recoverSeq !== recoverSeqRef.current
      ) {
        return;
      }
      setExchange(res.exchange);
      setRepairOutcome(null);
      setRecoverConfirming(false);
      if (lookupExchangeId.trim() === res.exchange.id) {
        setAssignmentView(null);
      }
      setNotice(
        'Exchange reset to pre-draw setup. Assignments and gift locks were cleared — update rules if needed and draw again.'
      );
      syncSessionSummary(res.exchange);
    } catch (err) {
      if (
        openRequestSeqRef.current !== expectedOpenSeq ||
        activeExchangeIdRef.current !== targetExchangeId ||
        recoverSeq !== recoverSeqRef.current
      ) {
        return;
      }
      setError(formatRequestError(err, 'Could not reset exchange after repair failure.'));
    } finally {
      if (recoverSeq === recoverSeqRef.current) {
        setRecoverBusy(false);
      }
    }
  }

  async function handleFetchAssignment(e?: FormEvent) {
    if (e) e.preventDefault();
    if (lookupBusy) return;
    clearMessages();
    const trimmedExchangeId = lookupExchangeId.trim();
    const trimmedParticipantToken = participantToken.trim();
    if (!trimmedExchangeId || !trimmedParticipantToken) {
      setAssignmentView(null);
      setPreviewParticipant(null);
      setError('Enter both Swap ID and Your Private Token.');
      return;
    }
    const expectedOpenSeq = openRequestSeqRef.current;
    const lookupSeq = ++lookupSeqRef.current;
    setLookupBusy(true);
    try {
      const res = await apiClient.getParticipantAssignment(trimmedExchangeId, trimmedParticipantToken);
      if (
        lookupSeq !== lookupSeqRef.current ||
        openRequestSeqRef.current !== expectedOpenSeq
      ) {
        return;
      }
      setAssignmentView(res.assignment);
      setPreviewParticipant({
        exchangeId: trimmedExchangeId,
        participantId: res.assignment.participant.id
      });
    } catch (err) {
      if (
        lookupSeq !== lookupSeqRef.current ||
        openRequestSeqRef.current !== expectedOpenSeq
      ) {
        return;
      }
      setAssignmentView(null);
      setPreviewParticipant(null);
      setError(formatRequestError(err, 'Could not find that gift box.'));
    } finally {
      if (lookupSeq === lookupSeqRef.current) {
        setLookupBusy(false);
      }
    }
  }

  async function handleToggleLock(locked: boolean) {
    if (lockBusy) return;
    clearMessages();
    const trimmedExchangeId = lookupExchangeId.trim();
    const trimmedParticipantToken = participantToken.trim();
    if (!trimmedExchangeId || !trimmedParticipantToken) {
      setError('Enter both Swap ID and Your Private Token.');
      return;
    }
    const expectedOpenSeq = openRequestSeqRef.current;
    const lookupSeq = ++lookupSeqRef.current;
    setLockBusy(true);
    try {
      const res = await apiClient.setGiftLock(trimmedExchangeId, trimmedParticipantToken, locked);
      if (
        lookupSeq !== lookupSeqRef.current ||
        openRequestSeqRef.current !== expectedOpenSeq
      ) {
        return;
      }
      setAssignmentView(res.assignment);
      setNotice(locked ? 'Locked! Your match is safe even if someone drops out.' : 'Gift unlocked.');
      if (
        activeExchangeIdRef.current === trimmedExchangeId &&
        organizerToken.trim().length > 0
      ) {
        const refreshOrganizerToken = organizerToken;
        try {
          const refreshed = await apiClient.getExchange(trimmedExchangeId, refreshOrganizerToken);
          if (
            openRequestSeqRef.current === expectedOpenSeq &&
            activeExchangeIdRef.current === trimmedExchangeId &&
            lookupSeq === lookupSeqRef.current
          ) {
            setExchange(refreshed.exchange);
            syncSessionSummary(refreshed.exchange);
          }
        } catch {
          // Gift lock update already succeeded; ignore optional organizer panel refresh failures.
        }
      }
    } catch (err) {
      if (
        lookupSeq !== lookupSeqRef.current ||
        openRequestSeqRef.current !== expectedOpenSeq
      ) {
        return;
      }
      setError(formatRequestError(err, 'Could not update gift lock.'));
    } finally {
      if (lookupSeq === lookupSeqRef.current) {
        setLockBusy(false);
      }
    }
  }

  async function handleRunBenchmark(e: FormEvent) {
    e.preventDefault();
    if (liveBenchmarksMode !== 'available') return;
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
      const message = formatRequestError(err, 'Benchmark failed.');
      if (/disabled/i.test(message)) {
        setLiveBenchmarksMode('disabled');
      } else if (/admin/i.test(message)) {
        setLiveBenchmarksMode('admin_only');
      }
      setError(message);
    } finally {
      setBenchmarkLoading(false);
    }
  }

  const canEditSetup = exchange?.status === 'draft' || exchange?.status === 'ready_for_draw';
  const canTriggerDropout =
    exchange?.status === 'draw_generated' ||
    exchange?.status === 'active' ||
    exchange?.status === 'repair_completed';
  const isStoryTheme = activeSection === 'portal' || activeSection === 'story';
  const singlePrivateDelivery =
    participantRevealed &&
    assignmentView?.recipient &&
    exchange?.id === assignmentView.exchangeId
      ? {
          giverId: assignmentView.participant.id,
          recipientId: assignmentView.recipient.id
        }
      : null;

  return (
    <div className={`world-root ${isStoryTheme ? 'env-story' : 'env-cream'}`}>
      <Snowfall />
      <CircularNavbar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled(prev => !prev)}
        activeExchangeName={exchange?.name ?? null}
        savedCount={exchanges.length}
        theme={isStoryTheme ? 'story' : 'cream'}
        onOpenSaved={handleOpenSaved}
      />

      {activeSection === 'portal' && (
        <div ref={portalTopRef} className="world-view-frame">
          <Act1GiftPortal
            soundEnabled={soundEnabled}
            onEnterWorld={dest => handleNavigate(dest ?? 'story')}
          />
        </div>
      )}

      {activeSection === 'story' && (
        <div ref={storyRef} className="world-view-frame">
          <WorldExperienceShell
            exchange={exchange}
            repairOutcome={repairOutcome}
            singlePrivateDelivery={singlePrivateDelivery}
            isWorldActive={true}
            onOpenHost={() => handleNavigate('organizer')}
            onOpenGiftBox={() => handleNavigate('participant')}
          />
        </div>
      )}

      {!isStoryTheme && (
        <div className="studio-workspace-shell">
          <WorldCommandDrawer
            activeTab={activeTab}
            onSelectTab={tab => {
              setActiveTab(tab);
              setActiveSection(tab);
            }}
            onOpenVillageStory={() => handleNavigate('story')}
            error={error}
            notice={notice}
            clearMessages={clearMessages}
            exchanges={exchanges}
            exchange={exchange}
            organizerToken={organizerToken}
            onOrganizerTokenChange={handleOrganizerTokenChange}
            freshHostCredential={freshHostCredential}
            onDismissFreshHostCredential={() => setFreshHostCredential(null)}
            copiedHostField={copiedHostField}
            onCopyHostField={handleCopyHostField}
            rotateOrganizerConfirming={rotateOrganizerConfirming}
            setRotateOrganizerConfirming={setRotateOrganizerConfirming}
            rotateOrganizerBusy={rotateOrganizerBusy}
            onRotateOrganizerToken={handleRotateOrganizerToken}
            newName={newName}
            setNewName={setNewName}
            newDetails={newDetails}
            setNewDetails={setNewDetails}
            onCreateExchange={handleCreateExchange}
            reopenExchangeId={reopenExchangeId}
            setReopenExchangeId={setReopenExchangeId}
            reopenOrganizerToken={reopenOrganizerToken}
            setReopenOrganizerToken={setReopenOrganizerToken}
            reopenBusy={reopenBusy}
            onReopenExchange={handleReopenExchange}
            onSelectExchange={handleSelectExchange}
            canEditSetup={Boolean(canEditSetup)}
            canTriggerDropout={Boolean(canTriggerDropout)}
            participantName={participantName}
            setParticipantName={setParticipantName}
            addParticipantBusy={addParticipantBusy}
            onAddParticipant={handleAddParticipant}
            removingParticipantById={removingParticipantById}
            onRemoveParticipant={handleRemoveParticipant}
            issuedTokens={issuedTokens}
            copiedTokenId={copiedTokenId}
            onCopyParticipantKey={handleCopyParticipantKey}
            tokenActionBusyById={tokenActionBusyById}
            onRotateParticipantToken={handleRotateParticipantToken}
            revokeConfirmingId={revokeConfirmingId}
            setRevokeConfirmingId={setRevokeConfirmingId}
            onRevokeParticipantToken={handleRevokeParticipantToken}
            dropoutConfirmingId={dropoutConfirmingId}
            setDropoutConfirmingId={setDropoutConfirmingId}
            dropoutBusy={dropoutBusy}
            onDropout={handleDropout}
            onPreviewParticipant={(exId, pId, tok) => {
              lookupSeqRef.current += 1;
              setLookupBusy(false);
              setLockBusy(false);
              setLookupExchangeId(exId);
              setParticipantToken(tok);
              setAssignmentView(null);
              setParticipantRevealed(false);
              setPreviewParticipant({ exchangeId: exId, participantId: pId });
              setActiveTab('participant');
              setActiveSection('participant');
            }}
            exclGiver={exclGiver}
            setExclGiver={setExclGiver}
            exclRecipient={exclRecipient}
            setExclRecipient={setExclRecipient}
            exclMutual={exclMutual}
            setExclMutual={setExclMutual}
            exclusionBusy={exclusionBusy}
            onAddExclusion={handleAddExclusion}
            onRemoveExclusion={handleRemoveExclusion}
            drawSamples={drawSamples}
            setDrawSamples={setDrawSamples}
            onGenerateDraw={handleGenerateDraw}
            activateBusy={activateBusy}
            onActivate={handleActivate}
            completeConfirming={completeConfirming}
            setCompleteConfirming={setCompleteConfirming}
            completeBusy={completeBusy}
            onComplete={handleComplete}
            recoverConfirming={recoverConfirming}
            setRecoverConfirming={setRecoverConfirming}
            recoverBusy={recoverBusy}
            onRecoverFromRepairFailure={handleRecoverFromRepairFailure}
            repairOutcome={repairOutcome}
            lookupExchangeId={lookupExchangeId}
            onChangeLookupExchangeId={val => {
              lookupSeqRef.current += 1;
              setLookupBusy(false);
              setLockBusy(false);
              setLookupExchangeId(val);
              setParticipantRevealed(false);
              setPreviewParticipant(null);
            }}
            participantToken={participantToken}
            onChangeParticipantToken={val => {
              lookupSeqRef.current += 1;
              setLookupBusy(false);
              setLockBusy(false);
              setParticipantToken(val);
              setParticipantRevealed(false);
              setPreviewParticipant(null);
            }}
            lookupBusy={lookupBusy}
            onFetchAssignment={handleFetchAssignment}
            assignmentView={assignmentView}
            lockBusy={lockBusy}
            onToggleLock={handleToggleLock}
            onRevealChange={setParticipantRevealed}
            liveBenchmarksMode={liveBenchmarksMode}
            benchTrials={benchTrials}
            setBenchTrials={setBenchTrials}
            benchParticipants={benchParticipants}
            setBenchParticipants={setBenchParticipants}
            benchSamples={benchSamples}
            setBenchSamples={setBenchSamples}
            benchLocked={benchLocked}
            setBenchLocked={setBenchLocked}
            benchCouples={benchCouples}
            setBenchCouples={setBenchCouples}
            benchmarkLoading={benchmarkLoading}
            onRunBenchmark={handleRunBenchmark}
            benchmarkReport={benchmarkReport}
            benchmarkSource={benchmarkSource}
          />
        </div>
      )}
    </div>
  );
}

export default App;
