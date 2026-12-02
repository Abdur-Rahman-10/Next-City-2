import React from 'react';
import {
  Backpack,
  Bomb,
  Cross,
  Crosshair,
  HardHat,
  PackageOpen,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { WeaponAmmoStore } from '../game/NextCityEngine';
import {
  EquippedWeaponId,
  WEAPON_SLOT_ORDER,
  WEAPON_SPECS,
} from '../game/weapons';
import { LiveTelemetrySnapshot } from '../spec/androidSpec';

interface InventoryModalProps {
  open: boolean;
  telemetry: LiveTelemetrySnapshot;
  ammoSnapshot: Record<EquippedWeaponId, WeaponAmmoStore>;
  onEquipWeapon: (id: EquippedWeaponId) => void;
  onUseMedkit: () => void;
  onDropSupply: (kind: 'medkit' | 'gloo' | 'grenade') => void;
  onPickupLoot: (id: string) => void;
  onClose: () => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  open,
  telemetry,
  ammoSnapshot,
  onEquipWeapon,
  onUseMedkit,
  onDropSupply,
  onPickupLoot,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060910]/88 p-3 sm:p-6"
    >
      <div className="flex max-h-[90vh] w-[min(920px,96vw)] flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0b1019] shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Backpack className="h-4 w-4 text-amber-400" />
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Tactical Backpack &amp; Loadout
              </h2>
              <p className="text-[11px] text-slate-400">
                Manage armor, weapons, supplies, and nearby ground loot
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Backpack"
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-[1.15fr_1fr]">
          {/* Left Column: Protective Gear + Weapons */}
          <div className="space-y-4">
            {/* Gear Tiers */}
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Protective Gear &amp; Storage
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                    <HardHat className="h-3.5 w-3.5" />
                    <span>Helmet Lv.{telemetry.helmetLevel}</span>
                  </div>
                  <div className="mt-1.5 font-mono-tabular text-xs text-slate-300">
                    {telemetry.helmetLevel > 0
                      ? `${Math.ceil(telemetry.helmetHp)} / ${telemetry.maxHelmetHp} HP`
                      : 'None Equipped'}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                    <Shield className="h-3.5 w-3.5" />
                    <span>Vest Lv.{telemetry.armorLevel}</span>
                  </div>
                  <div className="mt-1.5 font-mono-tabular text-xs text-slate-300">
                    {Math.ceil(telemetry.armor)} / {telemetry.maxArmor} AP
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <Backpack className="h-3.5 w-3.5" />
                    <span>Pack Lv.{telemetry.backpackLevel}</span>
                  </div>
                  <div className="mt-1.5 font-mono-tabular text-xs text-slate-300">
                    Cap {telemetry.backpackCapacity} Slots
                  </div>
                </div>
              </div>
            </div>

            {/* 3 Carried Weapon Slots */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
                <span>Carried Weapons (Max 3 Slots)</span>
                <span className="font-mono-tabular text-sky-400">
                  {telemetry.carriedWeapons.length} / 3 Equipped
                </span>
              </div>
              <div className="space-y-1.5">
                {[0, 1, 2].map((slotIdx) => {
                  const wid = telemetry.carriedWeapons[slotIdx];
                  if (!wid) {
                    return (
                      <div
                        key={`empty-${slotIdx}`}
                        className="flex items-center justify-between rounded-lg border border-dashed border-slate-800 bg-slate-900/40 px-3 py-2.5 text-xs text-slate-500"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-6 w-6 items-center justify-center rounded bg-slate-800/70 font-mono-tabular text-xs font-bold text-slate-500">
                            {slotIdx + 1}
                          </span>
                          <span>Empty Slot — Approach a ground weapon to pick up or swap</span>
                        </div>
                      </div>
                    );
                  }
                  const spec = WEAPON_SPECS[wid];
                  const ammo = ammoSnapshot[wid];
                  const isActive =
                    !telemetry.weaponHud.holstered && telemetry.weaponHud.activeWeapon === wid;
                  return (
                    <div
                      key={`${wid}-${slotIdx}`}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                        isActive
                          ? 'border-sky-500/80 bg-sky-500/15'
                          : 'border-slate-800 bg-slate-900/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded bg-slate-800 font-mono-tabular text-xs font-bold text-slate-200">
                          {slotIdx + 1}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                            <Crosshair className="h-3 w-3 text-sky-400" />
                            <span>{spec.name}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {spec.isMelee
                              ? `Unlimited Melee Durability · ${spec.damage} DMG`
                              : `Mag ${ammo.mag} / Reserve ${ammo.reserve} · ${spec.damage} DMG`}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onEquipWeapon(wid)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                          isActive
                            ? 'bg-sky-500 text-slate-950'
                            : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        {isActive ? 'Equipped' : 'Equip'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 text-[11px] text-slate-400">
                Available in world loot:{' '}
                {WEAPON_SLOT_ORDER.filter((w) => !telemetry.carriedWeapons.includes(w))
                  .map((w) => WEAPON_SPECS[w].shortLabel)
                  .join(' · ') || 'All classes known'}
              </div>
            </div>
          </div>

          {/* Right Column: Tactical Supplies + Nearby Ground Loot */}
          <div className="space-y-4">
            {/* Supplies */}
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Tactical Supplies
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Cross className="h-4 w-4 text-emerald-400" />
                    <div>
                      <div className="text-xs font-semibold text-white">Medkit</div>
                      <div className="font-mono-tabular text-[11px] text-slate-400">
                        Restores +55 HP · Count: {telemetry.medkits}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={telemetry.medkits <= 0 || telemetry.health >= telemetry.maxHealth}
                      onClick={onUseMedkit}
                      className="rounded-md bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                    >
                      Use
                    </button>
                    <button
                      type="button"
                      disabled={telemetry.medkits <= 0}
                      onClick={() => onDropSupply('medkit')}
                      title="Drop 1 Medkit"
                      className="rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Shield className="h-4 w-4 text-cyan-400" />
                    <div>
                      <div className="text-xs font-semibold text-white">Gloo Wall Shield</div>
                      <div className="font-mono-tabular text-[11px] text-slate-400">
                        Instant Deployable Cover · Count: {telemetry.glooWalls}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={telemetry.glooWalls <= 0}
                    onClick={() => onDropSupply('gloo')}
                    title="Drop 1 Gloo Wall"
                    className="rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Bomb className="h-4 w-4 text-amber-400" />
                    <div>
                      <div className="text-xs font-semibold text-white">Frag Grenade</div>
                      <div className="font-mono-tabular text-[11px] text-slate-400">
                        Explosive Splash Damage · Count: {telemetry.grenades}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={telemetry.grenades <= 0}
                    onClick={() => onDropSupply('grenade')}
                    title="Drop 1 Frag Grenade"
                    className="rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Nearby Ground Loot */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Nearby Ground Loot (Within 6m)
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {telemetry.nearbyLootItems.length} item(s)
                </span>
              </div>

              {telemetry.nearbyLootItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-800 bg-slate-900/40 p-4 text-center text-xs text-slate-500">
                  No loose loot within reach. Search enterable building rooms or eliminated targets.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {telemetry.nearbyLootItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <PackageOpen className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-xs font-semibold text-white">{item.label}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPickupLoot(item.id)}
                        className="rounded-md bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        Pick Up
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
