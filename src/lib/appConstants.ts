import sharedConstants from '../../shared/constants.json';

export const REPAIR_APPROVAL_THRESHOLD = Number(
  sharedConstants.REPAIR_APPROVAL_THRESHOLD,
);
export const SHOOT_APPROVAL_THRESHOLD = Number(
  sharedConstants.SHOOT_APPROVAL_THRESHOLD,
);

/** When false, hides the Active Shoots "Send to Vendor" button only (vendor routes/API/modal stay). */
export const ENABLE_VENDOR_FLOW = sharedConstants.ENABLE_VENDOR_FLOW === true;

/** When false, Send to Vendor modal shows Done only (no status write). Handler stays in App.tsx. */
export const ENABLE_VENDOR_CONFIRM =
  sharedConstants.ENABLE_VENDOR_CONFIRM === true;