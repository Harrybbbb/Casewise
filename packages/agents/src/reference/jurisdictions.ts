/** ISO 3166 user-assigned codes only, so no real country is labelled high-risk. */
export const SYNTHETIC_JURISDICTIONS: Record<string, string> = {
  XA: "Synthetic jurisdiction A",
  XB: "Synthetic jurisdiction B",
  XC: "Synthetic jurisdiction C",
  XD: "Synthetic jurisdiction D",
  XE: "Synthetic jurisdiction E",
  XR: "Synthetic high-risk jurisdiction R",
  XS: "Synthetic high-risk jurisdiction S",
};
export const HIGH_RISK_JURISDICTIONS = ["XR", "XS"];
