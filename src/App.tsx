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
      setDropoutConfirmingId(null);
      setNotice(
        res.repairOutcome.success
          ? `All fixed! Only ${res.repairOutcome.changedGiversCount} person(s) needed a new match.`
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
                            Swap ID: <code>{exchange.id}</code>{' '}
                            <button
                              type="button"
                              className="link-btn"
                              onClick={() => void handleCopyHostField('swapId', exchange.id, 'Swap ID')}
                            >
                              {copiedHostField === 'swapId' ? 'Copied Swap ID!' : 'Copy Swap ID'}
                            </button>
                          </span>
                          {exchange.details && <span className="small muted">{exchange.details}</span>}
                        </div>

                        {freshHostCredential?.exchangeId === exchange.id && (
                          <div
                            className="stack"
                            role="region"
                            aria-label="Save organizer credentials"
                            style={{ marginTop: 8, marginBottom: 8 }}
                          >
                            <div className="status-warn">
                              <strong>
                                {freshHostCredential.reason === 'created'
                                  ? 'Save your Swap ID and Organizer Host Token now.'
                                  : 'New Organizer Host Token ready — save it now.'}
                              </strong>{' '}
                              {freshHostCredential.reason === 'created'
                                ? 'Your host token is shown only once and cannot be recovered if lost. Save both values somewhere safe before closing this page.'
                                : 'Your previous host token is now invalid. This new token is shown only once and cannot be recovered if lost.'}
                            </div>
                            <div className="token-row small">
                              <span className="muted">
                                Swap ID: <code>{exchange.id}</code>
                              </span>
                              <button
                                type="button"
                                className="link-btn"
                                onClick={() => void handleCopyHostField('swapId', exchange.id, 'Swap ID')}
                              >
                                {copiedHostField === 'swapId' ? 'Copied Swap ID!' : 'Copy Swap ID'}
                              </button>
                            </div>
                            <div className="token-row small">
                              <span className="muted">
                                Host Token: <code>{freshHostCredential.token}</code>
                              </span>
                              <div className="btn-group">
                                <button
                                  type="button"
                                  className="link-btn"
                                  onClick={() =>
                                    void handleCopyHostField(
                                      'hostToken',
                                      freshHostCredential.token,
                                      'Host Token'
                                    )
                                  }
                                >
                                  {copiedHostField === 'hostToken' ? 'Copied Host Token!' : 'Copy Host Token'}
                                </button>
                                <button
                                  type="button"
                                  className="link-btn"
                                  onClick={() => setFreshHostCredential(null)}
                                >
                                  I&apos;ve saved these
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        <label className="small">
                          Host Secret Key (needed to edit or draw)
                          <input
                            type="password"
                            value={organizerToken}
                            onChange={e => handleOrganizerTokenChange(e.target.value)}
                            placeholder="Paste host token to manage"
                            autoComplete="off"
                          />
                        </label>

                        <div className="btn-group" style={{ marginTop: 8, marginBottom: 8 }}>
                          <button
                            type="button"
                            className="btn-stitched-cream"
                            onClick={() =>
                              void handleCopyHostField('hostToken', organizerToken, 'Host Token')
                            }
                            disabled={!organizerToken.trim()}
                          >
                            {copiedHostField === 'hostToken' ? 'Copied Host Token!' : 'Copy Host Token'}
                          </button>
                          {!rotateOrganizerConfirming && (
                            <button
                              type="button"
                              className="btn-stitched-cream"
                              onClick={() => {
                                clearMessages();
                                setRotateOrganizerConfirming(true);
                              }}
                              disabled={rotateOrganizerBusy || !organizerToken.trim()}
                            >
                              {rotateOrganizerBusy ? 'Rotating...' : 'Rotate Host Token'}
                            </button>
                          )}
                        </div>

                        {rotateOrganizerConfirming && (
                          <div
                            className="token-row small"
                            role="group"
                            aria-label="Confirm rotate host token"
                            style={{ marginBottom: 8 }}
                          >
                            <span className="muted">
                              Rotate Organizer Host Token? Your current token will stop working immediately.
                            </span>
                            <div className="btn-group">
                              <button
                                type="button"
                                className="btn-danger"
                                onClick={() => void handleRotateOrganizerToken()}
                                disabled={rotateOrganizerBusy}
                              >
                                {rotateOrganizerBusy ? 'Rotating...' : 'Confirm Rotate'}
                              </button>
                              <button
                                type="button"
                                className="btn-stitched-cream"
                                onClick={() => setRotateOrganizerConfirming(false)}
                                disabled={rotateOrganizerBusy}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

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
                              disabled={addParticipantBusy}
                              required
                            />
                            <button type="submit" className="btn-stitched-green" disabled={addParticipantBusy}>
                              {addParticipantBusy ? 'Adding...' : '+ Add Friend'}
                            </button>
                          </form>
                        )}

                        <div className="garland-line" aria-hidden="true" />
                        <div className="participant-cards-grid">
                          {exchange.participants.map(p => {
                            const keyActionBusy = tokenActionBusyById[p.id];
                            const removeBusy = Boolean(removingParticipantById[p.id]);
                            return (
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
                                      {p.tokenRevoked && (
                                        <span className="hud-chip chip-crimson">Key Revoked</span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="btn-group">
                                    <button
                                      type="button"
                                      className="btn-stitched-cream"
                                      onClick={() => void handleRotateParticipantToken(p.id, p.name)}
                                      disabled={Boolean(keyActionBusy) || dropoutBusy || removeBusy}
                                    >
                                      {keyActionBusy === 'rotate' ? 'Rotating...' : 'Rotate Key'}
                                    </button>
                                    {!p.tokenRevoked && revokeConfirmingId !== p.id && (
                                      <button
                                        type="button"
                                        className="btn-stitched-cream"
                                        onClick={() => {
                                          clearMessages();
                                          setDropoutConfirmingId(null);
                                          setRevokeConfirmingId(p.id);
                                        }}
                                        disabled={Boolean(keyActionBusy) || dropoutBusy || removeBusy}
                                      >
                                        Revoke Key
                                      </button>
                                    )}
                                    {canEditSetup && (
                                      <button
                                        type="button"
                                        className="btn-stitched-cream"
                                        onClick={() => void handleRemoveParticipant(p.id)}
                                        disabled={removeBusy || Boolean(keyActionBusy)}
                                      >
                                        {removeBusy ? 'Removing...' : 'Remove'}
                                      </button>
                                    )}
                                    {canTriggerDropout &&
                                      p.status === 'active' &&
                                      dropoutConfirmingId !== p.id && (
                                        <button
                                          type="button"
                                          className="btn-danger"
                                          onClick={() => {
                                            clearMessages();
                                            setRevokeConfirmingId(null);
                                            setDropoutConfirmingId(p.id);
                                          }}
                                          disabled={dropoutBusy || Boolean(keyActionBusy)}
                                        >
                                          Dropped Out
                                        </button>
                                      )}
                                  </div>
                                </div>
                                {dropoutConfirmingId === p.id &&
                                  canTriggerDropout &&
                                  p.status === 'active' && (
                                    <div
                                      className="token-row small"
                                      role="group"
                                      aria-label={`Confirm dropout for ${p.name}`}
                                    >
                                      <span className="muted">
                                        Mark {p.name} as dropped out? They will be removed from the active exchange and assignments may need repair.
                                      </span>
                                      <div className="btn-group">
                                        <button
                                          type="button"
                                          className="btn-danger"
                                          onClick={() => void handleDropout(p.id)}
                                          disabled={dropoutBusy}
                                        >
                                          {dropoutBusy ? 'Processing...' : 'Confirm Dropout'}
                                        </button>
                                        <button
                                          type="button"
                                          className="btn-stitched-cream"
                                          onClick={() => setDropoutConfirmingId(null)}
                                          disabled={dropoutBusy}
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                {revokeConfirmingId === p.id && !p.tokenRevoked && (
                                  <div
                                    className="token-row small"
                                    role="group"
                                    aria-label={`Confirm revoke key for ${p.name}`}
                                  >
                                    <span className="muted">
                                      Revoke {p.name}&apos;s access key? They won&apos;t be able to view their gift box until rotated.
                                    </span>
                                    <div className="btn-group">
                                      <button
                                        type="button"
                                        className="btn-danger"
                                        onClick={() => void handleRevokeParticipantToken(p.id, p.name)}
                                        disabled={Boolean(keyActionBusy)}
                                      >
                                        {keyActionBusy === 'revoke' ? 'Revoking...' : 'Confirm Revoke'}
                                      </button>
                                      <button
                                        type="button"
                                        className="btn-stitched-cream"
                                        onClick={() => setRevokeConfirmingId(null)}
                                        disabled={Boolean(keyActionBusy)}
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                )}
                                {issuedTokens[p.id] && (
                                  <div className="token-row small">
                                    <span className="muted">
                                      Share privately with {p.name}:{' '}
                                      <code>{issuedTokens[p.id]}</code>
                                    </span>
                                    <div className="btn-group">
                                      <button
                                        type="button"
                                        className="btn-stitched-cream"
                                        onClick={() =>
                                          void handleCopyParticipantKey(p.id, p.name, issuedTokens[p.id])
                                        }
                                      >
                                        {copiedTokenId === p.id ? 'Copied!' : 'Copy Key'}
                                      </button>
                                      <button
                                        type="button"
                                        className="link-btn"
                                        title="Local organizer preview: opens the Participant tab on this device with this key"
                                        aria-label={`Local participant-view preview for ${p.name}`}
                                        onClick={() => {
                                          lookupSeqRef.current += 1;
                                          setLookupBusy(false);
                                          setLockBusy(false);
                                          setLookupExchangeId(exchange.id);
                                          setParticipantToken(issuedTokens[p.id]);
                                          setAssignmentView(null);
                                          setPreviewParticipant({
                                            exchangeId: exchange.id,
                                            participantId: p.id
                                          });
                                          setActiveTab('participant');
                                          setActiveSection('participant');
                                        }}
                                      >
                                        Local preview: Open gift box →
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </InteractiveGiftCard>
                            );
                          })}
                        </div>
                      </div>

                      {/* Exclusions */}
                      <div>
                        <h3>Who Shouldn&apos;t Get Each Other? ({exchange.exclusions.length})</h3>
                        {canEditSetup && exchange.participants.length >= 2 && (
                          <form onSubmit={handleAddExclusion} className="inline-form" style={{ marginBottom: 10 }}>
                            <select value={exclGiver} onChange={e => setExclGiver(e.target.value)} aria-label="First friend" disabled={exclusionBusy} required>
                              <option value="">Pick friend...</option>
                              {exchange.participants.map(p => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                            </select>
                            <select value={exclRecipient} onChange={e => setExclRecipient(e.target.value)} aria-label="Blocked friend" disabled={exclusionBusy} required>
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
                                disabled={exclusionBusy}
                              />
                              Both ways
                            </label>
                            <button type="submit" className="btn-stitched-cream" disabled={exclusionBusy}>
                              {exclusionBusy ? 'Saving...' : 'Block Pair'}
                            </button>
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
                                    disabled={exclusionBusy}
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
                          key={exchange.id}
                          participants={exchange.participants}
                          samples={drawSamples}
                          onSamplesChange={setDrawSamples}
                          canDraw={exchange.status === 'ready_for_draw'}
                          drawMetadata={exchange.drawMetadata}
                          onExecuteDraw={handleGenerateDraw}
                        />

                        <div className="btn-group" style={{ marginTop: 12 }}>
                          {(exchange.status === 'draw_generated' || exchange.status === 'repair_completed') && (
                            <button
                              type="button"
                              className="btn-stitched-green"
                              onClick={() => void handleActivate()}
                              disabled={activateBusy}
                            >
                              {activateBusy ? 'Starting...' : 'Start Shopping!'}
                            </button>
                          )}
                          {(exchange.status === 'draw_generated' ||
                            exchange.status === 'active' ||
                            exchange.status === 'repair_completed') &&
                            !completeConfirming && (
                              <button
                                type="button"
                                className="btn-stitched-cream"
                                onClick={() => {
                                  clearMessages();
                                  setCompleteConfirming(true);
                                }}
                                disabled={completeBusy}
                              >
                                Finish Party
                              </button>
                            )}
                        </div>

                        {completeConfirming &&
                          (exchange.status === 'draw_generated' ||
                            exchange.status === 'active' ||
                            exchange.status === 'repair_completed') && (
                            <div
                              className="meta-box"
                              role="group"
                              aria-label="Confirm exchange completion"
                              style={{ marginTop: 12 }}
                            >
                              <div className="status-warn">
                                <strong>Confirm finishing party:</strong> Completing the exchange ends further management actions (no more dropouts, repairs, or gift lock updates).
                              </div>
                              <div className="btn-group" style={{ marginTop: 8 }}>
                                <button
                                  type="button"
                                  className="btn-danger"
                                  onClick={() => void handleComplete()}
                                  disabled={completeBusy}
                                >
                                  {completeBusy ? 'Finishing...' : 'Confirm Finish Party'}
                                </button>
                                <button
                                  type="button"
                                  className="btn-stitched-cream"
                                  onClick={() => setCompleteConfirming(false)}
                                  disabled={completeBusy}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}

                        {exchange.status === 'repair_failed' && (
                          <div
                            className="meta-box"
                            role="region"
                            aria-label="Repair failure recovery"
                            style={{ marginTop: 12 }}
                          >
                            <div className="status-warn">
                              <strong>Automatic repair failed.</strong> Reset this exchange back to pre-draw setup so you can adjust rules and generate a new draw.
                            </div>
                            <p className="small muted">
                              Warning: resetting returns the swap to pre-draw setup and clears all current assignments and gift locks.
                            </p>
                            {!recoverConfirming ? (
                              <div className="btn-group">
                                <button
                                  type="button"
                                  className="btn-danger"
                                  onClick={() => {
                                    clearMessages();
                                    setRecoverConfirming(true);
                                  }}
                                  disabled={recoverBusy}
                                >
                                  Reset &amp; Re-draw Exchange
                                </button>
                              </div>
                            ) : (
                              <div className="stack" style={{ marginTop: 8 }}>
                                <p className="small">
                                  <strong>Confirm reset:</strong> Clear existing assignments and gift locks and return to pre-draw setup?
                                </p>
                                <div className="btn-group">
                                  <button
                                    type="button"
                                    className="btn-danger"
                                    onClick={() => void handleRecoverFromRepairFailure()}
                                    disabled={recoverBusy}
                                  >
                                    {recoverBusy ? 'Resetting...' : 'Confirm Reset & Re-draw'}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-stitched-cream"
                                    onClick={() => setRecoverConfirming(false)}
                                    disabled={recoverBusy}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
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
                        onChange={e => {
                          lookupSeqRef.current += 1;
                          setLookupBusy(false);
                          setLockBusy(false);
                          setLookupExchangeId(e.target.value);
                          setPreviewParticipant(null);
                        }}
                        placeholder="Swap ID"
                        required
                      />
                    </label>
                    <label>
                      Your Private Token
                      <input
                        type="password"
                        value={participantToken}
                        onChange={e => {
                          lookupSeqRef.current += 1;
                          setLookupBusy(false);
                          setLockBusy(false);
                          setParticipantToken(e.target.value);
                          setPreviewParticipant(null);
                        }}
                        placeholder="Paste your private token"
                        autoComplete="off"
                        required
                      />
                    </label>
                    <button type="submit" className="btn-stitched-red" data-cursor="OPEN" disabled={lookupBusy}>
                      {lookupBusy ? 'Opening...' : '🎁 Find My Gift Box'}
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

                {liveBenchmarksMode === 'available' ? (
                  <form onSubmit={handleRunBenchmark} className="inline-form" style={{ margin: '16px 0' }}>
                    <label className="small">
                      Test Runs
                      <input type="number" min={1} max={500} value={benchTrials} onChange={e => setBenchTrials(Number(e.target.value))} />
                    </label>
                    <label className="small">
                      Friends
                      <input type="number" min={3} max={25} value={benchParticipants} onChange={e => setBenchParticipants(Number(e.target.value))} />
                    </label>
                    <label className="small">
                      Draw Tries
                      <input type="number" min={1} max={300} value={benchSamples} onChange={e => setBenchSamples(Number(e.target.value))} />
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
                ) : (
                  <div className="meta-box small" role="status" style={{ margin: '16px 0' }}>
                    {liveBenchmarksMode === 'unknown' ? (
                      <p className="muted">Checking whether live benchmark runs are enabled on this server...</p>
                    ) : liveBenchmarksMode === 'admin_only' ? (
                      <p>
                        <strong>Live benchmark runs require an admin API token</strong> on this deployment and cannot be triggered from the public browser interface. The measured benchmark report below remains available.
                      </p>
                    ) : (
                      <p>
                        <strong>Live benchmark runs are disabled in production</strong> to protect server resources from public compute abuse. The measured benchmark report below remains available.
                      </p>
                    )}
                  </div>
                )}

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
