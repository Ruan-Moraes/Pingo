import { getDb, type SqlDatabasePort } from '@/shared/db/client';

/** Where an item goes on the companion. One item per slot can be worn. */
export type CompanionSlot = 'hat' | 'face' | 'neck' | 'scene';

export interface CompanionItem {
  id: string;
  slot: CompanionSlot;
  cost: number;
}

/**
 * Static catalog of the companion's collection. Names live in i18n (`ui.focus.items.<id>`), the drawing in
 * `pages/focus-timer/CompanionView`. New items are appended here; ids are stored and must never change.
 */
export const COMPANION_CATALOG: readonly CompanionItem[] = [
  { id: 'hat_cap', slot: 'hat', cost: 4 },
  { id: 'hat_beanie', slot: 'hat', cost: 6 },
  { id: 'hat_party', slot: 'hat', cost: 8 },
  { id: 'hat_flower', slot: 'hat', cost: 10 },
  { id: 'hat_headphones', slot: 'hat', cost: 14 },
  { id: 'hat_crown', slot: 'hat', cost: 30 },
  { id: 'face_glasses', slot: 'face', cost: 5 },
  { id: 'face_sunglasses', slot: 'face', cost: 9 },
  { id: 'face_blush', slot: 'face', cost: 3 },
  { id: 'face_monocle', slot: 'face', cost: 16 },
  { id: 'neck_bowtie', slot: 'neck', cost: 5 },
  { id: 'neck_scarf', slot: 'neck', cost: 8 },
  { id: 'neck_medal', slot: 'neck', cost: 20 },
  { id: 'scene_bubbles', slot: 'scene', cost: 6 },
  { id: 'scene_sunset', slot: 'scene', cost: 12 },
  { id: 'scene_night', slot: 'scene', cost: 12 },
  { id: 'scene_ocean', slot: 'scene', cost: 18 },
  { id: 'scene_rainbow', slot: 'scene', cost: 25 },
] as const;

export const COMPANION_REWARDS = {
  /** Per completed focus session. */
  focusCompleted: 1,
  /** Water logged during a break. Once per break. */
  waterOnBreak: 1,
  /** First time the daily goal is met on a day. */
  dailyGoalMet: 2,
  /** Every 7 days of goal streak. */
  weeklyStreak: 5,
} as const;

export type CompanionEquipped = Partial<Record<CompanionSlot, string>>;

export interface CompanionState {
  coins: number;
  lifetimeCoins: number;
  equipped: CompanionEquipped;
  owned: string[];
}

export function getCompanionItem(id: string): CompanionItem | undefined {
  return COMPANION_CATALOG.find((i) => i.id === id);
}

function ensureRow(db: SqlDatabasePort): void {
  db.runSync(
    `INSERT OR IGNORE INTO focus_companion (id, coins, lifetime_coins, equipped_json, updated_at) VALUES (1, 0, 0, '{}', ?);`,
    [new Date().toISOString()],
  );
}

export function getCompanion(db: SqlDatabasePort = getDb()): CompanionState {
  ensureRow(db);
  const r = db.getFirstSync<{ coins: number; lifetime_coins: number; equipped_json: string }>(
    'SELECT coins, lifetime_coins, equipped_json FROM focus_companion WHERE id = 1;',
  );
  let equipped: CompanionEquipped = {};
  try {
    equipped = JSON.parse(r?.equipped_json ?? '{}') as CompanionEquipped;
  } catch {
    equipped = {};
  }
  const owned = db
    .getAllSync<{ item_id: string }>('SELECT item_id FROM focus_inventory ORDER BY acquired_at ASC;')
    .map((x) => x.item_id);
  return { coins: Number(r?.coins ?? 0), lifetimeCoins: Number(r?.lifetime_coins ?? 0), equipped, owned };
}

export function addCompanionCoins(amount: number, db: SqlDatabasePort = getDb()): void {
  if (amount === 0) return;
  ensureRow(db);
  db.runSync(
    `UPDATE focus_companion SET coins = MAX(0, coins + ?), lifetime_coins = lifetime_coins + MAX(0, ?), updated_at = ? WHERE id = 1;`,
    [amount, amount, new Date().toISOString()],
  );
}

export type PurchaseResult = 'ok' | 'owned' | 'insufficient' | 'unknown';

/** Buys and immediately wears an item. */
export function purchaseCompanionItem(itemId: string, db: SqlDatabasePort = getDb()): PurchaseResult {
  const item = getCompanionItem(itemId);
  if (!item) return 'unknown';
  return db.withTransactionSync(() => {
    const state = getCompanion(db);
    if (state.owned.includes(itemId)) return 'owned';
    if (state.coins < item.cost) return 'insufficient';
    db.runSync('INSERT INTO focus_inventory (item_id, acquired_at) VALUES (?, ?);', [itemId, new Date().toISOString()]);
    db.runSync('UPDATE focus_companion SET coins = coins - ? WHERE id = 1;', [item.cost]);
    equipCompanionItem(item.slot, itemId, db);
    return 'ok';
  });
}

/** Wears an owned item in its slot, or clears the slot with `null`. */
export function equipCompanionItem(slot: CompanionSlot, itemId: string | null, db: SqlDatabasePort = getDb()): void {
  const state = getCompanion(db);
  if (itemId && !state.owned.includes(itemId)) return;
  const next: CompanionEquipped = { ...state.equipped };
  if (itemId) next[slot] = itemId;
  else delete next[slot];
  db.runSync('UPDATE focus_companion SET equipped_json = ?, updated_at = ? WHERE id = 1;', [
    JSON.stringify(next),
    new Date().toISOString(),
  ]);
}
