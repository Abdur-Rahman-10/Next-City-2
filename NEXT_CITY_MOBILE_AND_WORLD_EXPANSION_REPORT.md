# NEXT CITY — Mobile Gameplay & Ultra 3D World Expansion Report

## Summary of Implemented Systems

### 1. Mobile Touchscreen Controls & Always-Visible 14-Button HUD
- **Right-Side Touch Look + Left-Side Virtual Joystick Isolation**: `src/components/MobileTouchControls.tsx` binds independent `pointerId` tracking on the right camera drag surface (`left-[36%]` to `right-0`), the left virtual joystick, and the multi-touch `FIRE` button (allowing simultaneous move, aim-drag, and fire).
- **Page Scroll / Gesture Prevention**: `src/index.css` and `index.html` apply `touch-action: none`, `overscroll-behavior: none`, `user-select: none`, and `maximum-scale=1.0, user-scalable=no` while preserving `.dossier-scroll` scrolling and text input inside modals.
- **14 Always-Visible Gameplay Buttons**: All 14 requested controls (`prone`, `crouch`, `jump`, `sprint`, `aim`, `weaponSwitch`, `glooWall`, `grenade`, `fire`, `reload`, `interact`, `inventory`, `map`, `settings`) are rendered during gameplay with consistent `lucide-react` icons, interactive state highlights, and live customization (position X/Y, scale, opacity, rotation, visibility, 3 saved slots, and handedness presets via `src/game/hudLayout.ts` and `src/components/HudEditorModal.tsx`).
- **PC Pointer Lock Status & Toggle**: `src/App.tsx` adds a clickable `Lock Look` / `Mouse Locked (ESC)` toggle button and bottom hint backed by `requestPointerLockFromUi()` in `src/game/NextCityEngine.ts`.

### 2. Interaction System, 3-Weapon Cap & Vehicle Synchronization
- **Weapon Pickup Popups & 3-Weapon Cap**: `resolveWeaponPickupDecision()` (`src/game/weapons.ts` + `src/game/NextCityEngine.ts`) enforces `MAX_CARRIED_WEAPONS = 3`, converts duplicate pickups into reserve ammo, swaps active slots cleanly when 3/3 are full (dropping the replaced weapon onto the world floor), and exposes a pickup popup card (`src/App.tsx`) + 3-slot loadout display (`src/components/InventoryModal.tsx`).
- **Vehicles & Single-Driver Seat Lock**: Nearby vehicles trigger Enter prompts; driving displays the Exit button and vehicle status HUD; `server/matchmaker.ts` enforces one driver per `vehicleId` (`occupiedVehicles`) and replicates `vehicleX`, `vehicleZ`, `vehicleYaw` in `world_snapshot`.
- **Interactive Hinged Doors**: `getDoorPlacementsForBuilding()` (`shared/cityMap.ts`), `DoorAgent` (`src/game/worldBuilder.ts`), and `findNearestDoor()` (`src/game/NextCityEngine.ts`) provide animated 3D hinged doors whose colliders toggle cleanly between closed-blocking and open-passable states via `E` or the touch `Interact` button.

### 3. Police Pursuit State Machine & Destroyed Vehicle Burnout
- **Police Pursuit Rig (`src/game/models.ts`)**: Added translucent cabin glass (`opacity: 0.42`) and seated uniformed `cabinOfficers` inside patrol cruisers.
- **State Transitions (`src/game/NextCityEngine.ts`)**: `idle` -> `pursuing` (officers visible inside cabin) -> `stopped_dismounted` (`hasExited` triggers once as officers deploy on foot) -> `wrecked` (`setWrecked(true)` chars hull/glass, clears sirens, spawns pooled instanced fire/smoke emitters with zero per-frame allocations, and persists when wanted stars cool down).

### 4. Ultra 3D World Expansion (3.2 km × 3.2 km)
- **World Map & Districts (`shared/cityMap.ts`)**: Preserved all 8 original city districts and 23 city buildings while expanding bounds to `3200m × 3200m` (`CITY_MAP_HALF_SPAN = 1600`, `CITY_PLAYABLE_BOUND = 1580`) with 6 new outer districts (`village_north`, `village_west`, `village_east`, `agriculture`, `countryside`, `mountains`), 10 new enterable village/farm buildings, 3 ponds, 4 terraced rice paddies, 10 rural road segments, 7 mountain peaks (up to ~128m), and 50 distributed spawns.
- **Terrain, Foliage & LOD (`src/game/worldBuilder.ts`)**: Vertex-colored terrain (`176×176`), `THREE.LOD` mountain granite monoliths, village houses/tea stalls/barns with interior props, instanced trees, grass tufts, bushes, and boulders.
- **Tactical Maps & Safe Zone (`src/components/MiniMapRadar.tsx`, `src/components/FullMapModal.tsx`, `server/matchmaker.ts`)**: Updated radar and 3.2 km full map to render all 14 districts, villages, rice paddies, ponds, rural roads, mountain contours, and synchronized server SafeZone stages.

### 5. Four Graphics Tiers & Preserved Existing Features
- **Profiles (`src/spec/androidSpec.ts`, `src/components/BottomControlDock.tsx`, `src/components/DossierModal.tsx`, `src/App.tsx`)**: Implemented `Low`, `Medium`, `High`, and `Ultra` profiles with `detectDefaultGraphicsProfile()` (defaults touch/low-RAM devices to `Low`/`Medium`, never `Ultra`), `normalizeGraphicsProfile()` for backward compatibility with saved Google Drive dossiers, and foliage/draw-distance/shadow scaling in `NextCityEngine.ts`.

---

## Verification Matrix

| Check | Status | Details & Affected Scope |
| --- | --- | --- |
| TypeScript check (`npm run lint` / `npx tsc --noEmit`) | **PASS** | Zero errors across client, shared, and server TypeScript sources. |
| Production bundle (`vite build` via `compile_applet`) | **PASS** | Compiled cleanly with zero bundling errors. |
| World, door, HUD, weapon-cap & graphics unit tests (`node --test tests/gameplay-overhaul.test.ts`) | **PASS** | 7/7 tests passed (3.2 km bounds, 14 districts, closed/open door collision, WASD alignment, PC keybinds, 14 touch buttons + mirroring, 3-weapon cap/swap, 4 graphics tiers). |
| Server rate limit, 50-player matchmaker, SafeZone & single-driver lock (`node --test tests/phase1-server.test.ts`) | **PASS** | 3/3 tests passed (HTTP 429 rate limit, squad/match routing up to 50 players, WS input snapshots, SafeZone storm DPS, single-driver `occupiedVehicles` lock). |
| Live Express + Vite server on port 3000 (`GET /` and `GET /api/health`) | **PASS** | `GET /api/health` returned HTTP 200 `{ ok: true, maxMatchPlayers: 50, maxSquadSize: 4 }`; `GET /` returned HTTP 200 HTML. |
| Live Browser WebGL & Multi-Touch Device Render Check | **NOT TESTED** | `NO_BROWSER_BINARY`: Neither Chromium/Google Chrome nor an attached Android WebView device was available in this headless Linux environment for interactive WebGL frame capture or multi-touch gesture playback. |
