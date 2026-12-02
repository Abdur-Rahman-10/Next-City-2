import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Copy,
  Crosshair,
  HardDrive,
  LayoutGrid,
  Play,
  Shield,
  Sliders,
  UserCheck,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  BrMatchMode,
  MODE_MAX_TEAM_SIZE,
} from '../../shared/brProtocol';
import { CharacterOutfitId } from '../game/characterTextures';
import { EngineSettings } from '../game/NextCityEngine';
import { EquippedWeaponId, WEAPON_SPECS } from '../game/weapons';
import { MultiplayerSnapshotEvent } from '../network/multiplayerClient';
import { GRAPHICS_PROFILES, GraphicsProfileId } from '../spec/androidSpec';

interface LobbyModalProps {
  settings: EngineSettings;
  matchMode: BrMatchMode;
  fillAiTeammates: boolean;
  showcaseWeapon: EquippedWeaponId;
  multiplayerState: MultiplayerSnapshotEvent;
  driveSynced: boolean;
  onChangeMode: (mode: BrMatchMode) => void;
  onToggleFillAi: (fill: boolean) => void;
  onPreviewWeapon: (weapon: EquippedWeaponId) => void;
  onUpdateSettings: (patch: Partial<EngineSettings>) => void;
  onStartMatch: (online: boolean) => void;
  onOpenControls: () => void;
  onOpenHudEditor: () => void;
  onOpenBenchmark: () => void;
  onOpenDrive: () => void;
  onConnectOnline: (callsign: string) => Promise<void>;
  onSendFriendRequest: (target: string) => Promise<{ ok: boolean; error?: string }>;
  onRespondFriendRequest: (requestId: string, accept: boolean) => Promise<void>;
  onCreateSquad: (mode: BrMatchMode) => Promise<void>;
  onJoinSquad: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onInviteFriend: (friendId: string) => Promise<{ ok: boolean; error?: string }>;
  onRespondSquadInvite: (inviteId: string, accept: boolean) => Promise<void>;
  onSetSquadReady: (ready: boolean) => Promise<void>;
  onLeaveSquad: () => Promise<void>;
}

const OUTFITS: { id: CharacterOutfitId; label: string }[] = [
  { id: 'grove_classic', label: 'Grove Tank' },
  { id: 'coastal_aloha', label: 'Coastal Aloha' },
  { id: 'street_overshirt', label: 'Street Green' },
];

const SHOWCASE_WEAPONS: EquippedWeaponId[] = ['pistol', 'rifle', 'smg', 'shotgun', 'sniper'];
const PROFILES: GraphicsProfileId[] = ['low', 'medium', 'high', 'ultra'];
const MODES: { id: BrMatchMode; label: string; cap: number }[] = [
  { id: 'solo', label: 'Solo', cap: 1 },
  { id: 'duo', label: 'Duo', cap: 2 },
  { id: 'squad', label: 'Squad', cap: 4 },
];

export const LobbyModal: React.FC<LobbyModalProps> = ({
  settings,
  matchMode,
  fillAiTeammates,
  showcaseWeapon,
  multiplayerState,
  driveSynced,
  onChangeMode,
  onToggleFillAi,
  onPreviewWeapon,
  onUpdateSettings,
  onStartMatch,
  onOpenControls,
  onOpenHudEditor,
  onOpenBenchmark,
  onOpenDrive,
  onConnectOnline,
  onSendFriendRequest,
  onRespondFriendRequest,
  onCreateSquad,
  onJoinSquad,
  onInviteFriend,
  onRespondSquadInvite,
  onSetSquadReady,
  onLeaveSquad,
}) => {
  const [callsignInput, setCallsignInput] = useState(multiplayerState.callsign || 'Operator-01');
  const [friendTarget, setFriendTarget] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [socialMsg, setSocialMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<'loadout' | 'squad'>('squad');
  const [copiedCode, setCopiedCode] = useState(false);

  const isConnected = multiplayerState.status === 'connected';
  const squad = multiplayerState.squad;
  const effectiveMaxSlots = MODE_MAX_TEAM_SIZE[squad?.mode ?? matchMode];
  const humanMembers = squad?.members ?? [
    {
      playerId: multiplayerState.playerId,
      callsign: callsignInput.trim() || 'Operator-01',
      outfit: settings.outfit,
      ready: true,
      isLeader: true,
      online: true,
      isAi: false,
    },
  ];
  const selfMember = squad?.members.find((m) => m.playerId === multiplayerState.playerId);

  const handleCopyCode = () => {
    if (!squad?.inviteCode) return;
    navigator.clipboard?.writeText(squad.inviteCode).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        {/* Left Floating Battle Royale Lobby Panel (Hero Squad visible on Right/Center 3D stage) */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto flex w-full max-w-md flex-col rounded-xl border border-slate-700/80 bg-[#0b1019]/92 p-4 shadow-2xl"
        >
          {/* Brand Header & Online Connection Pill */}
          <div className="flex items-center justify-between gap-2">
            <svg
              viewBox="0 0 360 54"
              className="h-8 w-auto"
              role="img"
              aria-label="NEXT CITY"
            >
              <polygon points="4,46 18,8 30,8 16,46" fill="#38bdf8" />
              <polygon points="24,46 38,8 46,8 32,46" fill="#f59e0b" />
              <text
                x="62"
                y="40"
                fill="#f8fafc"
                fontFamily="Chakra Petch, sans-serif"
                fontWeight="700"
                fontSize="36"
                letterSpacing="4"
              >
                NEXT CITY
              </text>
            </svg>

            <button
              type="button"
              onClick={() => void onConnectOnline(callsignInput)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                isConnected
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-sky-500/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
              }`}
            >
              {isConnected ? (
                <>
                  <Wifi className="h-3.5 w-3.5" />
                  <span>Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Go Online</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
            <span>50-Player Battle Royale · 3.2 km Island</span>
            <span className="font-mono-tabular text-sky-300">
              {matchMode.toUpperCase()} · {effectiveMaxSlots}P Team
            </span>
          </div>

          {/* Mode Selector: Solo / Duo / Squad */}
          <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-lg border border-slate-800 bg-slate-900 p-1">
            {MODES.map((m) => {
              const active = (squad?.mode ?? matchMode) === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeMode(m.id)}
                  className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {m.label} ({m.cap})
                </button>
              );
            })}
          </div>

          {/* Lobby Sub-Tabs: Squad & Friends vs Character & Gear */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 border-b border-slate-800 pb-2">
            <button
              type="button"
              onClick={() => setTab('squad')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                tab === 'squad'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="h-3.5 w-3.5 text-sky-400" />
              <span>Team &amp; Friends</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('loadout')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                tab === 'loadout'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Shield className="h-3.5 w-3.5 text-amber-400" />
              <span>Gear &amp; Graphics</span>
            </button>
          </div>

          {tab === 'squad' ? (
            <div className="mt-3 space-y-3">
              {/* Roster Slots (Human Members + AI Auto-Fill Preview) */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-300">
                    Squad Roster ({humanMembers.length}/{effectiveMaxSlots})
                  </span>
                  {effectiveMaxSlots > 1 && (
                    <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                      <input
                        type="checkbox"
                        checked={fillAiTeammates}
                        onChange={(e) => onToggleFillAi(e.target.checked)}
                        className="h-3.5 w-3.5 accent-sky-500"
                      />
                      <span>Auto-Fill AI Teammates</span>
                    </label>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {Array.from({ length: effectiveMaxSlots }).map((_, idx) => {
                    const member = humanMembers[idx];
                    const showAi = !member && fillAiTeammates && effectiveMaxSlots > 1;
                    return (
                      <div
                        key={`slot-${idx}`}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                          member
                            ? 'border-sky-500/40 bg-slate-900/95 text-white'
                            : showAi
                            ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                            : 'border-dashed border-slate-800 bg-slate-900/40 text-slate-500'
                        }`}
                      >
                        <div className="min-w-0 truncate">
                          <div className="truncate font-semibold">
                            {member
                              ? member.callsign
                              : showAi
                              ? `AI Wingman ${idx}`
                              : `Empty Slot ${idx + 1}`}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {member
                              ? member.isLeader
                                ? 'Leader'
                                : 'Member'
                              : showAi
                              ? 'Tactical Bot Fill'
                              : 'Invite Friend'}
                          </div>
                        </div>
                        {(member?.ready || showAi) && (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Create / Join / Ready Squad Controls */}
              <div className="flex flex-wrap items-center gap-1.5">
                {!squad ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void onCreateSquad(matchMode)}
                      className="rounded-lg border border-sky-500/50 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/25"
                    >
                      Create Team
                    </button>
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Code"
                      maxLength={8}
                      className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono-tabular text-[11px] text-white placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await onJoinSquad(joinCodeInput.trim());
                        setSocialMsg(r.ok ? 'Joined squad.' : r.error ?? 'Failed to join');
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-800"
                    >
                      Join
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-tabular text-[11px] font-semibold text-amber-300 hover:bg-slate-800"
                    >
                      <Copy className="h-3 w-3" />
                      <span>{copiedCode ? 'Copied!' : `Code: ${squad.inviteCode}`}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onSetSquadReady(!(selfMember?.ready ?? false))}
                      className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                        selfMember?.ready
                          ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                          : 'border-slate-700 bg-slate-900 text-slate-200'
                      }`}
                    >
                      <UserCheck className="h-3 w-3" />
                      <span>{selfMember?.ready ? 'Ready' : 'Mark Ready'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onLeaveSquad()}
                      className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                    >
                      Leave
                    </button>
                  </>
                )}
              </div>

              {/* Friends & Squad Invites */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={callsignInput}
                    onChange={(e) => setCallsignInput(e.target.value)}
                    placeholder="Callsign"
                    maxLength={20}
                    className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white"
                  />
                  <input
                    type="text"
                    value={friendTarget}
                    onChange={(e) => setFriendTarget(e.target.value)}
                    placeholder="Friend Callsign"
                    maxLength={24}
                    className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!friendTarget.trim()) return;
                      const res = await onSendFriendRequest(friendTarget.trim());
                      setSocialMsg(res.ok ? 'Friend request sent.' : res.error ?? 'Request failed');
                      if (res.ok) setFriendTarget('');
                    }}
                    className="flex items-center gap-1 rounded bg-sky-500 px-2 py-1 text-[11px] font-semibold text-slate-950 hover:bg-sky-400"
                  >
                    <UserPlus className="h-3 w-3" />
                    <span>Add</span>
                  </button>
                </div>

                {socialMsg && (
                  <div className="mt-1.5 text-[11px] text-sky-300">{socialMsg}</div>
                )}

                {multiplayerState.incomingRequests.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {multiplayerState.incomingRequests.map((req) => (
                      <div
                        key={req.requestId}
                        className="flex items-center justify-between rounded bg-slate-950/90 px-2 py-1 text-[11px]"
                      >
                        <span className="text-slate-200">
                          Friend request: <strong>{req.fromCallsign}</strong>
                        </span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => void onRespondFriendRequest(req.requestId, true)}
                            className="rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold text-slate-950"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRespondFriendRequest(req.requestId, false)}
                            className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {multiplayerState.squadInvites.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {multiplayerState.squadInvites.map((inv) => (
                      <div
                        key={inv.inviteId}
                        className="flex items-center justify-between rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px]"
                      >
                        <span className="text-amber-200">
                          {inv.fromCallsign} invited you ({inv.mode.toUpperCase()})
                        </span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => void onRespondSquadInvite(inv.inviteId, true)}
                            className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold text-slate-950"
                          >
                            Join
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRespondSquadInvite(inv.inviteId, false)}
                            className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {multiplayerState.friends.length > 0 && (
                  <div className="mt-2 max-h-24 space-y-1 overflow-y-auto">
                    {multiplayerState.friends.map((f) => (
                      <div
                        key={f.playerId}
                        className="flex items-center justify-between rounded bg-slate-950/70 px-2 py-1 text-[11px]"
                      >
                        <span className="text-slate-200">
                          {f.callsign}{' '}
                          <span className="text-[10px] text-emerald-400">({f.status})</span>
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await onInviteFriend(f.playerId);
                            setSocialMsg(
                              r.ok ? `Invited ${f.callsign}` : r.error ?? 'Create a squad first'
                            );
                          }}
                          className="rounded border border-sky-500/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/25"
                        >
                          Invite
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {/* Character Outfit Selector */}
              <div>
                <div className="mb-1 text-[11px] font-medium text-slate-400">Character Outfit</div>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
                  {OUTFITS.map((o) => {
                    const active = settings.outfit === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => onUpdateSettings({ outfit: o.id })}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-amber-500 font-semibold text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Showcase Weapon Selector */}
              <div>
                <div className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                  <Crosshair className="h-3 w-3 text-sky-400" />
                  <span>Showcase Equipment</span>
                </div>
                <div className="grid grid-cols-5 gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
                  {SHOWCASE_WEAPONS.map((wid) => {
                    const active = showcaseWeapon === wid;
                    return (
                      <button
                        key={wid}
                        type="button"
                        onClick={() => onPreviewWeapon(wid)}
                        className={`rounded-md px-1.5 py-1 text-[10px] font-medium transition-colors ${
                          active
                            ? 'bg-sky-500 font-semibold text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {WEAPON_SPECS[wid].shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Graphics Profile Selector */}
              <div>
                <div className="mb-1 text-[11px] font-medium text-slate-400">
                  Scalability Profile
                </div>
                <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
                  {PROFILES.map((pid) => {
                    const active = settings.profile === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            profile: pid,
                            fpsCap: GRAPHICS_PROFILES[pid].recommendedFps,
                            apiBackend: GRAPHICS_PROFILES[pid].preferredApi,
                          })
                        }
                        className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-emerald-500 font-semibold text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {GRAPHICS_PROFILES[pid].label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Start Match & Utility Toolbar */}
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onStartMatch(isConnected)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-bold tracking-wide text-slate-950 shadow-lg transition-colors hover:bg-sky-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>START MATCH ({matchMode.toUpperCase()})</span>
            </button>

            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={onOpenControls}
                className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
              >
                <Sliders className="h-3.5 w-3.5 text-emerald-400" />
                <span>Controls</span>
              </button>
              <button
                type="button"
                onClick={onOpenHudEditor}
                className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
              >
                <LayoutGrid className="h-3.5 w-3.5 text-sky-400" />
                <span>HUD</span>
              </button>
              <button
                type="button"
                onClick={onOpenBenchmark}
                className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
              >
                <Activity className="h-3.5 w-3.5 text-sky-400" />
                <span>Bench</span>
              </button>
              <button
                type="button"
                onClick={onOpenDrive}
                className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
              >
                <HardDrive className="h-3.5 w-3.5 text-amber-400" />
                <span>{driveSynced ? 'Synced' : 'Drive'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Top-Right Compact 3D Showcase Badge */}
        <div className="pointer-events-none hidden rounded-xl border border-slate-700/70 bg-[#0b1019]/85 px-4 py-2.5 text-right shadow-xl lg:block">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Active Showcase
          </div>
          <div className="mt-0.5 font-display text-base font-bold text-white">
            {callsignInput.trim() || 'Operator-01'}
          </div>
          <div className="text-xs text-slate-400">
            {OUTFITS.find((o) => o.id === settings.outfit)?.label} · {WEAPON_SPECS[showcaseWeapon].name}
          </div>
        </div>
      </div>

      {/* Bottom Keybind Hint Strip */}
      <div className="pointer-events-none flex justify-center">
        <div className="rounded-lg border border-slate-800 bg-[#0b1019]/90 px-4 py-1.5 text-center text-xs text-slate-300">
          Press Start Match for 20s Waiting Area · WASD Move · Click Viewport for Mouse Look · E Doors/Loot/Vehicles · M Tactical Map · Tab Bag
        </div>
      </div>
    </div>
  );
};
