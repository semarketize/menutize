/**
 * Check if a product's sale is active today based on sale_days_of_week and sale_always_active.
 * Days: 0 = Sunday, 1 = Monday, ..., 6 = Saturday (JS convention)
 */
export function isSaleActiveToday(product: {
  is_on_sale?: boolean | null;
  sale_price?: number | null;
  sale_always_active?: boolean | null;
  sale_days_of_week?: number[] | null;
}): boolean {
  if (!product.is_on_sale || product.sale_price == null) return false;
  if (product.sale_always_active) return true;
  const days = product.sale_days_of_week;
  if (!days || days.length === 0) return false;
  const today = new Date().getDay();
  return days.includes(today);
}
