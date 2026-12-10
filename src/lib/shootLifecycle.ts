import type { Shoot, ShootStatus } from '../App';
import { SHOOT_APPROVAL_THRESHOLD } from './appConstants';
import { sumVendorQuoteFromEquipment } from './vendorQuoteMath';

export type ShootRow = Shoot & { groupedShoots?: Shoot[] };

export function shootsForTableRow(row: ShootRow): Shoot[] {
  return row.groupedShoots?.length ? row.groupedShoots : [row];
}

/** What the Active Shoots action column should show for this row (single or grouped). */
export type ShootRowActionPhase =
  | 'send_to_vendor'
  | 'waiting_for_quote'
  | 'pending_approval'
  | 'ready_for_shoot'
  | 'pending_invoice'
  | 'other';

const PHASE_ORDER: ShootRowActionPhase[] = [
  'send_to_vendor',
  'waiting_for_quote',
  'pending_approval',
  'ready_for_shoot',
  'pending_invoice',
  'other',
];

function statusToPhase(status: ShootStatus, shoot: Shoot): ShootRowActionPhase {
  if (status === 'new_request') return 'send_to_vendor';
  if (status === 'with_vendor') return 'waiting_for_quote';
  if (status === 'with_swati' && !shoot.approved) return 'pending_approval';
  if (status === 'ready_for_shoot') return 'ready_for_shoot';
  if (status === 'pending_invoice') return 'pending_invoice';
  return 'other';
}

/** Use the least-advanced shoot in a group so we never hide "Waiting for Quote" behind a partial send. */
export function shootRowActionPhase(row: ShootRow): ShootRowActionPhase {
  const group = shootsForTableRow(row);
  const phases = group.map((s) => statusToPhase(s.status, s));
  return phases.sort((a, b) => PHASE_ORDER.indexOf(a) - PHASE_ORDER.indexOf(b))[0];
}

/** Estimated request total: rate × qty × shoot days (same formula as vendor quotes). */
export function estimateShootRequestTotal(
  equipment: Shoot['equipment'] | undefined,
  shootDays: number,
): number {
  return sumVendorQuoteFromEquipment(equipment, shootDays);
}

/** True when quote/estimate must go to Pending Approval (incl. ₹0 or missing total). */
export function shootQuoteNeedsApproval(quoteAmount: number): boolean {
  if (!Number.isFinite(quoteAmount) || quoteAmount <= 0) return true;
  return quoteAmount >= SHOOT_APPROVAL_THRESHOLD;
}

export function shootQuoteAutoApproves(quoteAmount: number): boolean {
  return (
    Number.isFinite(quoteAmount) &&
    quoteAmount > 0 &&
    quoteAmount < SHOOT_APPROVAL_THRESHOLD
  );
}

export function clearVendorRatesFromEquipment(equipment: Shoot['equipment']) {
  return equipment.map((eq) => {
    const { vendorRate: _vr, ...rest } = eq;
    return rest;
  });
}