/** Mobile-only placement; desktop keeps the existing badges in its notes column. */
export function MobileItemVendors({ vendors = [], classForVendor }: {
  vendors?: string[];
  classForVendor: (vendor: string) => string;
}) {
  if (vendors.length === 0) return null;
  return <span className="mobile-item-vendors vendor-badges">{vendors.map((vendor) =>
    <span className={`vendor-badge ${classForVendor(vendor)}`} key={vendor}>{vendor}</span>
  )}</span>;
}
