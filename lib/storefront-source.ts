function safeSourceUrl(value: unknown) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const supportedHosts = ["makerworld.com", "printables.com", "thingiverse.com", "thangs.com", "myminifactory.com", "cults3d.com"];
    return url.protocol === "https:" && supportedHosts.some((supported) => host === supported || host.endsWith(`.${supported}`));
  } catch {
    return false;
  }
}

type ProductSource = {
  platform: string;
  source_url: string | null;
  commercial_use_allowed: boolean;
  media_use_allowed: boolean;
  license_status: string;
  verified_at: string | null;
};

export function isApprovedSource(source: ProductSource) {
  if (source.commercial_use_allowed !== true || source.media_use_allowed !== true) return false;
  if (source.platform === "hooma") return ["verified", "not_required"].includes(source.license_status);
  return source.license_status === "verified" && Boolean(source.verified_at) && safeSourceUrl(source.source_url);
}
