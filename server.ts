import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  consumeWsTicket,
  createIpRateLimitMiddleware,
  createWsTicket,
  issueSessionToken,
  requireAuth,
  sanitizeCallsign,
  sanitizeOutfit,
  SlidingWindowRateLimiter,
  verifyFirebaseIdToken,
  verifySessionToken,
  type AuthenticatedRequest,
  type SessionTokenPayload,
} from './server/auth.ts';
import { MatchmakingCoordinator } from './server/matchmaker.ts';
import { SocialCoordinator } from './server/social.ts';
import type { BrMatchMode, WsClientMessage, WsServerMessage } from './shared/brProtocol.ts';
import { CITY_PLAYABLE_BOUND } from './shared/cityMap.ts';

dotenv.config();

const VALID_MODES = new Set<BrMatchMode>(['solo', 'duo', 'squad']);

interface ConnectedSocketState {
  ws: WebSocket;
  session: SessionTokenPayload | null;
  msgLimiter: SlidingWindowRateLimiter;
}

export interface NextCityServerHandle {
  app: express.Express;
  httpServer: http.Server;
  wss: WebSocketServer;
  social: SocialCoordinator;
  matchmaker: MatchmakingCoordinator;
  close: () => Promise<void>;
}

export async function createNextCityServer(options?: {
  enableVite?: boolean;
  tickRateHz?: number;
  authRateLimitMax?: number;
}): Promise<NextCityServerHandle> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const httpLimiter = new SlidingWindowRateLimiter(300, 60_000);
  const authLimiter = new SlidingWindowRateLimiter(options?.authRateLimitMax ?? 25, 60_000);
  const pruneTimer = setInterval(() => httpLimiter.prune(), 60_000);

  const social = new SocialCoordinator();
  const socketsByPlayerId = new Map<string, Set<WebSocket>>();

  const sendToPlayers = (playerIds: string[], msg: WsServerMessage) => {
    const raw = JSON.stringify(msg);
    for (const pid of playerIds) {
      const set = socketsByPlayerId.get(pid);
      if (!set) continue;
      for (const ws of set) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(raw);
        }
      }
    }
  };

  const pushSocialState = (playerId: string) => {
    sendToPlayers([playerId], {
      type: 'social_update',
      friends: social.listFriends(playerId),
      incomingRequests: social.listIncomingFriendRequests(playerId),
      squadInvites: social.listSquadInvites(playerId),
    });
  };

  const matchmaker = new MatchmakingCoordinator(social, sendToPlayers, options?.tickRateHz);

  // Health & server capability probe
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'next-city-authoritative-server',
      tickRateHz: matchmaker.tickRateHz,
      maxMatchPlayers: 50,
      maxSquadSize: 4,
      activeMatches: matchmaker.listActiveMatches().length,
    });
  });

  // Guest / Callsign session authentication (returns Bearer token held in client memory)
  app.post('/api/auth/session', createIpRateLimitMiddleware(authLimiter), (req, res) => {
    const callsign = sanitizeCallsign(req.body?.callsign);
    const outfit = sanitizeOutfit(req.body?.outfit);
    const playerId = `nc-${crypto.randomBytes(6).toString('hex')}`;
    const token = issueSessionToken({
      playerId,
      callsign,
      outfit,
      authProvider: 'guest',
    });
    const session = verifySessionToken(token)!;
    social.upsertPlayerFromSession(session, true);
    res.json({
      token,
      playerId,
      callsign: session.callsign,
      outfit: session.outfit,
      authProvider: 'guest',
    });
  });

  // Verified Firebase ID token -> server session token exchange
  app.post('/api/auth/firebase', createIpRateLimitMiddleware(authLimiter), async (req, res) => {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
    if (!idToken) {
      res.status(400).json({ error: 'Missing Firebase idToken.' });
      return;
    }
    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified) {
      res.status(401).json({ error: 'Invalid Firebase ID token.' });
      return;
    }
    const callsign = sanitizeCallsign(
      req.body?.callsign || verified.name || verified.email?.split('@')[0] || 'Operator'
    );
    const outfit = sanitizeOutfit(req.body?.outfit);
    const playerId = `fb-${verified.uid.slice(0, 16)}`;
    const token = issueSessionToken({
      playerId,
      callsign,
      outfit,
      authProvider: 'firebase',
      uid: verified.uid,
    });
    const session = verifySessionToken(token)!;
    social.upsertPlayerFromSession(session, true);
    res.json({
      token,
      playerId,
      callsign: session.callsign,
      outfit: session.outfit,
      authProvider: 'firebase',
    });
  });

  // Issue single-use short-lived WebSocket connection ticket
  app.post(
    '/api/auth/ws-ticket',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const ticket = createWsTicket(req.playerSession!);
      res.json({ ticket, expiresInSec: 30 });
    }
  );

  // Friends APIs
  app.get(
    '/api/friends',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const pid = req.playerSession!.playerId;
      social.upsertPlayerFromSession(req.playerSession!, true);
      res.json({
        friends: social.listFriends(pid),
        incomingRequests: social.listIncomingFriendRequests(pid),
        squadInvites: social.listSquadInvites(pid),
      });
    }
  );

  app.post(
    '/api/friends/request',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const pid = req.playerSession!.playerId;
      social.upsertPlayerFromSession(req.playerSession!, true);
      const target = typeof req.body?.target === 'string' ? req.body.target : '';
      const result = social.sendFriendRequest(pid, target);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      pushSocialState(result.request.toPlayerId);
      res.json({ request: result.request });
    }
  );

  app.post(
    '/api/friends/respond',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const pid = req.playerSession!.playerId;
      const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId : '';
      const accept = Boolean(req.body?.accept);
      const result = social.respondFriendRequest(pid, requestId, accept);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      pushSocialState(pid);
      pushSocialState(result.fromPlayerId);
      res.json({ ok: true, accepted: result.accepted });
    }
  );

  // Squad APIs (Solo = 1, Duo = 2, Squad = max 4)
  app.get(
    '/api/squads/current',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const pid = req.playerSession!.playerId;
      social.upsertPlayerFromSession(req.playerSession!, true);
      res.json({ squad: social.getSquadForPlayer(pid) });
    }
  );

  app.post(
    '/api/squads/create',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const pid = req.playerSession!.playerId;
      social.upsertPlayerFromSession(req.playerSession!, true);
      const modeRaw = req.body?.mode;
      const mode: BrMatchMode = VALID_MODES.has(modeRaw) ? modeRaw : 'squad';
      const result = social.createSquad(pid, mode);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      sendToPlayers([pid], { type: 'squad_update', squad: result.squad });
      res.json({ squad: result.squad });
    }
  );

  app.post(
    '/api/squads/invite',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const pid = req.playerSession!.playerId;
      const friendId = typeof req.body?.friendId === 'string' ? req.body.friendId : '';
      const result = social.inviteFriendToSquad(pid, friendId);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      pushSocialState(result.toPlayerId);
      const squad = social.getSquadForPlayer(pid);
      if (squad) {
        sendToPlayers(
          squad.members.map((m) => m.playerId),
          { type: 'squad_update', squad }
        );
      }
      res.json({ invite: result.invite, squad });
    }
  );

  app.post(
    '/api/squads/invite/respond',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const pid = req.playerSession!.playerId;
      const inviteId = typeof req.body?.inviteId === 'string' ? req.body.inviteId : '';
      const accept = Boolean(req.body?.accept);
      const result = social.respondSquadInvite(pid, inviteId, accept);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      pushSocialState(pid);
      if (result.squad) {
        sendToPlayers(
          result.squad.members.map((m) => m.playerId),
          { type: 'squad_update', squad: result.squad }
        );
      }
      res.json({ squad: result.squad });
    }
  );

  app.post(
    '/api/squads/join',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const pid = req.playerSession!.playerId;
      social.upsertPlayerFromSession(req.playerSession!, true);
      const inviteCode = typeof req.body?.inviteCode === 'string' ? req.body.inviteCode : '';
      const result = social.joinSquadByCode(pid, inviteCode);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      sendToPlayers(
        result.squad.members.map((m) => m.playerId),
        { type: 'squad_update', squad: result.squad }
      );
      res.json({ squad: result.squad });
    }
  );

  app.post(
    '/api/squads/ready',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const pid = req.playerSession!.playerId;
      const ready = Boolean(req.body?.ready);
      const result = social.setSquadReady(pid, ready);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      sendToPlayers(
        result.squad.members.map((m) => m.playerId),
        { type: 'squad_update', squad: result.squad }
      );
      res.json({ squad: result.squad });
    }
  );

  app.post(
    '/api/squads/leave',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const pid = req.playerSession!.playerId;
      const resLeave = social.leaveSquad(pid);
      sendToPlayers([pid], { type: 'squad_update', squad: null });
      if (resLeave.squad && resLeave.affectedMemberIds.length > 0) {
        sendToPlayers(resLeave.affectedMemberIds, {
          type: 'squad_update',
          squad: resLeave.squad,
        });
      }
      res.json({ ok: true });
    }
  );

  // Matchmaking APIs (50-player BR rooms)
  app.get(
    '/api/matchmaking/matches',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (_req, res) => {
      res.json({ matches: matchmaker.listActiveMatches() });
    }
  );

  app.post(
    '/api/matchmaking/queue',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const session = req.playerSession!;
      social.upsertPlayerFromSession(session, true);
      const modeRaw = req.body?.mode;
      const mode: BrMatchMode | undefined = VALID_MODES.has(modeRaw) ? modeRaw : undefined;
      const fillAiTeammates = req.body?.fillAiTeammates === true;
      const fillAiBots = req.body?.fillAiBots === true;
      const result = matchmaker.queueMatch(session, mode, {
        fillAiTeammates,
        fillAiBots,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ match: result.match });
    }
  );

  app.post(
    '/api/matchmaking/leave',
    createIpRateLimitMiddleware(httpLimiter),
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      matchmaker.leaveMatch(req.playerSession!.playerId);
      res.json({ ok: true });
    }
  );

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });

  const registerSocketSession = (state: ConnectedSocketState, session: SessionTokenPayload) => {
    state.session = session;
    social.upsertPlayerFromSession(session, true);
    let set = socketsByPlayerId.get(session.playerId);
    if (!set) {
      set = new Set();
      socketsByPlayerId.set(session.playerId, set);
    }
    set.add(state.ws);
    state.ws.send(
      JSON.stringify({
        type: 'auth_ok',
        playerId: session.playerId,
        callsign: session.callsign,
      } satisfies WsServerMessage)
    );
    pushSocialState(session.playerId);
    const squad = social.getSquadForPlayer(session.playerId);
    if (squad) {
      state.ws.send(JSON.stringify({ type: 'squad_update', squad } satisfies WsServerMessage));
    }
    const existingRoom = matchmaker.getRoomForPlayer(session.playerId);
    if (existingRoom) {
      state.ws.send(
        JSON.stringify({ type: 'match_joined', match: existingRoom.getSummary() } satisfies WsServerMessage)
      );
    }
  };

  httpServer.on('upgrade', (req, socket, head) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    if (reqUrl.pathname !== '/ws') {
      return;
    }
    const ticket = reqUrl.searchParams.get('ticket');
    let ticketSession: SessionTokenPayload | null = null;
    if (ticket) {
      ticketSession = consumeWsTicket(ticket);
      if (!ticketSession) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      const state: ConnectedSocketState = {
        ws,
        session: null,
        msgLimiter: new SlidingWindowRateLimiter(75, 1000),
      };

      let authTimeout: NodeJS.Timeout | null = null;
      if (ticketSession) {
        registerSocketSession(state, ticketSession);
      } else {
        authTimeout = setTimeout(() => {
          if (!state.session && ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'error',
                code: 'AUTH_TIMEOUT',
                message: 'Authentication required within 5 seconds.',
              } satisfies WsServerMessage)
            );
            ws.close(4001, 'Auth required');
          }
        }, 5000);
      }

      ws.on('message', (rawBuf) => {
        if (!state.msgLimiter.allow('ws')) {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'error',
                code: 'RATE_LIMIT',
                message: 'WebSocket message rate exceeded.',
              } satisfies WsServerMessage)
            );
          }
          return;
        }

        let msg: WsClientMessage;
        try {
          msg = JSON.parse(rawBuf.toString('utf-8')) as WsClientMessage;
        } catch {
          return;
        }

        if (!state.session) {
          if (msg.type === 'auth' && typeof msg.token === 'string') {
            const verified = verifySessionToken(msg.token);
            if (!verified) {
              ws.send(
                JSON.stringify({
                  type: 'error',
                  code: 'AUTH_INVALID',
                  message: 'Invalid or expired session token.',
                } satisfies WsServerMessage)
              );
              ws.close(4003, 'Invalid token');
              return;
            }
            if (authTimeout) {
              clearTimeout(authTimeout);
              authTimeout = null;
            }
            registerSocketSession(state, verified);
          }
          return;
        }

        const pid = state.session.playerId;

        if (msg.type === 'ping' && typeof msg.ts === 'number') {
          ws.send(JSON.stringify({ type: 'pong', ts: msg.ts } satisfies WsServerMessage));
          return;
        }

        if (msg.type === 'profile_update') {
          social.updateProfile(pid, msg.callsign, msg.outfit);
          const sq = social.getSquadForPlayer(pid);
          if (sq) {
            sendToPlayers(
              sq.members.map((m) => m.playerId),
              { type: 'squad_update', squad: sq }
            );
          }
          return;
        }

        if (msg.type === 'join_match') {
          if (msg.matchId) {
            const joined = matchmaker.joinSpecificMatch(state.session, msg.matchId);
            if (!joined.ok) {
              ws.send(
                JSON.stringify({
                  type: 'error',
                  code: 'MATCH_JOIN_FAILED',
                  message: joined.error,
                } satisfies WsServerMessage)
              );
            }
          } else {
            const mode: BrMatchMode = msg.mode && VALID_MODES.has(msg.mode) ? msg.mode : 'solo';
            const queued = matchmaker.queueMatch(state.session, mode);
            if (!queued.ok) {
              ws.send(
                JSON.stringify({
                  type: 'error',
                  code: 'MATCH_QUEUE_FAILED',
                  message: queued.error,
                } satisfies WsServerMessage)
              );
            }
          }
          return;
        }

        if (msg.type === 'start_match') {
          const mode: BrMatchMode = msg.mode && VALID_MODES.has(msg.mode) ? msg.mode : 'solo';
          const queued = matchmaker.queueMatch(state.session, mode, {
            fillAiTeammates: msg.fillAiTeammates ?? mode !== 'solo',
            fillAiBots: msg.fillAiBots ?? true,
          });
          if (!queued.ok) {
            ws.send(
              JSON.stringify({
                type: 'error',
                code: 'MATCH_START_FAILED',
                message: queued.error,
              } satisfies WsServerMessage)
            );
          }
          return;
        }

        if (msg.type === 'leave_match') {
          matchmaker.leaveMatch(pid);
          return;
        }

        if (msg.type === 'jump_plane') {
          const room = matchmaker.getRoomForPlayer(pid);
          room?.jumpFromPlane(pid);
          return;
        }

        if (msg.type === 'deploy_parachute') {
          const room = matchmaker.getRoomForPlayer(pid);
          room?.deployParachute(pid);
          return;
        }

        if (msg.type === 'landed') {
          const room = matchmaker.getRoomForPlayer(pid);
          if (room && typeof msg.x === 'number' && typeof msg.y === 'number' && typeof msg.z === 'number') {
            room.markLanded(pid, msg.x, msg.y, msg.z);
          }
          return;
        }

        if (msg.type === 'door_toggle' && typeof msg.doorId === 'string') {
          const room = matchmaker.getRoomForPlayer(pid);
          room?.toggleDoor(pid, msg.doorId, Boolean(msg.isOpen));
          return;
        }

        if (msg.type === 'loot_claim' && typeof msg.lootId === 'string') {
          const room = matchmaker.getRoomForPlayer(pid);
          if (room) {
            const claimRes = room.claimLoot(pid, msg.lootId);
            if (!claimRes.ok) {
              ws.send(
                JSON.stringify({
                  type: 'loot_rejected',
                  lootId: msg.lootId,
                  reason: claimRes.reason,
                } satisfies WsServerMessage)
              );
            }
          }
          return;
        }

        if (msg.type === 'use_consumable' && typeof msg.kind === 'string') {
          const room = matchmaker.getRoomForPlayer(pid);
          if (room) {
            const healRes = room.useConsumable(pid, msg.kind);
            if (!healRes.ok) {
              ws.send(
                JSON.stringify({
                  type: 'error',
                  code: 'CONSUMABLE_REJECTED',
                  message: healRes.reason,
                } satisfies WsServerMessage)
              );
            }
          }
          return;
        }

        if (msg.type === 'vehicle_ram' && typeof msg.vehicleId === 'string' && typeof msg.targetId === 'string') {
          const room = matchmaker.getRoomForPlayer(pid);
          if (room && typeof msg.speed === 'number') {
            room.processVehicleRam(pid, msg.vehicleId, msg.targetId, msg.speed);
          }
          return;
        }

        if (msg.type === 'report_kill' && typeof msg.victimId === 'string') {
          const room = matchmaker.getRoomForPlayer(pid);
          room?.reportKill(pid, msg.victimId, msg.weaponId || 'rifle', msg.x, msg.z);
          return;
        }

        if (msg.type === 'input') {
          const room = matchmaker.getRoomForPlayer(pid);
          if (!room) return;
          room.queueInput(pid, {
            seq: Number(msg.seq) || 0,
            dt: Number(msg.dt) || 0.05,
            moveX: Number(msg.moveX) || 0,
            moveZ: Number(msg.moveZ) || 0,
            cameraYaw: Number(msg.cameraYaw) || 0,
            cameraPitch: Number(msg.cameraPitch) || 0,
            sprint: Boolean(msg.sprint),
            crouch: Boolean(msg.crouch),
            jump: Boolean(msg.jump),
            inVehicle: Boolean(msg.inVehicle),
            vehicleId: typeof msg.vehicleId === 'string' ? msg.vehicleId : null,
            vehicleX: typeof msg.vehicleX === 'number' ? msg.vehicleX : undefined,
            vehicleZ: typeof msg.vehicleZ === 'number' ? msg.vehicleZ : undefined,
            vehicleYaw: typeof msg.vehicleYaw === 'number' ? msg.vehicleYaw : undefined,
            weaponId: typeof msg.weaponId === 'string' ? msg.weaponId : 'unarmed',
            aiming: Boolean(msg.aiming),
            firing: Boolean(msg.firing),
            reloading: Boolean(msg.reloading),
          });
          return;
        }

        if (msg.type === 'combat_event' && msg.eventType) {
          const room = matchmaker.getRoomForPlayer(pid);
          const targets = room ? room.getPlayerIds().filter((id) => id !== pid) : [];
          if (targets.length > 0) {
            sendToPlayers(targets, {
              type: 'combat_event',
              eventType: msg.eventType,
              playerId: pid,
              weaponId: msg.weaponId,
              origin: msg.origin,
              dir: msg.dir,
            });
          }
          return;
        }

        if (msg.type === 'chat_message' && typeof msg.text === 'string') {
          const text = msg.text.trim().slice(0, 160);
          if (!text) return;
          const room = matchmaker.getRoomForPlayer(pid);
          const squad = social.getSquadForPlayer(pid);
          const targets = room
            ? room.getPlayerIds()
            : squad
            ? squad.members.map((m) => m.playerId)
            : [pid];
          sendToPlayers(targets, {
            type: 'chat_message',
            id: `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            playerId: pid,
            callsign: state.session.callsign,
            text,
            timestampIso: new Date().toISOString(),
          });
          return;
        }

        if (
          msg.type === 'world_ping' &&
          typeof msg.x === 'number' &&
          typeof msg.z === 'number'
        ) {
          const room = matchmaker.getRoomForPlayer(pid);
          const squad = social.getSquadForPlayer(pid);
          const targets = squad
            ? squad.members.map((m) => m.playerId)
            : room
            ? room.getPlayerIds()
            : [pid];
          sendToPlayers(targets, {
            type: 'world_ping',
            playerId: pid,
            callsign: state.session.callsign,
            x: Math.max(-CITY_PLAYABLE_BOUND, Math.min(CITY_PLAYABLE_BOUND, msg.x)),
            z: Math.max(-CITY_PLAYABLE_BOUND, Math.min(CITY_PLAYABLE_BOUND, msg.z)),
            label: typeof msg.label === 'string' ? msg.label.slice(0, 48) : 'Squad Waypoint',
          });
        }
      });

      ws.on('close', () => {
        if (authTimeout) {
          clearTimeout(authTimeout);
          authTimeout = null;
        }
        if (state.session) {
          const pid = state.session.playerId;
          const set = socketsByPlayerId.get(pid);
          if (set) {
            set.delete(ws);
            if (set.size === 0) {
              socketsByPlayerId.delete(pid);
              matchmaker.leaveMatch(pid);
              social.setPresence(pid, 'offline');
            }
          }
        }
      });
    });
  });

  // Frontend serving (Vite dev middlewares or built static dist/)
  const useVite = options?.enableVite ?? process.env.NODE_ENV !== 'production';
  let viteServer: { close: () => Promise<void> } | null = null;

  if (useVite) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return {
    app,
    httpServer,
    wss,
    social,
    matchmaker,
    close: async () => {
      clearInterval(pruneTimer);
      matchmaker.destroyAll();
      for (const client of wss.clients) {
        client.close();
      }
      wss.close();
      if (viteServer) {
        await viteServer.close();
      }
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });
    },
  };
}

const isMainEntry =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainEntry) {
  const port = Number(process.env.PORT || 3000);
  createNextCityServer()
    .then(({ httpServer, matchmaker }) => {
      httpServer.listen(port, '0.0.0.0', () => {
        console.log(
          `NEXT CITY authoritative server running on http://0.0.0.0:${port} (tickRate=${matchmaker.tickRateHz}Hz)`
        );
      });
    })
    .catch((err) => {
      console.error('Failed to start NEXT CITY server:', err);
      process.exit(1);
    });
}
