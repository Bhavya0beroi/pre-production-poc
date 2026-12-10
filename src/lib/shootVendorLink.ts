import type { Shoot } from '../App';

/** Vendor form URL — uses request group id when present so multi-shoot links stay stable. */
export function buildVendorQuoteLink(shoot: Pick<Shoot, 'id' | 'requestGroupId'>): string {
  const linkId = shoot.requestGroupId || shoot.id;
  return `${window.location.origin}/?vendor=${encodeURIComponent(linkId)}`;
}

export function getShootsInRequestGroup(shoots: Shoot[], shoot: Shoot): Shoot[] {
  if (!shoot.requestGroupId) return [shoot];
  return shoots.filter((s) => s.requestGroupId === shoot.requestGroupId);
}