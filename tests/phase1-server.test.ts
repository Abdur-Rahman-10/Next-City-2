import assert from 'node:assert/strict';
import test from 'node:test';
import { WebSocket } from 'ws';
import { createNextCityServer } from '../server.ts';

async function postJson<T>(
  baseUrl: string,
  path: string,
  body: unknown,
  token?: string
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

async function getJson<T>(
  baseUrl: string,
  path: string,
  token?: string
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { headers });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

test('Phase 1: Rate Limiting enforces HTTP 429 after threshold', async () => {
  const srv = await createNextCityServer({ enableVite: false, authRateLimitMax: 3 });
  await new Promise<void>((resolve) => srv.httpServer.listen(0, '127.0.0.1', () => resolve()));
  const addr = srv.httpServer.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    for (let i = 0; i < 3; i++) {
      const okRes = await postJson(baseUrl, '/api/auth/session', { callsign: `RL-${i}` });
      assert.equal(okRes.status, 200);
    }
    const blocked = await postJson<{ error: string }>(baseUrl, '/api/auth/session', {
      callsign: 'RL-blocked',
    });
    assert.equal(blocked.status, 429);
  } finally {
    await srv.close();
  }
});

test('Phase 1: Auth, Friends, Squad (max 4), WS Tickets & 50-Player Match Room Capacity', async () => {
  const srv = await createNextCityServer({
    enableVite: false,
    tickRateHz: 20,
    authRateLimitMax: 200,
  });
  await new Promise<void>((resolve) => srv.httpServer.listen(0, '127.0.0.1', () => resolve()));
  const addr = srv.httpServer.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsBaseUrl = `ws://127.0.0.1:${addr.port}/ws`;

  try {
    // 1. Health endpoint
    const health = await getJson<{ ok: boolean; maxMatchPlayers: number; maxSquadSize: number }>(
      baseUrl,
      '/api/health'
    );
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);
    assert.equal(health.data.maxMatchPlayers, 50);
    assert.equal(health.data.maxSquadSize, 4);

    // 2. Unauthenticated rejection
    const unauth = await getJson<{ error: string }>(baseUrl, '/api/friends');
    assert.equal(unauth.status, 401);

    // 3. Create 5 players
    const players: { token: string; playerId: string; callsign: string }[] = [];
    for (let i = 1; i <= 5; i++) {
      const r = await postJson<{ token: string; playerId: string; callsign: string }>(
        baseUrl,
        '/api/auth/session',
        { callsign: `Alpha-${i}`, outfit: 'grove_classic' }
      );
      assert.equal(r.status, 200);
      players.push(r.data);
    }

    // 4. Friend request & accept flow (Player 1 -> Player 2)
    const fr = await postJson<{ request: { requestId: string } }>(
      baseUrl,
      '/api/friends/request',
      { target: 'Alpha-2' },
      players[0].token
    );
    assert.equal(fr.status, 200);

    const respFr = await postJson<{ ok: boolean; accepted: boolean }>(
      baseUrl,
      '/api/friends/respond',
      { requestId: fr.data.request.requestId, accept: true },
      players[1].token
    );
    assert.equal(respFr.status, 200);
    assert.equal(respFr.data.accepted, true);

    const friendsP1 = await getJson<{ friends: { playerId: string }[] }>(
      baseUrl,
      '/api/friends',
      players[0].token
    );
    assert.equal(friendsP1.data.friends.length, 1);
    assert.equal(friendsP1.data.friends[0].playerId, players[1].playerId);

    // 5. Squad creation & strict 4-player max enforcement
    const sqCreate = await postJson<{ squad: { squadId: string; inviteCode: string; maxMembers: number } }>(
      baseUrl,
      '/api/squads/create',
      { mode: 'squad' },
      players[0].token
    );
    assert.equal(sqCreate.status, 200);
    assert.equal(sqCreate.data.squad.maxMembers, 4);

    const sqInvite = await postJson<{ invite: { inviteId: string } }>(
      baseUrl,
      '/api/squads/invite',
      { friendId: players[1].playerId },
      players[0].token
    );
    assert.equal(sqInvite.status, 200);

    const sqAccept = await postJson<{ squad: { members: unknown[] } }>(
      baseUrl,
      '/api/squads/invite/respond',
      { inviteId: sqInvite.data.invite.inviteId, accept: true },
      players[1].token
    );
    assert.equal(sqAccept.status, 200);
    assert.equal(sqAccept.data.squad.members.length, 2);

    // Players 3 & 4 join by invite code
    const j3 = await postJson<{ squad: { members: unknown[] } }>(
      baseUrl,
      '/api/squads/join',
      { inviteCode: sqCreate.data.squad.inviteCode },
      players[2].token
    );
    assert.equal(j3.status, 200);
    const j4 = await postJson<{ squad: { members: unknown[] } }>(
      baseUrl,
      '/api/squads/join',
      { inviteCode: sqCreate.data.squad.inviteCode },
      players[3].token
    );
    assert.equal(j4.status, 200);
    assert.equal(j4.data.squad.members.length, 4);

    // 5th player must be rejected
    const j5 = await postJson<{ error: string }>(
      baseUrl,
      '/api/squads/join',
      { inviteCode: sqCreate.data.squad.inviteCode },
      players[4].token
    );
    assert.equal(j5.status, 400);

    // 6. Single-use WS ticket & replay prevention
    const tRes = await postJson<{ ticket: string }>(
      baseUrl,
      '/api/auth/ws-ticket',
      {},
      players[0].token
    );
    assert.equal(tRes.status, 200);

    const ws1 = new WebSocket(`${wsBaseUrl}?ticket=${encodeURIComponent(tRes.data.ticket)}`);
    const authOkMsg = await new Promise<{ type: string; playerId: string }>((resolve, reject) => {
      ws1.on('message', (buf) => {
        const m = JSON.parse(buf.toString('utf-8'));
        if (m.type === 'auth_ok') resolve(m);
      });
      ws1.on('error', reject);
    });
    assert.equal(authOkMsg.playerId, players[0].playerId);

    // Reusing the same single-use ticket must fail
    const wsReplay = new WebSocket(`${wsBaseUrl}?ticket=${encodeURIComponent(tRes.data.ticket)}`);
    await new Promise<void>((resolve) => {
      wsReplay.on('unexpected-response', () => resolve());
      wsReplay.on('error', () => resolve());
    });

    // Queue squad into match via WS / HTTP and verify movement replication + boundary clamp
    const qRes = await postJson<{ match: { matchId: string; playerCount: number } }>(
      baseUrl,
      '/api/matchmaking/queue',
      { mode: 'squad' },
      players[0].token
    );
    assert.equal(qRes.status, 200);
    assert.equal(qRes.data.match.playerCount, 4);

    ws1.send(
      JSON.stringify({
        type: 'input',
        seq: 1,
        dt: 0.05,
        moveX: 1,
        moveZ: 1,
        cameraYaw: 0,
        cameraPitch: 0,
        sprint: true,
        crouch: false,
        jump: false,
        inVehicle: false,
        weaponId: 'pistol',
        aiming: false,
        firing: false,
        reloading: false,
      })
    );

    const snapMsg = await new Promise<{ type: string; players: { playerId: string; lastAckSeq: number }[] }>(
      (resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for world_snapshot')), 2000);
        ws1.on('message', (buf) => {
          const m = JSON.parse(buf.toString('utf-8'));
          if (m.type === 'world_snapshot' && m.players?.some((p: { lastAckSeq: number }) => p.lastAckSeq >= 1)) {
            clearTimeout(timeout);
            resolve(m);
          }
        });
      }
    );
    assert.equal(snapMsg.type, 'world_snapshot');
    assert.equal(snapMsg.players.length, 4);

    // 7. Verify 50-player cap routing (46 more solo players fill match to 50; 51st [i=52] routes to new match)
    const firstMatchId = qRes.data.match.matchId;
    for (let i = 6; i <= 52; i++) {
      const authR = await postJson<{ token: string }>(baseUrl, '/api/auth/session', {
        callsign: `Bot-${i}`,
      });
      const mR = await postJson<{ match: { matchId: string; playerCount: number } }>(
        baseUrl,
        '/api/matchmaking/queue',
        { mode: 'squad' },
        authR.data.token
      );
      assert.equal(mR.status, 200);
      if (i <= 51) {
        assert.equal(mR.data.match.matchId, firstMatchId);
      } else {
        assert.notEqual(mR.data.match.matchId, firstMatchId);
      }
    }

    const matchesRes = await getJson<{ matches: { matchId: string; playerCount: number }[] }>(
      baseUrl,
      '/api/matchmaking/matches',
      players[0].token
    );
    assert.equal(matchesRes.data.matches.length, 2);
    assert.equal(matchesRes.data.matches[0].playerCount, 50);
    assert.equal(matchesRes.data.matches[1].playerCount, 1);

    ws1.close();
  } finally {
    await srv.close();
  }
});

test('Phase 2: Server SafeZone shrink, storm DPS, and single-driver vehicle lock', async () => {
  const { BrMatchRoom } = await import('../server/matchmaker.ts');
  const { MAX_HEALTH } = await import('../shared/brProtocol.ts');
  const broadcasts: unknown[] = [];
  const room = new BrMatchRoom(
    'solo',
    20,
    (_ids, msg) => {
      broadcasts.push(msg);
    },
    undefined,
    {
      matchSeed: 9001,
      waitingDurationSec: 1.0,
      airplaneDurationSec: 0,
      zoneSchedule: [
        { phase: 1, waitSec: 0.5, shrinkSec: 2.0, targetRadius: 22, damagePerSec: 12 },
      ],
    }
  );

  room.addPlayer(
    {
      playerId: 'p-safe',
      callsign: 'SafePlayer',
      outfit: 'grove_classic',
      authProvider: 'guest',
      iat: Date.now(),
      exp: Date.now() + 60_000,
    },
    'team-a'
  );
  room.addPlayer(
    {
      playerId: 'p-storm',
      callsign: 'StormPlayer',
      outfit: 'grove_classic',
      authProvider: 'guest',
      iat: Date.now(),
      exp: Date.now() + 60_000,
    },
    'team-b'
  );

  try {
    // Advance waiting timer into active phase
    room.stepTick(1.5);
    assert.equal(room.phase, 'active');

    const initialRadius = room.safeZone.currentRadius;
    // Fast-forward SafeZone so radius shrinks and storm damages players near corners
    for (let i = 0; i < 40; i++) {
      room.queueInput('p-safe', {
        seq: i + 1,
        dt: 0.05,
        moveX: 0,
        moveZ: 0,
        cameraYaw: 0,
        cameraPitch: 0,
        sprint: false,
        crouch: false,
        jump: false,
        inVehicle: true,
        vehicleId: 'veh-sedan-0',
        vehicleX: 0,
        vehicleZ: 0,
        vehicleYaw: 0,
        weaponId: 'pistol',
        aiming: false,
        firing: false,
        reloading: false,
      });
      room.queueInput('p-storm', {
        seq: i + 1,
        dt: 0.05,
        moveX: 1,
        moveZ: 0,
        cameraYaw: Math.PI / 2,
        cameraPitch: 0,
        sprint: true,
        crouch: false,
        jump: false,
        inVehicle: true,
        vehicleId: 'veh-sedan-0',
        weaponId: 'pistol',
        aiming: false,
        firing: false,
        reloading: false,
      });
      room.stepTick(0.05);
    }

    assert(room.safeZone.currentRadius < initialRadius, 'SafeZone radius should shrink on server ticks');
    assert.equal(room.getVehicleDriver('veh-sedan-0'), 'p-safe');

    const snap = room.getSnapshotPlayers();
    const pSafe = snap.find((p) => p.playerId === 'p-safe');
    const pStorm = snap.find((p) => p.playerId === 'p-storm');
    assert(pSafe && pStorm);
    assert.equal(pSafe.inVehicle, true);
    assert.equal(pSafe.vehicleId, 'veh-sedan-0');
    assert.equal(pStorm.inVehicle, false, 'Second player must be blocked from stealing occupied driver seat');
    assert.equal(pStorm.vehicleId, null);

    // Release seat when p-safe exits, then p-storm can enter
    room.queueInput('p-safe', {
      seq: 99,
      dt: 0.05,
      moveX: 0,
      moveZ: 0,
      cameraYaw: 0,
      cameraPitch: 0,
      sprint: false,
      crouch: false,
      jump: false,
      inVehicle: false,
      vehicleId: null,
      weaponId: 'pistol',
      aiming: false,
      firing: false,
      reloading: false,
    });
    room.queueInput('p-storm', {
      seq: 99,
      dt: 0.05,
      moveX: 0,
      moveZ: 0,
      cameraYaw: 0,
      cameraPitch: 0,
      sprint: false,
      crouch: false,
      jump: false,
      inVehicle: true,
      vehicleId: 'veh-sedan-0',
      weaponId: 'pistol',
      aiming: false,
      firing: false,
      reloading: false,
    });
    room.stepTick(0.05);

    assert.equal(room.getVehicleDriver('veh-sedan-0'), 'p-storm');

    // Step SafeZone down to final 22m radius to verify storm damage applies to distant player
    for (let i = 0; i < 60; i++) {
      room.stepTick(0.5);
    }
    const postStormSnap = room.getSnapshotPlayers();
    const stormCount = postStormSnap.filter((p) => p.health < MAX_HEALTH).length;
    assert(
      stormCount >= 1 || room.getSummary().phase === 'ended',
      'Outside-zone player should take authoritative storm damage'
    );
  } finally {
    room.stopTickLoop();
  }
});

test('Phase 3: BR 20s Waiting Area, 50-Player AI Fill, Airplane Drop, Single-Claim Loot, 200 HP Consumables & Production SafeZone Schedule', async () => {
  const { BrMatchRoom } = await import('../server/matchmaker.ts');
  const {
    BR_SAFE_ZONE_SCHEDULE,
    MAX_HEALTH,
    MAX_MATCH_PLAYERS,
    WAITING_AREA_CENTER,
    WAITING_AREA_DURATION_SEC,
    WAITING_AREA_HALF_EXTENT,
  } = await import('../shared/brProtocol.ts');

  // Verify production schedule & constants
  assert.equal(MAX_HEALTH, 200);
  assert.equal(WAITING_AREA_DURATION_SEC, 20);
  assert.equal(BR_SAFE_ZONE_SCHEDULE[0].waitSec, 600);
  assert.equal(BR_SAFE_ZONE_SCHEDULE[0].damagePerSec, 1);
  assert.equal(BR_SAFE_ZONE_SCHEDULE[1].waitSec, 300);
  assert.equal(BR_SAFE_ZONE_SCHEDULE[1].damagePerSec, 2);
  assert.equal(BR_SAFE_ZONE_SCHEDULE[2].waitSec, 180);
  assert.equal(BR_SAFE_ZONE_SCHEDULE[2].damagePerSec, 3);
  assert.equal(BR_SAFE_ZONE_SCHEDULE[3].damagePerSec, 6);

  const broadcasts: { type: string }[] = [];
  const room = new BrMatchRoom('squad', 20, (_ids, msg) => {
    broadcasts.push(msg as { type: string });
  });

  try {
    assert.equal(room.waitingDurationSec, 20);
    assert.equal(room.safeZone.phaseRemainingSec, 600);

    room.addPlayer(
      {
        playerId: 'human-lead',
        callsign: 'Leader',
        outfit: 'grove_classic',
        authProvider: 'guest',
        iat: Date.now(),
        exp: Date.now() + 60_000,
      },
      'squad-alpha'
    );

    const fillRes = room.populateAiRoster('human-lead', { fillAiTeammates: true, fillAiBots: true });
    assert.equal(fillRes.aiTeammatesAdded, 3, 'Squad mode fills 3 AI teammates for 1 human');
    assert.equal(room.playerCount, MAX_MATCH_PLAYERS, 'Total match roster fills to 50 survivors');
    assert.equal(room.phase, 'waiting');

    const snap = room.getSnapshotPlayers();
    const squadMates = snap.filter((p) => p.teamId === 'squad-alpha');
    assert.equal(squadMates.length, 4);
    for (const p of snap) {
      assert.equal(p.maxHealth, 200);
      assert.equal(p.health, 200);
      assert(
        Math.abs(p.x - WAITING_AREA_CENTER.x) <= WAITING_AREA_HALF_EXTENT &&
          Math.abs(p.z - WAITING_AREA_CENTER.z) <= WAITING_AREA_HALF_EXTENT,
        'Waiting area players must spawn inside staging bounds'
      );
    }

    // Advance 19.5s -> still waiting
    room.stepTick(19.5);
    assert.equal(room.phase, 'waiting');

    // Advance past 20s -> airplane phase
    room.stepTick(0.6);
    assert.equal(room.phase, 'airplane');
    assert(room.airplane && room.airplane.active);

    // Jump, parachute & land
    assert.equal(room.jumpFromPlane('human-lead'), true);
    assert.equal(room.deployParachute('human-lead'), true);
    assert.equal(room.markLanded('human-lead', 45, 0.2, 80), true);

    // Single-claim loot enforcement
    const enemy = snap.find((p) => p.teamId !== 'squad-alpha')!;
    const firstClaim = room.claimLoot('human-lead', 'loot-medkit-42');
    const secondClaim = room.claimLoot(enemy.playerId, 'loot-medkit-42');
    assert.equal(firstClaim.ok, true);
    assert.equal(secondClaim.ok, false);

    // Vehicle ram damage & cooldown
    const slowRam = room.processVehicleRam('human-lead', 'veh-0', enemy.playerId, 2.0);
    assert.equal(slowRam.ok, false);
    const fastRam = room.processVehicleRam('human-lead', 'veh-0', enemy.playerId, 18.0);
    assert.equal(fastRam.ok, true);
    const cooldownRam = room.processVehicleRam('human-lead', 'veh-0', enemy.playerId, 18.0);
    assert.equal(cooldownRam.ok, false);

    // Consumable HoT & 200 HP clamp on injured target
    const beforeHeal = room.getSnapshotPlayers().find((p) => p.playerId === enemy.playerId)!.health;
    assert(beforeHeal < 200);
    const consumeRes = room.useConsumable(enemy.playerId, 'juice');
    assert.equal(consumeRes.ok, true);
    room.stepTick(5.5);
    const afterHeal = room.getSnapshotPlayers().find((p) => p.playerId === enemy.playerId)!.health;
    assert(afterHeal > beforeHeal && afterHeal <= 200);
  } finally {
    room.stopTickLoop();
  }
});
