// Bound the streamed request before parsing; Content-Length alone is untrusted.
export async function readJsonObject(req: Request, maxBytes = 32 * 1024): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get("content-length")) > maxBytes) throw new RangeError("payload_too_large");
  if (!req.body) return null;
  const reader = req.body.getReader();
  let size = 0;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new RangeError("payload_too_large"); }
      text += decoder.decode(value, { stream: true });
    }
    const value: unknown = JSON.parse(text + decoder.decode());
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } finally { reader.releaseLock(); }
}
