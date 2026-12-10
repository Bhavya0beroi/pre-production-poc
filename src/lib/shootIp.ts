import type { Shoot } from '../App';

export const IP_PRESET_OPTIONS = ['Varsity', 'ZO', 'Zero1', 'Other'] as const;
export type IpPreset = (typeof IP_PRESET_OPTIONS)[number];

export type ShootIpFilter =
  | 'all'
  | 'Varsity'
  | 'ZO'
  | 'Zero1'
  | 'Other'
  | 'unassigned';

export function isPresetIp(ip: string | null | undefined): ip is IpPreset {
  return !!ip && (IP_PRESET_OPTIONS as readonly string[]).includes(ip);
}

export function shootIpLabel(ip: string | null | undefined): string {
  if (!ip || !String(ip).trim()) return 'Unassigned';
  return String(ip).trim();
}

export function shootIpChipStyle(ip: string | null | undefined): { bg: string; color: string; label: string } {
  const label = shootIpLabel(ip);
  if (!ip || !String(ip).trim()) {
    return { bg: '#F1F5F9', color: '#94A3B8', label: 'Unassigned' };
  }
  const normalized = String(ip).trim();
  switch (normalized) {
    case 'Varsity':
      return { bg: '#EFF6FF', color: '#2563EB', label: normalized };
    case 'ZO':
      return { bg: '#E8F5E9', color: '#27AE60', label: normalized };
    case 'Zero1':
      return { bg: '#F3E8FF', color: '#7C3AED', label: normalized };
    default:
      return { bg: '#F1F5F9', color: '#475569', label: normalized };
  }
}

export function matchesShootIpFilter(shoot: Pick<Shoot, 'ip'>, filter: ShootIpFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'unassigned') return !shoot.ip || !String(shoot.ip).trim();
  const val = shoot.ip ? String(shoot.ip).trim() : '';
  if (filter === 'Other') {
    return !!val && val !== 'Varsity' && val !== 'ZO' && val !== 'Zero1';
  }
  return val === filter;
}

export function resolveShootIpFromForm(choice: IpPreset | '', custom: string): string | null {
  if (!choice) return null;
  if (choice === 'Other') {
    const trimmed = custom.trim();
    return trimmed ? trimmed : null;
  }
  return choice;
}

export function parseStoredIpForForm(ip: string | null | undefined): {
  choice: IpPreset | '';
  custom: string;
} {
  if (!ip || !String(ip).trim()) {
    return { choice: '', custom: '' };
  }
  const val = String(ip).trim();
  if (val === 'Varsity' || val === 'ZO' || val === 'Zero1') {
    return { choice: val, custom: '' };
  }
  if (val === 'Other') {
    return { choice: 'Other', custom: '' };
  }
  return { choice: 'Other', custom: val };
}