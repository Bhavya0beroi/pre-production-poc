/**
 * Vendor quote line math — must stay in sync with FinanceDashboard equipment breakdown (~1636).
 */
export type VendorQuoteEquipmentLike = {
  vendorRate?: number;
  dailyRate?: number;
  rate?: number;
  price?: number;
  rentalCost?: number;
  cost?: number;
  quantity?: number;
  qty?: number;
  total?: number;
  totalCost?: number;
};

export function vendorQuoteQuantity(item: VendorQuoteEquipmentLike): number {
  const qty = item.quantity ?? item.qty ?? 1;
  const n = Number(qty);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Same rate precedence as FinanceDashboard invoice equipment table */
export function vendorQuoteRatePerDay(item: VendorQuoteEquipmentLike): number {
  const rate =
    item.dailyRate ??
    item.vendorRate ??
    item.rate ??
    item.price ??
    item.rentalCost ??
    item.cost ??
    0;
  const n = Number(rate);
  return Number.isFinite(n) ? n : 0;
}

export function vendorQuoteLineTotal(
  item: VendorQuoteEquipmentLike,
  shootDays: number,
): number {
  if (item.total != null) {
    const t = Number(item.total);
    if (Number.isFinite(t) && t > 0) return t;
  }
  if (item.totalCost != null) {
    const t = Number(item.totalCost);
    if (Number.isFinite(t) && t > 0) return t;
  }
  const qty = vendorQuoteQuantity(item);
  const days = Number(shootDays);
  const rate = vendorQuoteRatePerDay(item);
  return qty * rate * (Number.isFinite(days) && days > 0 ? days : 1);
}

export function sumVendorQuoteFromEquipment(
  equipment: VendorQuoteEquipmentLike[] | undefined | null,
  shootDays: number,
): number {
  if (!equipment?.length) return 0;
  return equipment.reduce((sum, item) => sum + vendorQuoteLineTotal(item, shootDays), 0);
}