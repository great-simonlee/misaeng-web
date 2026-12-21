/**
 * Support conversations carry a `brand` column (DB default 'misaeng'). Rows of a retired brand stay in the shared
 * table, but this site only lists, opens and notifies Misaeng rows.
 */
export const SUPPORT_BRAND = 'misaeng'

/** True for a Misaeng conversation row (a missing value counts as Misaeng, same as the column default). */
export const isSupportBrandRow = (brand: unknown) => (brand ?? SUPPORT_BRAND) === SUPPORT_BRAND
