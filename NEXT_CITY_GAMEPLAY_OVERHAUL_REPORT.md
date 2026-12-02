# NEXT CITY — Core Gameplay & Controls Overhaul Report

## Summary of Changes

### 1. Third-Person Shooter Camera & Controls Overhaul
- **`src/game/controls.ts`**: Added persistent `PcControlSettings` with 22 remappable `PcControlAction`s (`WASD`, `Space`, `Shift`, `C`, `Z`, `R`, `E`, `G`, `Q`, `F`, `X`, `H`, `Tab`, `M`, `V`, `B`, `L`, `T`, `Y`), mouse sensitivity (`0.25–3.0x`), ADS/scope sensitivity multiplier (`0.3–1.2x`), camera smoothing (`0–1`), 3rd-person FOV (`55–85°`), invert-Y toggle, and duplicate keybinding detection (`findDuplicateBindings`).
- **`src/game/NextCityEngine.ts`**:
  - Implemented over-the-shoulder third-person camera (`camYaw = 0` facing North `-Z`, `charYaw = Math.PI`), camera-relative `WASD` movement, natural character rotation toward movement/aim direction, smoothed pitch/yaw damping, and raycast camera collision avoidance against walls/buildings + terrain elevation clamp.
  - Added browser Pointer Lock (`requestPointerLock()` on non-touch desktop viewport click during active play; automatic release on `ESC` or modal open via `setModalOpen`).
- **`src/components/SettingsControlsModal.tsx`**: Added PC Controls, Camera & Keybindings modal (`F2`) for remapping all 22 actions and tuning sensitivity/FOV/smoothing/invert-Y.

### 2. Enterable Buildings & Multi-Floor Interior Collisions
- **`shared/cityMap.ts` & `src/game/worldBuilder.ts`**:
  - Built 23 physically enterable 1- and 2-story buildings (`ENTERABLE_BUILDINGS`) across all districts with wide front & rear doorway cutouts (`>= 2.8m`), glazed windows, interior partitions (`3.4m` doorway passage), 12-step walkable staircases (`WalkableSurface`), second floors (`y = 4.04m`), interior props, warm ceiling lights, `InteriorZone` detection, and interior `LootSpawnSlot`s.
  - SpatialGrid (`cellSize = 180`) enforces vertical-aware (`minY`/`maxY`) collision so doorways allow entry while solid walls block penetration and 2nd floors clear 1st-floor partitions.
- **`src/game/audio.ts`**: Added indoor acoustic filtering (`setIndoor` low-pass `BiquadFilterNode` at `2400 Hz` indoors vs `18000 Hz` outdoors) plus Gloo Wall, grenade throw, and explosion SFX.

### 3. 2 km × 2 km Open-World Map & Landmarks
- **`shared/cityMap.ts`, `src/game/worldSystems.ts`, `src/game/worldBuilder.ts`**:
  - Expanded map to `2000m × 2000m` (`CITY_MAP_HALF_SPAN = 1000`, `CITY_PLAYABLE_BOUND = 985`) across 8 distinct districts: Downtown, Residential, Commercial, Military Base, Industrial, Harbor, Highways/Bridges, and Forest Outskirts.
  - Added arterial highway avenues (`-540, -240, 0, 240, 540`), outer ring highway (`±820`), sculpted terrain hills, a full-span Canal (`z = 205`) with 3 arched driveable bridges (`x = -540, 0, +540`), 10 driveable vehicles distributed across districts, and expanded mission targets.

### 4. Battle Royale Combat, Gloo Walls, Grenades, Armor, Loot & Safe Zone
- **`src/game/NextCityEngine.ts` & `src/spec/androidSpec.ts`**:
  - Added Helmet (`Lv.0–3`), Vest (`Lv.0–3`), and Backpack (`Lv.0–3`) gear progression, world & eliminated-bot ground loot pickups (`E` or Backpack modal), Gloo Wall shield deployment (`G`), Frag Grenade throwing with splash damage (`Q`), Medkit heal (`H`), 19 patrolling/combat AI rivals (`aliveCount = 20`), 5-phase shrinking Safe Zone with 3D storm cylinder & out-of-zone tick damage, and Victory / Eliminated match resolution with restart support.

### 5. HUD, Tactical Map, Backpack Inventory & Touch Controls
- **`src/components/MiniMapRadar.tsx`**: Updated radar to `175m` radius over the 2 km road/canal/bridge network, Safe Zone & Next Zone circles, enemy/gloo/loot/ping blips, Helmet/Vest/Backpack tier badges, and `[H]` Medkit / `[M]` Full Map actions.
- **`src/components/FullMapModal.tsx`**: Interactive 2 km × 2 km SVG tactical map (`M`) showing all 8 districts, highways, canal, bridges, 23 enterable buildings, safe zones, and click-anywhere waypoint ping placement.
- **`src/components/InventoryModal.tsx`**: Tactical Backpack modal (`Tab`) for gear inspection, 7-weapon ammo management, supply drop/use, and nearby ground loot pickup.
- **`src/components/MobileTouchControls.tsx` & `src/game/hudLayout.ts`**: Added customizable multi-touch `Gloo Wall`, `Grenade`, `Backpack`, and `Map` buttons alongside existing joystick, look pad, fire, aim, scope, reload, melee, crouch, prone, medkit, and vehicle buttons.
- **`src/components/BottomControlDock.tsx` & `src/App.tsx`**: Added BR match/compass/zone/indoor top bar, Pointer Lock status hint, utility quick-slots, Victory/Elimination overlay, and keyboard shortcut remapping (`F1` dock toggle, `F2` PC controls, `F8` mute, `Tab` bag, `M` map, `H` medkit, `G` gloo wall, `Q` grenade).

---

## Verification Matrix

| Check | Status | Details |
| --- | --- | --- |
| TypeScript Typecheck (`npm run lint` / `tsc --noEmit`) | **PASS** | Completed with exit code 0 and zero diagnostics. |
| Production Bundle (`npm run build` / `vite build`) | **PASS** | Built 1,700 modules into `dist/` cleanly in 1.01s (`compile_applet` also PASS). |
| Automated Gameplay Overhaul Unit Tests (`tests/gameplay-overhaul.test.ts`) | **PASS** | 5/5 tests passed (2 km map & 8 districts, bridges/canal, 50 spawns, 23 enterable building doorway/wall/2F collisions, camera-relative WASD vectors, 22 PC control bindings/conflict checks, touch HUD presets). |
| Authoritative Phase 1 Server & Room Tests (`tests/phase1-server.test.ts`) | **PASS** | 2/2 tests passed (rate limiting, auth, friends, 4-player squad cap, WS tickets, 50-player match room cap). |
| Dev Server Port 3000 HTTP & API Health Check | **PASS** | `http://127.0.0.1:3000/` returned HTTP 200; `/api/health` returned `{"ok":true,"service":"next-city-authoritative-server","tickRateHz":20,"maxMatchPlayers":50,"maxSquadSize":4}`. |
| Live Browser WebGL Rendering, Pointer Lock & Touch Multitouch Check | **NOT TESTED** | No headless Chromium / Chrome binary (`chromium`, `chromium-browser`, `google-chrome`) is installed in the container environment (`NO_BROWSER_BINARY`). |
