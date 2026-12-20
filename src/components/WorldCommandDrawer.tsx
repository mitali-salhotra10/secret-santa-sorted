import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Eye,
  Gift,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldOff,
  Sparkles,
  Trees,
  UserMinus,
  UserPlus,
  X
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import type {
  ExchangeSummaryView,
  ExchangeView,
  ParticipantAssignmentView,
  RepairOutcomeView
} from '../client/api';
import { ExchangeHUD } from './ExchangeHUD';
import { GiftReveal } from './GiftReveal';
import { InteractiveGiftCard } from './InteractiveGiftCard';
import { NameShuffle } from './NameShuffle';

export type DrawerTab = 'organizer' | 'participant';

interface WorldCommandDrawerProps {
  activeTab: DrawerTab;
  onSelectTab: (tab: DrawerTab) => void;
  onOpenVillageStory?: () => void;
  showSavedFocus?: boolean;
  error: string | null;
  notice: string | null;
  clearMessages: () => void;

  // Swaps list & active swap
  exchanges: ExchangeSummaryView[];
  exchange: ExchangeView | null;
  organizerToken: string;
  onOrganizerTokenChange: (val: string) => void;
  freshHostCredential: {
    exchangeId: string;
    token: string;
    reason: 'created' | 'rotated';
  } | null;
  onDismissFreshHostCredential: () => void;
  copiedHostField: 'swapId' | 'hostToken' | null;
  onCopyHostField: (field: 'swapId' | 'hostToken', val: string, label: string) => Promise<void>;
  rotateOrganizerConfirming: boolean;
  setRotateOrganizerConfirming: (v: boolean) => void;
  rotateOrganizerBusy: boolean;
  onRotateOrganizerToken: () => Promise<void>;

  // Create & Reopen
  newName: string;
  setNewName: (v: string) => void;
  newDetails: string;
  setNewDetails: (v: string) => void;
  createBusy: boolean;
  onCreateExchange: (e: FormEvent) => Promise<void>;
  reopenExchangeId: string;
  setReopenExchangeId: (v: string) => void;
  reopenOrganizerToken: string;
  setReopenOrganizerToken: (v: string) => void;
  reopenBusy: boolean;
  onReopenExchange: (e: FormEvent) => Promise<void>;
  onSelectExchange: (id: string) => Promise<void>;

  // Participants & tokens
  canEditSetup: boolean;
  canTriggerDropout: boolean;
  participantName: string;
  setParticipantName: (v: string) => void;
  addParticipantBusy: boolean;
  onAddParticipant: (e: FormEvent) => Promise<void>;
  removingParticipantById: Record<string, boolean>;
  onRemoveParticipant: (id: string) => Promise<void>;
  issuedTokens: Record<string, string>;
  copiedTokenId: string | null;
  onCopyParticipantKey: (id: string, name: string, token: string) => Promise<void>;
  tokenActionBusyById: Record<string, 'rotate' | 'revoke'>;
  onRotateParticipantToken: (id: string, name: string) => Promise<void>;
  revokeConfirmingId: string | null;
  setRevokeConfirmingId: (id: string | null) => void;
  onRevokeParticipantToken: (id: string, name: string) => Promise<void>;
  dropoutConfirmingId: string | null;
  setDropoutConfirmingId: (id: string | null) => void;
  dropoutBusy: boolean;
  onDropout: (id: string) => Promise<void>;
  onPreviewParticipant: (exchangeId: string, participantId: string, token: string) => void;

  // Exclusions
  exclGiver: string;
  setExclGiver: (v: string) => void;
  exclRecipient: string;
  setExclRecipient: (v: string) => void;
  exclMutual: boolean;
  setExclMutual: (v: boolean) => void;
  exclusionBusy: boolean;
  onAddExclusion: (e: FormEvent) => Promise<void>;
  onRemoveExclusion: (g: string, r: string) => Promise<void>;

  // Draw, activate, complete, recover
  drawSamples: number;
  setDrawSamples: (v: number) => void;
  onGenerateDraw: () => Promise<void>;
  activateBusy: boolean;
  onActivate: () => Promise<void>;
  completeConfirming: boolean;
  setCompleteConfirming: (v: boolean) => void;
  completeBusy: boolean;
  onComplete: () => Promise<void>;
  recoverConfirming: boolean;
  setRecoverConfirming: (v: boolean) => void;
  recoverBusy: boolean;
  onRecoverFromRepairFailure: () => Promise<void>;
  repairOutcome: RepairOutcomeView | null;

  // Participant lookup
  lookupExchangeId: string;
  onChangeLookupExchangeId: (val: string) => void;
  participantToken: string;
  onChangeParticipantToken: (val: string) => void;
  lookupBusy: boolean;
  onFetchAssignment: (e: FormEvent) => Promise<void>;
  assignmentView: ParticipantAssignmentView | null;
  lockBusy: boolean;
  onToggleLock: (locked: boolean) => Promise<void>;
  onRevealChange?: (opened: boolean) => void;
}

export function WorldCommandDrawer(props: WorldCommandDrawerProps) {
  const {
    activeTab,
    onSelectTab,
    onOpenVillageStory,
    error,
    notice,
    clearMessages,
    exchanges,
    exchange,
    organizerToken,
    onOrganizerTokenChange,
    freshHostCredential,
    onDismissFreshHostCredential,
    copiedHostField,
    onCopyHostField,
    rotateOrganizerConfirming,
    setRotateOrganizerConfirming,
    rotateOrganizerBusy,
    onRotateOrganizerToken,
    newName,
    setNewName,
    newDetails,
    setNewDetails,
    createBusy,
    onCreateExchange,
    reopenExchangeId,
    setReopenExchangeId,
    reopenOrganizerToken,
    setReopenOrganizerToken,
    reopenBusy,
    onReopenExchange,
    onSelectExchange,
    canEditSetup,
    canTriggerDropout,
    participantName,
    setParticipantName,
    addParticipantBusy,
    onAddParticipant,
    removingParticipantById,
    onRemoveParticipant,
    issuedTokens,
    copiedTokenId,
    onCopyParticipantKey,
    tokenActionBusyById,
    onRotateParticipantToken,
    revokeConfirmingId,
    setRevokeConfirmingId,
    onRevokeParticipantToken,
    dropoutConfirmingId,
    setDropoutConfirmingId,
    dropoutBusy,
    onDropout,
    onPreviewParticipant,
    exclGiver,
    setExclGiver,
    exclRecipient,
    setExclRecipient,
    exclMutual,
    setExclMutual,
    exclusionBusy,
    onAddExclusion,
    onRemoveExclusion,
    drawSamples,
    setDrawSamples,
    onGenerateDraw,
    activateBusy,
    onActivate,
    completeConfirming,
    setCompleteConfirming,
    completeBusy,
    onComplete,
    recoverConfirming,
    setRecoverConfirming,
    recoverBusy,
    onRecoverFromRepairFailure,
    repairOutcome,
    lookupExchangeId,
    onChangeLookupExchangeId,
    participantToken,
    onChangeParticipantToken,
    lookupBusy,
    onFetchAssignment,
    assignmentView,
    lockBusy,
    onToggleLock,
    onRevealChange
  } = props;

  const [expandedGuestIds, setExpandedGuestIds] = useState<Record<string, boolean>>({});
  const nameById = new Map((exchange?.participants ?? []).map(p => [p.id, p.name]));

  function toggleGuestActions(id: string, currentlyExpanded: boolean) {
    setExpandedGuestIds(prev => ({ ...prev, [id]: !currentlyExpanded }));
  }

  return (
    <main id="workspace" className={`studio-container room-${activeTab}`}>
      {/* Architectural Hairline Room Selector */}
      <div className="studio-header-bar">
        <div className="drawer-tablist studio-tabs" role="tablist" aria-label="Workspace sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'organizer'}
            className={`drawer-tab-btn studio-tab ${activeTab === 'organizer' ? 'is-active' : ''}`}
            onClick={() => onSelectTab('organizer')}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Host a Swap</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'participant'}
            className={`drawer-tab-btn studio-tab ${activeTab === 'participant' ? 'is-active' : ''}`}
            onClick={() => onSelectTab('participant')}
          >
            <Gift size={14} aria-hidden="true" />
            <span>Open My Gift Box</span>
          </button>
        </div>

        {onOpenVillageStory && (
          <button
            type="button"
            className="btn-editorial-outline compact"
            onClick={onOpenVillageStory}
          >
            <Trees size={14} aria-hidden="true" />
            <span>{exchange ? 'View in 3D Village' : 'Explore 3D Story'}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="banner notice" role="status">
          {notice}
        </div>
      )}

      {/* =======================================================
          HOST ATELIER (EVERGREEN HERO + ANTIQUE CREAM LEDGER)
          ======================================================= */}
      {activeTab === 'organizer' && (
        <div className="studio-body">
          {!exchange && (
            <header className="atelier-evergreen-hero">
              <span className="eyebrow-gold mono-label">Organizer Atelier</span>
              <h1 className="atelier-hero-headline">
                Gather your circle. <em>Leave dropouts to us.</em>
              </h1>
              <p className="atelier-hero-copy">
                Create a festive Secret Santa ledger below, or reopen a saved swap using your Swap ID and private Host Token.
              </p>
            </header>
          )}

          {exchange && (
            <div className="studio-active-stack">
              <ExchangeHUD exchange={exchange} />

              {/* Host Vault & Credential Handoff */}
              <section className="editorial-sheet host-vault-sheet" aria-label="Host access and credentials">
                {freshHostCredential?.exchangeId === exchange.id ? (
                  <div
                    className="vault-handoff-banner"
                    role="region"
                    aria-label="Save organizer credentials"
                  >
                    <div className="vault-handoff-copy">
                      <strong>
                        {freshHostCredential.reason === 'created'
                          ? 'Save your Swap ID and Organizer Host Token now.'
                          : 'New Organizer Host Token issued — save it now.'}
                      </strong>
                      <p className="editorial-muted small">
                        {freshHostCredential.reason === 'created'
                          ? 'Your host token is shown only once and cannot be recovered if lost.'
                          : 'Your previous host token stopped working immediately.'}
                      </p>
                    </div>

                    <div className="vault-credential-grid">
                      <div className="credential-pill-row">
                        <span className="mono-label">Swap ID</span>
                        <code>{exchange.id}</code>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => void onCopyHostField('swapId', exchange.id, 'Swap ID')}
                        >
                          {copiedHostField === 'swapId' ? 'Copied Swap ID!' : 'Copy Swap ID'}
                        </button>
                      </div>
                      <div className="credential-pill-row">
                        <span className="mono-label">Host Token</span>
                        <code>{freshHostCredential.token}</code>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() =>
                            void onCopyHostField('hostToken', freshHostCredential.token, 'Host Token')
                          }
                        >
                          {copiedHostField === 'hostToken' ? 'Copied Host Token!' : 'Copy Host Token'}
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn-editorial-evergreen compact"
                      onClick={onDismissFreshHostCredential}
                    >
                      <Check size={14} aria-hidden="true" />
                      <span>I saved these</span>
                    </button>
                  </div>
                ) : (
                  <div className="host-meta-inline">
                    <div className="credential-inline-id">
                      <span className="mono-label">Swap ID</span>
                      <code>{exchange.id}</code>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => void onCopyHostField('swapId', exchange.id, 'Swap ID')}
                      >
                        {copiedHostField === 'swapId' ? 'Copied Swap ID!' : 'Copy Swap ID'}
                      </button>
                    </div>
                    <span className={`validation-inline ${exchange.rulesValid ? 'is-valid' : 'is-pending'}`}>
                      {exchange.rulesValid
                        ? canEditSetup
                          ? 'Rules balanced — ready for draw'
                          : 'Exclusion rules valid'
                        : exchange.validationReason}
                    </span>
                  </div>
                )}

                <div className="host-key-row">
                  <label className="editorial-field inline-key-field">
                    <span>Host Secret Key</span>
                    <input
                      type="password"
                      value={organizerToken}
                      onChange={e => onOrganizerTokenChange(e.target.value)}
                      placeholder="Paste host token to manage"
                      autoComplete="off"
                    />
                  </label>

                  <div className="btn-group">
                    <button
                      type="button"
                      className="btn-editorial-outline compact"
                      onClick={() => void onCopyHostField('hostToken', organizerToken, 'Host Token')}
                      disabled={!organizerToken.trim()}
                    >
                      <Copy size={14} aria-hidden="true" />
                      <span>{copiedHostField === 'hostToken' ? 'Copied Host Token!' : 'Copy Host Token'}</span>
                    </button>

                    {!rotateOrganizerConfirming && (
                      <button
                        type="button"
                        className="btn-editorial-outline compact"
                        onClick={() => {
                          clearMessages();
                          setRotateOrganizerConfirming(true);
                        }}
                        disabled={rotateOrganizerBusy || !organizerToken.trim()}
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                        <span>{rotateOrganizerBusy ? 'Rotating...' : 'Rotate Host Token'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {rotateOrganizerConfirming && (
                  <div className="confirm-editorial" role="group" aria-label="Confirm rotate host token">
                    <span className="small">
                      Rotate Organizer Host Token? Your current token stops working immediately.
                    </span>
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn-editorial-danger compact"
                        onClick={() => void onRotateOrganizerToken()}
                        disabled={rotateOrganizerBusy}
                      >
                        {rotateOrganizerBusy ? 'Rotating...' : 'Confirm Rotate'}
                      </button>
                      <button
                        type="button"
                        className="btn-editorial-outline compact"
                        onClick={() => setRotateOrganizerConfirming(false)}
                        disabled={rotateOrganizerBusy}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Two-Column Hairline Atelier Desk */}
              <div className="organizer-editorial-grid">
                {/* LEFT FOLIO: Guest Ledger & Private Key Sharing */}
                <section className="editorial-column ledger-column" aria-label="Guest roster">
                  <div className="section-heading-row">
                    <div>
                      <span className="mono-label">Folio I · Guest Ledger</span>
                      <h3>Participants ({exchange.participants.length})</h3>
                    </div>
                  </div>

                  {canEditSetup && (
                    <form onSubmit={onAddParticipant} className="inline-form editorial-inline-form">
                      <input
                        value={participantName}
                        onChange={e => setParticipantName(e.target.value)}
                        placeholder="Add friend's name"
                        aria-label="Friend's name"
                        disabled={addParticipantBusy}
                        required
                      />
                      <button type="submit" className="btn-editorial-evergreen" disabled={addParticipantBusy}>
                        <UserPlus size={15} aria-hidden="true" />
                        <span>{addParticipantBusy ? 'Adding...' : 'Invite Friend'}</span>
                      </button>
                    </form>
                  )}

                  {exchange.participants.length === 0 ? (
                    <p className="editorial-empty-note">
                      Add at least three participants to prepare Secret Santa pairings.
                    </p>
                  ) : (
                    <div className="roster-list">
                      {exchange.participants.map(p => {
                        const keyActionBusy = tokenActionBusyById[p.id];
                        const removeBusy = Boolean(removingParticipantById[p.id]);
                        const isOut = p.status === 'dropped_out';
                        const hasFreshKey = Boolean(issuedTokens[p.id]) && !isOut && !p.tokenRevoked;
                        const isExpanded =
                          expandedGuestIds[p.id] ??
                          (hasFreshKey ||
                            revokeConfirmingId === p.id ||
                            dropoutConfirmingId === p.id);

                        return (
                          <InteractiveGiftCard
                            key={p.id}
                            locked={p.giftLocked}
                            droppedOut={isOut}
                          >
                            <div className="roster-row-top">
                              <div className="roster-identity">
                                <span className="roster-monogram" aria-hidden="true">
                                  {p.name.trim().charAt(0).toUpperCase() || '?'}
                                </span>
                                <div>
                                  <strong className="roster-name">{p.name}</strong>
                                  <div className="pill-row">
                                    <span className={`editorial-pill ${isOut ? 'out' : 'pine'}`}>
                                      {isOut ? 'Left Village' : 'Active'}
                                    </span>
                                    {p.giftLocked && <span className="editorial-pill gold">Gift Bought</span>}
                                    {p.tokenRevoked && <span className="editorial-pill danger">Key Revoked</span>}
                                  </div>
                                </div>
                              </div>

                              <div className="roster-row-actions">
                                {!isOut && (
                                  <button
                                    type="button"
                                    className="btn-editorial-ghost compact"
                                    aria-expanded={isExpanded}
                                    onClick={() => toggleGuestActions(p.id, isExpanded)}
                                  >
                                    <KeyRound size={13} aria-hidden="true" />
                                    <span>Manage</span>
                                    <ChevronDown size={13} aria-hidden="true" />
                                  </button>
                                )}

                                {canEditSetup && (
                                  <button
                                    type="button"
                                    className="btn-editorial-outline compact"
                                    onClick={() => void onRemoveParticipant(p.id)}
                                    disabled={removeBusy || Boolean(keyActionBusy)}
                                  >
                                    {removeBusy ? 'Removing...' : 'Remove'}
                                  </button>
                                )}

                                {canTriggerDropout && !isOut && dropoutConfirmingId !== p.id && (
                                  <button
                                    type="button"
                                    className="btn-editorial-danger compact"
                                    onClick={() => {
                                      clearMessages();
                                      setRevokeConfirmingId(null);
                                      setDropoutConfirmingId(p.id);
                                    }}
                                    disabled={dropoutBusy || Boolean(keyActionBusy)}
                                  >
                                    <UserMinus size={13} aria-hidden="true" />
                                    <span>Dropped Out</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {isOut ? (
                              <p className="editorial-muted small" style={{ marginTop: 8 }}>
                                Left exchange — gift key deactivated.
                              </p>
                            ) : (
                              isExpanded && (
                                <div className="roster-drawer-panel">
                                  <div className="btn-group">
                                    <button
                                      type="button"
                                      className="btn-editorial-outline compact"
                                      onClick={() => void onRotateParticipantToken(p.id, p.name)}
                                      disabled={Boolean(keyActionBusy) || dropoutBusy || removeBusy}
                                    >
                                      <RefreshCw size={13} aria-hidden="true" />
                                      <span>{keyActionBusy === 'rotate' ? 'Rotating...' : 'Rotate Key'}</span>
                                    </button>
                                    {!p.tokenRevoked && revokeConfirmingId !== p.id && (
                                      <button
                                        type="button"
                                        className="btn-editorial-outline compact"
                                        onClick={() => {
                                          clearMessages();
                                          setDropoutConfirmingId(null);
                                          setRevokeConfirmingId(p.id);
                                        }}
                                        disabled={Boolean(keyActionBusy) || dropoutBusy || removeBusy}
                                      >
                                        <ShieldOff size={13} aria-hidden="true" />
                                        <span>Revoke Key</span>
                                      </button>
                                    )}
                                  </div>

                                  {issuedTokens[p.id] && (
                                    <div className="issued-key-box">
                                      <div className="issued-key-header">
                                        <span className="small">
                                          Share privately with {p.name}:{' '}
                                          <code>{issuedTokens[p.id]}</code>
                                        </span>
                                      </div>
                                      <div className="btn-group">
                                        <button
                                          type="button"
                                          className="btn-editorial-evergreen compact"
                                          onClick={() =>
                                            void onCopyParticipantKey(p.id, p.name, issuedTokens[p.id])
                                          }
                                        >
                                          <Copy size={13} aria-hidden="true" />
                                          <span>{copiedTokenId === p.id ? 'Copied!' : 'Copy Key'}</span>
                                        </button>
                                        <button
                                          type="button"
                                          className="link-btn"
                                          aria-label={`Local participant-view preview for ${p.name}`}
                                          onClick={() =>
                                            onPreviewParticipant(exchange.id, p.id, issuedTokens[p.id])
                                          }
                                        >
                                          <Eye size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} aria-hidden="true" />
                                          Open gift box (Local Preview) →
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {dropoutConfirmingId === p.id && canTriggerDropout && (
                                    <div
                                      className="confirm-editorial"
                                      role="group"
                                      aria-label={`Confirm dropout for ${p.name}`}
                                    >
                                      <span className="small">
                                        Mark {p.name} as dropped out? We will repair affected links while keeping bought gifts locked.
                                      </span>
                                      <div className="btn-group">
                                        <button
                                          type="button"
                                          className="btn-editorial-danger compact"
                                          onClick={() => void onDropout(p.id)}
                                          disabled={dropoutBusy}
                                        >
                                          {dropoutBusy ? 'Repairing...' : 'Confirm Dropout'}
                                        </button>
                                        <button
                                          type="button"
                                          className="btn-editorial-outline compact"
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
                                      className="confirm-editorial"
                                      role="group"
                                      aria-label={`Confirm revoke key for ${p.name}`}
                                    >
                                      <span className="small">
                                        Revoke {p.name}&apos;s key? They cannot open their Gift Box until rotated.
                                      </span>
                                      <div className="btn-group">
                                        <button
                                          type="button"
                                          className="btn-editorial-danger compact"
                                          onClick={() => void onRevokeParticipantToken(p.id, p.name)}
                                          disabled={Boolean(keyActionBusy)}
                                        >
                                          {keyActionBusy === 'revoke' ? 'Revoking...' : 'Confirm Revoke'}
                                        </button>
                                        <button
                                          type="button"
                                          className="btn-editorial-outline compact"
                                          onClick={() => setRevokeConfirmingId(null)}
                                          disabled={Boolean(keyActionBusy)}
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )
                            )}
                          </InteractiveGiftCard>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* RIGHT FOLIO: Smart Draw, Lifecycle & Rules */}
                <div className="studio-side-stack">
                  <section className="editorial-column" aria-label="Draw and lifecycle controls">
                    <span className="mono-label">Folio II · Draw &amp; Repair</span>
                    <h3>Matching &amp; Lifecycle</h3>

                    <NameShuffle
                      key={exchange.id}
                      participants={exchange.participants}
                      samples={drawSamples}
                      onSamplesChange={setDrawSamples}
                      canDraw={exchange.status === 'ready_for_draw'}
                      drawMetadata={exchange.drawMetadata}
                      onExecuteDraw={onGenerateDraw}
                    />

                    <div className="btn-group" style={{ marginTop: 14 }}>
                      {(exchange.status === 'draw_generated' || exchange.status === 'repair_completed') && (
                        <button
                          type="button"
                          className="btn-editorial-evergreen"
                          onClick={() => void onActivate()}
                          disabled={activateBusy}
                        >
                          {activateBusy ? 'Starting...' : 'Start Shopping'}
                        </button>
                      )}
                      {(exchange.status === 'draw_generated' ||
                        exchange.status === 'active' ||
                        exchange.status === 'repair_completed') &&
                        !completeConfirming && (
                          <button
                            type="button"
                            className="btn-editorial-outline"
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
                        <div className="confirm-editorial" role="group" aria-label="Confirm exchange completion">
                          <span className="small">
                            Finish this exchange? Dropouts, repairs, and gift lock edits will end permanently.
                          </span>
                          <div className="btn-group">
                            <button
                              type="button"
                              className="btn-editorial-danger compact"
                              onClick={() => void onComplete()}
                              disabled={completeBusy}
                            >
                              {completeBusy ? 'Finishing...' : 'Confirm Finish Party'}
                            </button>
                            <button
                              type="button"
                              className="btn-editorial-outline compact"
                              onClick={() => setCompleteConfirming(false)}
                              disabled={completeBusy}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                    {repairOutcome && (
                      <div
                        className={`repair-outcome-box ${repairOutcome.success ? 'is-ok' : 'is-fail'}`}
                        role="status"
                      >
                        <strong>
                          {repairOutcome.success
                            ? `HO HO, FIXED! (${repairOutcome.changedGiversCount} giver reassigned)`
                            : 'Automatic repair blocked'}
                        </strong>
                        <p className="editorial-muted small">
                          {repairOutcome.success
                            ? `Replaced route cleanly after ${repairOutcome.dropoutName} left. Locked gifts stayed protected.`
                            : repairOutcome.reason ?? 'Existing gift locks prevent an automatic repair.'}
                        </p>
                      </div>
                    )}

                    {exchange.status === 'repair_failed' && (
                      <div className="confirm-editorial danger-tint" role="region" aria-label="Repair failure recovery">
                        <div className="lock-title-row">
                          <ShieldAlert size={16} aria-hidden="true" />
                          <strong>Automatic repair failed.</strong>
                        </div>
                        <p className="small editorial-muted">
                          Resetting returns to pre-draw setup and clears current assignments and gift locks so you can adjust exclusions or participants and generate a fresh draw.
                        </p>
                        {!recoverConfirming ? (
                          <button
                            type="button"
                            className="btn-editorial-danger compact"
                            onClick={() => {
                              clearMessages();
                              setRecoverConfirming(true);
                            }}
                            disabled={recoverBusy}
                          >
                            Reset &amp; Re-draw Exchange
                          </button>
                        ) : (
                          <div className="btn-group">
                            <button
                              type="button"
                              className="btn-editorial-danger compact"
                              onClick={() => void onRecoverFromRepairFailure()}
                              disabled={recoverBusy}
                            >
                              {recoverBusy ? 'Resetting...' : 'Confirm Reset & Re-draw'}
                            </button>
                            <button
                              type="button"
                              className="btn-editorial-outline compact"
                              onClick={() => setRecoverConfirming(false)}
                              disabled={recoverBusy}
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </section>

                  <section className="editorial-column editorial-rule-top" aria-label="Exclusion rules">
                    <span className="mono-label">Exclusion Rules</span>
                    <h3>Restricted Pairs ({exchange.exclusions.length})</h3>
                    {canEditSetup && exchange.participants.length >= 2 && (
                      <form onSubmit={onAddExclusion} className="stack">
                        <div className="inline-form">
                          <select
                            value={exclGiver}
                            onChange={e => setExclGiver(e.target.value)}
                            aria-label="First friend"
                            disabled={exclusionBusy}
                            required
                          >
                            <option value="">From...</option>
                            {exchange.participants.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                          <select
                            value={exclRecipient}
                            onChange={e => setExclRecipient(e.target.value)}
                            aria-label="Blocked friend"
                            disabled={exclusionBusy}
                            required
                          >
                            <option value="">Cannot gift...</option>
                            {exchange.participants.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="meta-row">
                          <label className="checkbox-row">
                            <input
                              type="checkbox"
                              checked={exclMutual}
                              onChange={e => setExclMutual(e.target.checked)}
                              disabled={exclusionBusy}
                            />
                            <span>Both directions</span>
                          </label>
                          <button type="submit" className="btn-editorial-outline compact" disabled={exclusionBusy}>
                            {exclusionBusy ? 'Saving...' : 'Block Pair'}
                          </button>
                        </div>
                      </form>
                    )}

                    {exchange.exclusions.length > 0 && (
                      <ul className="clean-chip-list">
                        {exchange.exclusions.map(rule => (
                          <li key={`${rule.giverId}->${rule.recipientId}`} className="exclusion-chip">
                            <span>
                              {nameById.get(rule.giverId) ?? rule.giverId} →{' '}
                              {nameById.get(rule.recipientId) ?? rule.recipientId}
                            </span>
                            {canEditSetup && (
                              <button
                                type="button"
                                className="chip-remove-btn"
                                aria-label="Remove exclusion"
                                onClick={() => void onRemoveExclusion(rule.giverId, rule.recipientId)}
                                disabled={exclusionBusy}
                              >
                                <X size={13} />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <details className="editorial-column editorial-rule-top accordion-sheet">
                    <summary className="accordion-summary">
                      <span className="mono-label">Exchange Chronicle ({exchange.events.length})</span>
                      <ChevronDown size={15} aria-hidden="true" />
                    </summary>
                    <ul className="clean-list" style={{ marginTop: 12 }}>
                      {[...exchange.events].reverse().map(evt => (
                        <li key={evt.id} className="clean-list-row small">
                          <span>{evt.message}</span>
                          <code>{new Date(evt.timestamp).toLocaleTimeString()}</code>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              </div>
            </div>
          )}

          {/* Create / Reopen / Saved Swaps — Open Hairline Folio */}
          <div id="saved-swaps-section" className="studio-hub-grid">
            <section className="editorial-hub-col" aria-label="Create new village">
              <span className="mono-label">01 · New Exchange</span>
              <h3>Create a Swap</h3>
              <form onSubmit={onCreateExchange} className="stack">
                <label className="editorial-field">
                  <span>Swap Name</span>
                  <input
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    placeholder="e.g. Cozy House Swap"
                    required
                  />
                </label>
                <label className="editorial-field">
                  <span>Gift Limit or Note (optional)</span>
                  <input
                    value={newDetails}
                    onChange={e => setNewDetails(e.target.value)}
                    placeholder="e.g. $25 max · Exchange Dec 23"
                  />
                </label>
                <button type="submit" className="btn-editorial-cranberry" disabled={createBusy}>
                  <Plus size={15} aria-hidden="true" />
                  <span>{createBusy ? 'Creating...' : 'Create New Swap'}</span>
                </button>
              </form>
            </section>

            <section className="editorial-hub-col" aria-label="Open existing village">
              <span className="mono-label">02 · Returning Host</span>
              <h3>Open Existing Swap</h3>
              <p className="editorial-empty-note small">
                Reload a persisted swap after a refresh with its Swap ID and Host Token.
              </p>
              <form onSubmit={onReopenExchange} className="stack">
                <label className="editorial-field">
                  <span>Exchange ID</span>
                  <input
                    value={reopenExchangeId}
                    onChange={e => setReopenExchangeId(e.target.value)}
                    placeholder="Paste swap ID"
                    autoComplete="off"
                    required
                  />
                </label>
                <label className="editorial-field">
                  <span>Organizer Host Token</span>
                  <input
                    type="password"
                    value={reopenOrganizerToken}
                    onChange={e => setReopenOrganizerToken(e.target.value)}
                    placeholder="Paste organizer host token"
                    autoComplete="off"
                    required
                  />
                </label>
                <button type="submit" className="btn-editorial-evergreen" disabled={reopenBusy}>
                  <ArrowRight size={15} aria-hidden="true" />
                  <span>{reopenBusy ? 'Opening...' : 'Open Existing Swap'}</span>
                </button>
              </form>
            </section>

            <section className="editorial-hub-col" aria-label="Saved Swaps">
              <span className="mono-label">03 · Session Library</span>
              <h3>Saved Swaps ({exchanges.length})</h3>
              <p className="editorial-empty-note small">
                Quick-switch list kept in browser memory for this tab only. Refreshing clears it — use Open Existing
                Swap with your Swap ID and Host Token to reload any exchange.
              </p>
              {exchanges.length > 0 && (
                <ul className="clean-list">
                  {exchanges.map(item => (
                    <li key={item.id} className="exchange-list-item clean-list-row">
                      <div>
                        <strong>{item.name}</strong>
                        <div className="editorial-muted small">
                          {item.status.replace(/_/g, ' ')} · {item.activeParticipantCount}/{item.participantCount}{' '}
                          friends · <code>{item.id.slice(0, 8)}</code>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn-editorial-outline compact"
                        onClick={() => void onSelectExchange(item.id)}
                      >
                        Open
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* =======================================================
          PRIVATE GIFT CHAMBER (DEEP FESTIVE RED × ROYAL BLUE)
          ======================================================= */}
      {activeTab === 'participant' && (
        <div className="giftbox-sanctuary-wrap">
          {!assignmentView && (
            <header className="chamber-velvet-header">
              <span className="eyebrow-gold mono-label">Private Participant Sanctuary</span>
              <h1 className="chamber-hero-headline">
                Unseal your <em>gift chamber.</em>
              </h1>
              <p className="chamber-hero-copy">
                Enter the Swap ID and private token shared by your organizer. Your secret match lives strictly in browser memory.
              </p>
            </header>
          )}

          {assignmentView && (
            <GiftReveal
              assignment={assignmentView}
              onToggleLock={onToggleLock}
              lockBusy={lockBusy}
              onOpenedChange={onRevealChange}
            />
          )}

          <section className="ivory-chamber-lookup" aria-label="Private gift box lookup">
            <span className="mono-label lookup-kicker">
              {assignmentView ? 'Switch Guest or Exchange' : 'Sealed Invitation'}
            </span>
            <h3>{assignmentView ? 'Open Another Gift Box' : 'Unlock Your Assignment'}</h3>
            <form onSubmit={onFetchAssignment} className="chamber-lookup-form">
              <label className="editorial-field">
                <span>Swap ID</span>
                <input
                  value={lookupExchangeId}
                  onChange={e => onChangeLookupExchangeId(e.target.value)}
                  placeholder="Swap ID"
                  autoComplete="off"
                  required
                />
              </label>
              <label className="editorial-field">
                <span>Your Private Token</span>
                <input
                  type="password"
                  value={participantToken}
                  onChange={e => onChangeParticipantToken(e.target.value)}
                  placeholder="Paste your private token"
                  autoComplete="off"
                  required
                />
              </label>
              <button type="submit" className="btn-editorial-cranberry" disabled={lookupBusy}>
                <Lock size={15} aria-hidden="true" />
                <span>{lookupBusy ? 'Opening...' : 'Open My Gift Box'}</span>
              </button>
            </form>
          </section>
        </div>
      )}

      <footer className="studio-footer editorial-muted small">
        Secret Santa, Sorted · Server-enforced token isolation · 3D assets by Kenney (CC0)
      </footer>
    </main>
  );
}
