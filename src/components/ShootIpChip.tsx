import { shootIpChipStyle } from '../lib/shootIp';

export function ShootIpChip({ ip, className = '' }: { ip?: string | null; className?: string }) {
  const chip = shootIpChipStyle(ip);
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${className}`}
      style={{ backgroundColor: chip.bg, color: chip.color }}
    >
      {chip.label}
    </span>
  );
}