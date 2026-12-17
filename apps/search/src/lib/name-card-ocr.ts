import Tesseract from "tesseract.js";
import { normalizeHongKongWhatsAppDigits } from "@/lib/whatsapp-contact";

const SUPERVISOR_SPLIT =
  /直屬主管|直属主管|supervisor\s*[:：]|主管\s*[:：]|fx\s+[a-z]/i;

const MAINLAND_HINT = /(?:^|[^\d])86[\s-]*1\d{10}|\+86|\(\s*86\s*\)/i;

export async function ocrNameCardImageBuffer(
  imageBuffer: Buffer
): Promise<string> {
  try {
    const result = await Tesseract.recognize(imageBuffer, "eng", {
      logger: () => {},
    });
    return result.data.text ?? "";
  } catch {
    return "";
  }
}

function extractHkMobilesFromChunk(chunk: string): string[] {
  const found = new Set<string>();
  for (const match of chunk.matchAll(
    /(?:\(852\)\s*)?(\d{4})\s*(\d{4})/g
  )) {
    const digits = `${match[1] ?? ""}${match[2] ?? ""}`;
    const normalized = normalizeHongKongWhatsAppDigits(digits);
    if (normalized) found.add(normalized);
  }
  return [...found];
}

function whatsappMarkedNumbers(section: string): string[] {
  const marked = new Set<string>();
  const lines = section.split(/\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!/whatsapp|wa\)|\(wa\)|w\s*a/i.test(line)) continue;
    for (const phone of extractHkMobilesFromChunk(line)) marked.add(phone);
    const next = lines[i + 1] ?? "";
    for (const phone of extractHkMobilesFromChunk(next)) marked.add(phone);
  }

  if (marked.size === 0) {
    for (const match of section.matchAll(
      /(\d{4}\s*\d{4})[\s\S]{0,30}?(\d{4}\s*\d{4})/g
    )) {
      const a = normalizeHongKongWhatsAppDigits(match[1]);
      const b = normalizeHongKongWhatsAppDigits(match[2]);
      if (a && b && a === b) marked.add(a);
    }
  }

  return [...marked];
}

function agentSectionBeforeSupervisor(ocrText: string): string {
  const idx = ocrText.search(SUPERVISOR_SPLIT);
  return idx >= 0 ? ocrText.slice(0, idx) : ocrText;
}

function hasCentalineAmbiguousDualLine(section: string): boolean {
  const hasDirect = /直線|直线|direct\s*line/i.test(section);
  const hasHk = /\b香港\b|hong\s*kong\s*(?:mobile|line)/i.test(section);
  if (!hasDirect || !hasHk) return false;
  const mobiles = extractHkMobilesFromChunk(section);
  return mobiles.length >= 2 && whatsappMarkedNumbers(section).length === 0;
}

/**
 * Pick one WhatsApp / agent mobile from public name-card OCR text.
 * Returns wa.me digits (852…) or null when ambiguous.
 */
export function pickWhatsAppFromNameCardOcr(ocrText: string): string | null {
  if (!ocrText.trim()) return null;
  if (MAINLAND_HINT.test(ocrText) && !/whatsapp/i.test(ocrText)) {
    // still allow if HK whatsapp explicitly marked in agent section
  }

  const section = agentSectionBeforeSupervisor(ocrText);

  if (hasCentalineAmbiguousDualLine(section)) {
    return null;
  }

  const labeledMobile = section.match(
    /(?:mobile|手提電話|手提电话)\s*[:：]\s*(?:\(852\)\s*)?(\d{4})\s*(\d{4})/i
  );
  if (labeledMobile) {
    const labeled = normalizeHongKongWhatsAppDigits(
      `${labeledMobile[1]}${labeledMobile[2]}`
    );
    if (labeled) return labeled;
  }

  const marked = whatsappMarkedNumbers(section);
  if (marked.length === 1) return marked[0];
  if (marked.length > 1) return null;

  const licenseIdx = section.search(/[SE]-\d{5,6}/i);
  if (licenseIdx > 0) {
    const beforeLicense = section.slice(0, licenseIdx);
    const beforePhones = extractHkMobilesFromChunk(beforeLicense);
    const uniqueBefore = [...new Set(beforePhones)];
    if (uniqueBefore.length === 1) return uniqueBefore[0];
  }

  const mobiles = extractHkMobilesFromChunk(section);
  if (mobiles.length === 1) return mobiles[0];
  return null;
}

export async function pickWhatsAppFromNameCardImageBuffer(
  imageBuffer: Buffer
): Promise<string | null> {
  const text = await ocrNameCardImageBuffer(imageBuffer);
  return pickWhatsAppFromNameCardOcr(text);
}