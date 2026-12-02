import crypto from 'node:crypto';
import {
  MODE_MAX_TEAM_SIZE,
  MAX_SQUAD_SIZE,
  type BrMatchMode,
  type FriendRequestItem,
  type FriendSummary,
  type PlayerPresenceStatus,
  type SquadInviteItem,
  type SquadMemberState,
  type SquadState,
} from '../shared/brProtocol.ts';
import { sanitizeCallsign, sanitizeOutfit, type SessionTokenPayload } from './auth.ts';

interface PlayerRecord {
  playerId: string;
  callsign: string;
  outfit: 'grove_classic' | 'coastal_aloha' | 'street_overshirt';
  status: PlayerPresenceStatus;
  squadId: string | null;
  matchId: string | null;
  friends: Set<string>;
}

interface InternalSquad {
  squadId: string;
  inviteCode: string;
  mode: BrMatchMode;
  maxMembers: number;
  leaderId: string;
  memberIds: string[];
  readyByPlayer: Map<string, boolean>;
  matchId: string | null;
}

export class SocialCoordinator {
  private players = new Map<string, PlayerRecord>();
  private friendRequests = new Map<string, FriendRequestItem>();
  private squads = new Map<string, InternalSquad>();
  private inviteCodeToSquadId = new Map<string, string>();
  private squadInvites = new Map<string, SquadInviteItem & { toPlayerId: string }>();

  public upsertPlayerFromSession(session: SessionTokenPayload, online = true): PlayerRecord {
    const existing = this.players.get(session.playerId);
    if (existing) {
      existing.callsign = sanitizeCallsign(session.callsign);
      existing.outfit = sanitizeOutfit(session.outfit);
      if (online && existing.status === 'offline') {
        existing.status = existing.matchId ? 'in_match' : existing.squadId ? 'in_lobby' : 'online';
      }
      return existing;
    }
    const created: PlayerRecord = {
      playerId: session.playerId,
      callsign: sanitizeCallsign(session.callsign),
      outfit: sanitizeOutfit(session.outfit),
      status: online ? 'online' : 'offline',
      squadId: null,
      matchId: null,
      friends: new Set<string>(),
    };
    this.players.set(session.playerId, created);
    return created;
  }

  public setPresence(playerId: string, status: PlayerPresenceStatus, matchId?: string | null): void {
    const p = this.players.get(playerId);
    if (!p) return;
    p.status = status;
    if (matchId !== undefined) {
      p.matchId = matchId;
    }
  }

  public updateProfile(playerId: string, callsign: string, outfit: string): void {
    const p = this.players.get(playerId);
    if (!p) return;
    p.callsign = sanitizeCallsign(callsign);
    p.outfit = sanitizeOutfit(outfit);
  }

  public getPlayer(playerId: string): PlayerRecord | null {
    return this.players.get(playerId) ?? null;
  }

  public findPlayerByCallsignOrId(query: string): PlayerRecord | null {
    const trimmed = query.trim();
    if (!trimmed) return null;
    const direct = this.players.get(trimmed);
    if (direct) return direct;
    const lower = trimmed.toLowerCase();
    for (const p of this.players.values()) {
      if (p.callsign.toLowerCase() === lower) return p;
    }
    return null;
  }

  public listFriends(playerId: string): FriendSummary[] {
    const me = this.players.get(playerId);
    if (!me) return [];
    const out: FriendSummary[] = [];
    for (const fid of me.friends) {
      const f = this.players.get(fid);
      if (f) {
        out.push({
          playerId: f.playerId,
          callsign: f.callsign,
          status: f.status,
          squadId: f.squadId,
        });
      }
    }
    return out;
  }

  public listIncomingFriendRequests(playerId: string): FriendRequestItem[] {
    const out: FriendRequestItem[] = [];
    for (const req of this.friendRequests.values()) {
      if (req.toPlayerId === playerId) out.push(req);
    }
    return out;
  }

  public sendFriendRequest(
    fromPlayerId: string,
    targetQuery: string
  ): { ok: true; request: FriendRequestItem } | { ok: false; error: string } {
    const from = this.players.get(fromPlayerId);
    if (!from) return { ok: false, error: 'Player profile not registered.' };
    const target = this.findPlayerByCallsignOrId(targetQuery);
    if (!target) return { ok: false, error: 'Target player not found online.' };
    if (target.playerId === fromPlayerId) {
      return { ok: false, error: 'Cannot add yourself as a friend.' };
    }
    if (from.friends.has(target.playerId)) {
      return { ok: false, error: 'Already in your friends list.' };
    }
    for (const existing of this.friendRequests.values()) {
      if (
        (existing.fromPlayerId === fromPlayerId && existing.toPlayerId === target.playerId) ||
        (existing.fromPlayerId === target.playerId && existing.toPlayerId === fromPlayerId)
      ) {
        return { ok: false, error: 'A friend request is already pending.' };
      }
    }
    const request: FriendRequestItem = {
      requestId: `fr-${crypto.randomBytes(6).toString('hex')}`,
      fromPlayerId: from.playerId,
      fromCallsign: from.callsign,
      toPlayerId: target.playerId,
      toCallsign: target.callsign,
      createdAtIso: new Date().toISOString(),
    };
    this.friendRequests.set(request.requestId, request);
    return { ok: true, request };
  }

  public respondFriendRequest(
    playerId: string,
    requestId: string,
    accept: boolean
  ): { ok: true; accepted: boolean; fromPlayerId: string } | { ok: false; error: string } {
    const req = this.friendRequests.get(requestId);
    if (!req || req.toPlayerId !== playerId) {
      return { ok: false, error: 'Friend request not found.' };
    }
    this.friendRequests.delete(requestId);
    if (accept) {
      const from = this.players.get(req.fromPlayerId);
      const to = this.players.get(req.toPlayerId);
      if (!from || !to) {
        return { ok: false, error: 'Player record unavailable.' };
      }
      from.friends.add(to.playerId);
      to.friends.add(from.playerId);
    }
    return { ok: true, accepted: accept, fromPlayerId: req.fromPlayerId };
  }

  public createSquad(
    leaderId: string,
    mode: BrMatchMode = 'squad'
  ): { ok: true; squad: SquadState } | { ok: false; error: string } {
    const leader = this.players.get(leaderId);
    if (!leader) return { ok: false, error: 'Player not found.' };
    if (leader.squadId) {
      this.leaveSquad(leaderId);
    }
    const clampedMax = Math.min(MAX_SQUAD_SIZE, MODE_MAX_TEAM_SIZE[mode]);
    const squadId = `sq-${crypto.randomBytes(6).toString('hex')}`;
    const inviteCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    const internal: InternalSquad = {
      squadId,
      inviteCode,
      mode,
      maxMembers: clampedMax,
      leaderId,
      memberIds: [leaderId],
      readyByPlayer: new Map([[leaderId, true]]),
      matchId: null,
    };
    this.squads.set(squadId, internal);
    this.inviteCodeToSquadId.set(inviteCode, squadId);
    leader.squadId = squadId;
    if (leader.status === 'online') leader.status = 'in_lobby';
    return { ok: true, squad: this.serializeSquad(internal) };
  }

  public getSquadForPlayer(playerId: string): SquadState | null {
    const p = this.players.get(playerId);
    if (!p?.squadId) return null;
    const sq = this.squads.get(p.squadId);
    return sq ? this.serializeSquad(sq) : null;
  }

  public getSquadMemberIds(playerId: string): string[] {
    const p = this.players.get(playerId);
    if (!p?.squadId) return [playerId];
    const sq = this.squads.get(p.squadId);
    return sq ? [...sq.memberIds] : [playerId];
  }

  public inviteFriendToSquad(
    fromPlayerId: string,
    toPlayerId: string
  ): { ok: true; invite: SquadInviteItem; toPlayerId: string } | { ok: false; error: string } {
    const from = this.players.get(fromPlayerId);
    const to = this.players.get(toPlayerId);
    if (!from || !to) return { ok: false, error: 'Player not found.' };
    if (!from.friends.has(toPlayerId)) {
      return { ok: false, error: 'You can only send direct invitations to players on your friends list.' };
    }
    if (!from.squadId) {
      this.createSquad(fromPlayerId, 'squad');
    }
    const sq = from.squadId ? this.squads.get(from.squadId) : null;
    if (!sq) return { ok: false, error: 'Unable to resolve active squad.' };
    if (sq.memberIds.length >= sq.maxMembers) {
      return { ok: false, error: `Squad is already full (max ${sq.maxMembers} players for ${sq.mode}).` };
    }
    if (sq.memberIds.includes(toPlayerId)) {
      return { ok: false, error: 'Friend is already in your squad.' };
    }

    const inviteId = `si-${crypto.randomBytes(6).toString('hex')}`;
    const invite: SquadInviteItem & { toPlayerId: string } = {
      inviteId,
      squadId: sq.squadId,
      mode: sq.mode,
      fromPlayerId: from.playerId,
      fromCallsign: from.callsign,
      toPlayerId,
      createdAtIso: new Date().toISOString(),
    };
    this.squadInvites.set(inviteId, invite);
    return {
      ok: true,
      toPlayerId,
      invite: {
        inviteId: invite.inviteId,
        squadId: invite.squadId,
        mode: invite.mode,
        fromPlayerId: invite.fromPlayerId,
        fromCallsign: invite.fromCallsign,
        createdAtIso: invite.createdAtIso,
      },
    };
  }

  public listSquadInvites(playerId: string): SquadInviteItem[] {
    const out: SquadInviteItem[] = [];
    for (const inv of this.squadInvites.values()) {
      if (inv.toPlayerId === playerId) {
        out.push({
          inviteId: inv.inviteId,
          squadId: inv.squadId,
          mode: inv.mode,
          fromPlayerId: inv.fromPlayerId,
          fromCallsign: inv.fromCallsign,
          createdAtIso: inv.createdAtIso,
        });
      }
    }
    return out;
  }

  public respondSquadInvite(
    playerId: string,
    inviteId: string,
    accept: boolean
  ): { ok: true; squad: SquadState | null } | { ok: false; error: string } {
    const inv = this.squadInvites.get(inviteId);
    if (!inv || inv.toPlayerId !== playerId) {
      return { ok: false, error: 'Squad invite not found.' };
    }
    this.squadInvites.delete(inviteId);
    if (!accept) {
      return { ok: true, squad: this.getSquadForPlayer(playerId) };
    }
    const res = this.addPlayerToSquad(playerId, inv.squadId);
    if (!res.ok) return res;
    return { ok: true, squad: res.squad };
  }

  public joinSquadByCode(
    playerId: string,
    inviteCode: string
  ): { ok: true; squad: SquadState } | { ok: false; error: string } {
    const sqId = this.inviteCodeToSquadId.get(inviteCode.trim().toUpperCase());
    if (!sqId) return { ok: false, error: 'Invalid squad invite code.' };
    return this.addPlayerToSquad(playerId, sqId);
  }

  private addPlayerToSquad(
    playerId: string,
    squadId: string
  ): { ok: true; squad: SquadState } | { ok: false; error: string } {
    const p = this.players.get(playerId);
    const sq = this.squads.get(squadId);
    if (!p || !sq) return { ok: false, error: 'Squad no longer exists.' };
    if (sq.memberIds.includes(playerId)) {
      return { ok: true, squad: this.serializeSquad(sq) };
    }
    if (sq.memberIds.length >= sq.maxMembers || sq.memberIds.length >= MAX_SQUAD_SIZE) {
      return { ok: false, error: `Squad is full (maximum ${sq.maxMembers} players).` };
    }
    if (p.squadId && p.squadId !== squadId) {
      this.leaveSquad(playerId);
    }
    sq.memberIds.push(playerId);
    sq.readyByPlayer.set(playerId, false);
    p.squadId = squadId;
    if (p.status === 'online') p.status = 'in_lobby';
    return { ok: true, squad: this.serializeSquad(sq) };
  }

  public setSquadReady(
    playerId: string,
    ready: boolean
  ): { ok: true; squad: SquadState } | { ok: false; error: string } {
    const p = this.players.get(playerId);
    if (!p?.squadId) return { ok: false, error: 'Player is not in a squad.' };
    const sq = this.squads.get(p.squadId);
    if (!sq) return { ok: false, error: 'Squad not found.' };
    sq.readyByPlayer.set(playerId, Boolean(ready));
    return { ok: true, squad: this.serializeSquad(sq) };
  }

  public leaveSquad(playerId: string): { affectedMemberIds: string[]; squad: SquadState | null } {
    const p = this.players.get(playerId);
    if (!p?.squadId) return { affectedMemberIds: [], squad: null };
    const sq = this.squads.get(p.squadId);
    p.squadId = null;
    if (p.status === 'in_lobby') p.status = 'online';
    if (!sq) return { affectedMemberIds: [], squad: null };

    sq.memberIds = sq.memberIds.filter((id) => id !== playerId);
    sq.readyByPlayer.delete(playerId);

    if (sq.memberIds.length === 0) {
      this.squads.delete(sq.squadId);
      this.inviteCodeToSquadId.delete(sq.inviteCode);
      return { affectedMemberIds: [], squad: null };
    }

    if (sq.leaderId === playerId) {
      sq.leaderId = sq.memberIds[0];
      sq.readyByPlayer.set(sq.leaderId, true);
    }
    return { affectedMemberIds: [...sq.memberIds], squad: this.serializeSquad(sq) };
  }

  public setSquadMatchId(squadId: string | null, matchId: string | null): void {
    if (!squadId) return;
    const sq = this.squads.get(squadId);
    if (sq) sq.matchId = matchId;
  }

  private serializeSquad(sq: InternalSquad): SquadState {
    const members: SquadMemberState[] = sq.memberIds
      .map((id) => {
        const rec = this.players.get(id);
        return {
          playerId: id,
          callsign: rec?.callsign ?? 'Operator',
          outfit: rec?.outfit ?? 'grove_classic',
          ready: Boolean(sq.readyByPlayer.get(id)),
          isLeader: sq.leaderId === id,
          online: rec ? rec.status !== 'offline' : false,
        };
      });
    return {
      squadId: sq.squadId,
      inviteCode: sq.inviteCode,
      mode: sq.mode,
      maxMembers: sq.maxMembers,
      leaderId: sq.leaderId,
      members,
      matchId: sq.matchId,
    };
  }
}
