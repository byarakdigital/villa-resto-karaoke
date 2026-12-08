export function rupiah(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

export function numberID(value: number) {
  return new Intl.NumberFormat("id-ID").format(value || 0);
}

export function percent(value: number, digits = 0) {
  return `${(value || 0).toFixed(digits)}%`;
}

export function titleCase(value: string) {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
