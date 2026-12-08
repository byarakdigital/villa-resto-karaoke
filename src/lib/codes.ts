function randomChunk(length = 4) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  for (const b of bytes) out += chars[b % chars.length];
  return out;
}

function stamp() {
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  return `${yy}${mm}${dd}`;
}

export function folioCode() {
  return `F-${stamp()}-${randomChunk()}`;
}

export function orderCode() {
  return `ORD-${stamp()}-${randomChunk()}`;
}

export function bookingCode() {
  return `BK-${stamp()}-${randomChunk()}`;
}
