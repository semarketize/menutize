const BASE64_PATTERN = /^[A-Za-z0-9+/=\r\n\s_-]+$/;

function unwrapQrCandidate(input: unknown, depth = 0): string | null {
  if (depth > 8 || input == null) return null;

  if (typeof input === "string") {
    const trimmed = input.trim().replace(/^"+|"+$/g, "");
    if (!trimmed) return null;

    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try {
        return unwrapQrCandidate(JSON.parse(trimmed), depth + 1);
      } catch {
        return trimmed;
      }
    }

    return trimmed;
  }

  if (Array.isArray(input)) {
    for (const item of input) {
      const extracted = unwrapQrCandidate(item, depth + 1);
      if (extracted) return extracted;
    }
    return null;
  }

  if (typeof input === "object") {
    const record = input as Record<string, unknown>;
    const priorityKeys = ["qr_code_data_url", "qr_code_base64", "value", "data", "image", "qr", "base64"];

    for (const key of priorityKeys) {
      const extracted = unwrapQrCandidate(record[key], depth + 1);
      if (extracted) return extracted;
    }

    for (const value of Object.values(record)) {
      const extracted = unwrapQrCandidate(value, depth + 1);
      if (extracted) return extracted;
    }
  }

  return null;
}

export function normalizeWhatsAppQrBase64(value: unknown): string | null {
  const extracted = unwrapQrCandidate(value);
  if (!extracted) return null;

  let cleaned = extracted;

  const dataUriMatch = cleaned.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,(.*)$/i);
  if (dataUriMatch?.[1]) {
    cleaned = dataUriMatch[1];
  }

  cleaned = cleaned.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");

  if (cleaned.length < 100 || !BASE64_PATTERN.test(cleaned)) {
    return null;
  }

  return cleaned;
}

export function buildWhatsAppQrDataUrl(value: unknown): string | null {
  const normalized = normalizeWhatsAppQrBase64(value);
  return normalized ? `data:image/png;base64,${normalized}` : null;
}