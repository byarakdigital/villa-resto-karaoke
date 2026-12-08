export type TaxSettings = {
  enabled: boolean;
  bp: number;
  inclusive: boolean;
  serviceEnabled: boolean;
  serviceBp: number;
};

export function taxConfig(settings: Record<string, string>): TaxSettings {
  const bool = (key: string) => settings[key] === "1" || settings[key] === "true";
  const num = (key: string, fallback = 0) => {
    const n = Number(settings[key]);
    return Number.isFinite(n) ? n : fallback;
  };
  return {
    enabled: bool("tax_enabled"),
    bp: num("tax_percent_bp", 0),
    inclusive: bool("tax_inclusive"),
    serviceEnabled: bool("service_enabled"),
    serviceBp: num("service_percent_bp", 0),
  };
}

/** Hitung service & pajak dari subtotal (integer rupiah). */
export function computeTax(
  subtotal: number,
  cfg: Pick<TaxSettings, "enabled" | "bp" | "serviceEnabled" | "serviceBp">,
) {
  const serviceAmount = cfg.serviceEnabled
    ? Math.round((subtotal * cfg.serviceBp) / 10000)
    : 0;
  const taxAmount = cfg.enabled
    ? Math.round(((subtotal + serviceAmount) * cfg.bp) / 10000)
    : 0;
  return {
    serviceAmount,
    taxAmount,
    total: subtotal + serviceAmount + taxAmount,
  };
}
