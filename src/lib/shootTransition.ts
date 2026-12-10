import type { Shoot, ShootStatus } from '../App';
import { ENABLE_VENDOR_CONFIRM, SHOOT_APPROVAL_THRESHOLD } from './appConstants';

export type ShootTransitionEvent =
  | { type: 'created' }
  | { type: 'vendor_quote_saved'; quoteTotal: number }
  | { type: 'approved'; approvedAmount?: number }
  | { type: 'quote_rejected' }
  | { type: 'sent_to_vendor' }
  | { type: 'vendor_request_cancelled' }
  | { type: 'shoot_end_date_passed' }
  | { type: 'marked_paid' };

export type ShootStatusFields = {
  status: ShootStatus;
  approved: boolean;
  approvedAmount?: number;
};

/** Single owner for shoot status + approved fields. */
export function transitionShoot(
  _shoot: Shoot,
  event: ShootTransitionEvent,
): ShootStatusFields {
  switch (event.type) {
    case 'created':
      return { status: 'new_request', approved: false, approvedAmount: undefined };

    case 'vendor_quote_saved': {
      const total = event.quoteTotal;
      if (!Number.isFinite(total) || total <= 0 || total >= SHOOT_APPROVAL_THRESHOLD) {
        return { status: 'with_swati', approved: false, approvedAmount: undefined };
      }
      return {
        status: 'ready_for_shoot',
        approved: true,
        approvedAmount: total,
      };
    }

    case 'approved':
      return {
        status: 'ready_for_shoot',
        approved: true,
        approvedAmount: event.approvedAmount,
      };

    case 'quote_rejected':
      return { status: 'with_vendor', approved: false, approvedAmount: undefined };

    case 'sent_to_vendor':
      if (!ENABLE_VENDOR_CONFIRM) {
        throw new Error(
          'shoot transition sent_to_vendor is disabled (ENABLE_VENDOR_CONFIRM=false)',
        );
      }
      return { status: 'with_vendor', approved: false, approvedAmount: undefined };

    case 'vendor_request_cancelled':
      return { status: 'new_request', approved: false, approvedAmount: undefined };

    case 'shoot_end_date_passed':
      return {
        status: 'pending_invoice',
        approved: _shoot.approved ?? false,
        approvedAmount: _shoot.approvedAmount,
      };

    case 'marked_paid':
      return {
        status: 'completed',
        approved: _shoot.approved ?? true,
        approvedAmount: _shoot.approvedAmount,
      };

    default: {
      const unknown: never = event;
      throw new Error(`Unknown shoot transition event: ${JSON.stringify(unknown)}`);
    }
  }
}

export function applyShootTransition(
  shoot: Shoot,
  event: ShootTransitionEvent,
): Shoot {
  const fields = transitionShoot(shoot, event);
  if (
    fields.status === 'ready_for_shoot' &&
    event.type !== 'vendor_quote_saved' &&
    event.type !== 'approved'
  ) {
    throw new Error(
      `Illegal transition to ready_for_shoot via event ${event.type}`,
    );
  }
  return {
    ...shoot,
    status: fields.status,
    approved: fields.approved,
    approvedAmount: fields.approvedAmount,
  };
}