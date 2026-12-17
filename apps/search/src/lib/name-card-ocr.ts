import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { Jimp } from "jimp";
import Tesseract from "tesseract.js";
import { normalizeHongKongWhatsAppDigits } from "@/lib/whatsapp-contact";

const execFileAsync = promisify(execFile);

const SUPERVISOR_SPLIT =
  /直屬主管|直属主管|supervisor\s*[:：]|主管\s*[:：]|fx\s+[a-z]/i;

const MAINLAND_HINT = /(?:^|[^\d])86[\s-]*1\d{10}|\+86|\(\s*86\s*\)/i;

/** Tel + Fax lines often include one agent mobile; single full-frame OCR is unreliable. */
export function nameCardOcrNeedsConsensus(ocrText: string): boolean {
  const section = agentSectionBeforeSupervisor(ocrText);
  return /tel\s*:/i.test(section) && /fax\s*:/i.test(section);
}

async function tesseractJsOcr(imageBuffer: Buffer): Promise<string> {
  try {
    const result = await Tesseract.recognize(imageBuffer, "eng", {
      logger: () => {},
    });
    return result.data.text ?? "";
  } catch {
    return "";
  }
}

async function systemTesseractOcr(imageBuffer: Buffer): Promise<string> {
  const bin = process.env.TESSERACT_PATH?.trim() || "tesseract";
  const dir = await mkdtemp(path.join(tmpdir(), "houseasy-ocr-"));
  try {
    const imgPath = path.join(dir, "card.jpg");
    await writeFile(imgPath, imageBuffer);
    const { stdout } = await execFileAsync(
      bin,
      [imgPath, "stdout", "-l", "eng"],
      { timeout: 60_000, maxBuffer: 10 * 1024 * 1024 }
    );
    return stdout;
  } catch {
    return "";
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export interface NameCardOcrVariant {
  id: string;
  text: string;
}

/** Multiple crops + native tesseract reduce single-pass digit swaps (e.g. 3482 → 3432). */
export async function buildNameCardOcrVariants(
  imageBuffer: Buffer
): Promise<NameCardOcrVariant[]> {
  const variants: NameCardOcrVariant[] = [];

  const fullJs = await tesseractJsOcr(imageBuffer);
  variants.push({ id: "js-full", text: fullJs });

  try {
    const img = await Jimp.read(imageBuffer);
    const { width, height } = img.bitmap;
    for (const frac of [0.18, 0.22] as const) {
      const y = Math.floor(height * (1 - frac));
      if (y <= 0 || height - y < 40) continue;
      const cropped = img
        .clone()
        .crop({ x: 0, y, w: width, h: height - y });
      cropped.greyscale().normalize();
      const cropBuffer = await cropped.getBuffer("image/jpeg");
      const text = await tesseractJsOcr(cropBuffer);
      variants.push({ id: `js-crop-${frac}`, text });
    }
  } catch {
    // ignore crop failures
  }

  const sysText = await systemTesseractOcr(imageBuffer);
  if (sysText.trim()) {
    variants.push({ id: "system-full", text: sysText });
  }

  return variants;
}

export function resolveWhatsAppFromOcrVariants(
  variants: NameCardOcrVariant[]
): string | null {
  const votes = new Map<string, number>();
  const picks: { pick: string; text: string }[] = [];

  for (const variant of variants) {
    const pick = pickWhatsAppFromNameCardOcr(variant.text);
    if (!pick) continue;
    votes.set(pick, (votes.get(pick) ?? 0) + 1);
    picks.push({ pick, text: variant.text });
  }

  if (picks.length === 0) return null;

  const ranked = [...votes.entries()].sort((a, b) => b[1] - a[1]);
  const [winner, winnerVotes] = ranked[0];
  if (ranked[1] && ranked[1][1] === winnerVotes) {
    return null;
  }

  if (winnerVotes >= 2) return winner;

  if (picks.length === 1) {
    const { text } = picks[0];
    if (nameCardOcrNeedsConsensus(text)) return null;
    return winner;
  }

  return null;
}

/** @deprecated Prefer multi-variant OCR; kept for tests that inject raw text. */
export async function ocrNameCardImageBuffer(
  imageBuffer: Buffer
): Promise<string> {
  const variants = await buildNameCardOcrVariants(imageBuffer);
  return variants.map((v) => v.text).filter(Boolean).join("\n---\n");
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
  const variants = await buildNameCardOcrVariants(imageBuffer);
  return resolveWhatsAppFromOcrVariants(variants);
}