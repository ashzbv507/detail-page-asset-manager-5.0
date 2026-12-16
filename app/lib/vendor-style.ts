import { GROUP_PURCHASE_VENDOR } from "./task-identity";

export function vendorClass(vendor: string) {
  if (vendor === GROUP_PURCHASE_VENDOR) return "vendor-group-purchase";
  if (vendor.includes("컬리")) return "vendor-kurly";
  if (vendor.includes("오집")) return "vendor-ohzip";
  if (vendor.includes("퀸잇")) return "vendor-queenzit";
  if (vendor.includes("네이버")) return "vendor-naver";
  if (vendor.includes("29cm")) return "vendor-29cm";
  if (vendor.includes("현대")) return "vendor-hyundai";
  return "vendor-default";
}
