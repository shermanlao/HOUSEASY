import { access } from "node:fs/promises";
import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { Jimp } from "jimp";
import Tesseract from "tesseract.js";
import { getEnvTimeoutMs, promiseWithTimeout } from "@/lib/async-timeout";
import { tesseractNodeWorkerOptions } from "@/lib/tesseract-node-paths";
import {
  beginTesseractWorkerSpawnTracking,
  invalidateTesseractCreateWorkerModuleCache,
  loadTesseractCreateWorker,
  terminateTrackedWorkers,
  type TesseractCreateWorkerFn,
} from "@/lib/tesseract-worker-tracker";
import { normalizeHongKongWhatsAppDigits } from "@/lib/whatsapp-contact";

const DEFAULT_TESSERACT_JS_OCR_TIMEOUT_MS = 45_000;

type TesseractRecognize = typeof Tesseract.recognize;

let tesseractRecognizeOverride: TesseractRecognize | null = null;
let createWorkerOverride: TesseractCreateWorkerFn | null = null;

/** @internal Tests only — simulate a hung tesseract.js worker. */
export function setTesseractRecognizeForTests(
  fn: TesseractRecognize | null
): void {
  tesseractRecognizeOverride = fn;
}

/** @internal Tests only */
export function setCreateWorkerForTests(
  fn: TesseractCreateWorkerFn | null
): void {
  createWorkerOverride = fn;
}

const execFileAsync = promisify(execFile);

const DEFAULT_TESSERACT_BIN = "/usr/bin/tesseract";

const SUPERVISOR_SPLIT =
  /直屬主管|直属主管|supervisor\s*[:：]|主管\s*[:：]|fx\s+[a-z]/i;

const MAINLAND_HINT = /(?:^|[^\d])86[\s-]*1\d{10}|\+86|\(\s*86\s*\)/i;

/** Tel + Fax lines often include one agent mobile; single full-frame OCR is unreliable. */
export function nameCardOcrNeedsConsensus(ocrText: string): boolean {
  const section = agentSectionBeforeSupervisor(ocrText);
  return /tel\s*:/i.test(section) && /fax\s*:/i.test(section);
}

async function tesseractBinPath(): Promise<string | null> {
  const configured = process.env.TESSERACT_PATH?.trim();
  const candidate = configured || DEFAULT_TESSERACT_BIN;
  try {
    await access(candidate, constants.X_OK);
    return candidate;
  } catch {
    return null;
  }
}

async function tesseractJsOcr(
  imageBuffer: Buffer,
  languages = "eng"
): Promise<string> {
  const timeoutMs = getEnvTimeoutMs(
    "TESSERACT_JS_OCR_TIMEOUT_MS",
    DEFAULT_TESSERACT_JS_OCR_TIMEOUT_MS
  );
  const workerOptions = {
    logger: () => {},
    ...tesseractNodeWorkerOptions(),
  };

  if (tesseractRecognizeOverride) {
    try {
      const result = await promiseWithTimeout(
        tesseractRecognizeOverride(imageBuffer, languages, workerOptions),
        timeoutMs,
        "tesseract.js OCR"
      );
      return result.data.text ?? "";
    } catch {
      return "";
    }
  }

  const spawnScope = beginTesseractWorkerSpawnTracking();
  let workerApi: Awaited<ReturnType<TesseractCreateWorkerFn>> | undefined;
  let createPending: Promise<unknown> | undefined;
  try {
    const create = createWorkerOverride ?? loadTesseractCreateWorker();
    try {
      const createPromise = create(languages, 1, workerOptions);
      createPending = createPromise;
      void createPromise.catch(() => {});
      workerApi = await promiseWithTimeout(
        createPromise,
        timeoutMs,
        "tesseract.js createWorker"
      );
      const result = await promiseWithTimeout(
        workerApi.recognize(imageBuffer),
        timeoutMs,
        "tesseract.js OCR"
      );
      return result.data.text ?? "";
    } catch {
      await terminateTrackedWorkers(spawnScope.spawned);
      return "";
    } finally {
      if (workerApi) {
        void workerApi.terminate().catch(() => {});
      }
      await terminateTrackedWorkers(spawnScope.spawned);
    }
  } finally {
    spawnScope.restore();
    invalidateTesseractCreateWorkerModuleCache();
    void createPending;
  }
}

async function systemTesseractOcr(imageBuffer: Buffer): Promise<string> {
  const bin = await tesseractBinPath();
  if (!bin) return "";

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

/** Desk photos (keyboard/watermark) need center crops; flat card scans do not. */
function shouldTryDeskPhotoCrops(
  fullJsText: string,
  width: number,
  height: number
): boolean {
  if (pickWhatsAppFromNameCardOcr(fullJsText)) return false;
  if (width > height * 1.05) return true;
  if (/28hse|28hs8|F1\s*F\d|F10/i.test(fullJsText)) return true;
  return false;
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
    for (const frac of [0.18] as const) {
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

    const needsDeskPhotoCrops = shouldTryDeskPhotoCrops(fullJs, width, height);
    if (!needsDeskPhotoCrops) {
      // skip center crops for flat scans (avoids extra OCR noise on tight card scans)
    } else {
    const centerRects = [
      { id: "center-80", x: 0.1, y: 0.15, w: 0.8, h: 0.65, scale: 1 },
      { id: "center-80-2x", x: 0.1, y: 0.15, w: 0.8, h: 0.65, scale: 2 },
    ] as const;
    for (const rect of centerRects) {
      const x = Math.floor(width * rect.x);
      const y = Math.floor(height * rect.y);
      const w = Math.floor(width * rect.w);
      const h = Math.floor(height * rect.h);
      if (w < 80 || h < 80) continue;
      let cropped = img.clone().crop({ x, y, w, h });
      if (rect.scale > 1) cropped = cropped.scale(rect.scale);
      cropped.greyscale().normalize().contrast(0.15);
      const cropBuffer = await cropped.getBuffer("image/jpeg");
      const jsLangs = rect.scale >= 2 ? "eng+chi_tra" : "eng";
      const jsText = await tesseractJsOcr(cropBuffer, jsLangs);
      variants.push({ id: `js-${rect.id}`, text: jsText });
      const sysText = await systemTesseractOcr(cropBuffer);
      if (sysText.trim()) {
        variants.push({ id: `system-${rect.id}`, text: sysText });
      }
    }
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

function agentSectionBeforeSupervisor(ocrText: string): string {
  const idx = ocrText.search(SUPERVISOR_SPLIT);
  return idx >= 0 ? ocrText.slice(0, idx) : ocrText;
}

function collectSupervisorPhones(ocrText: string): Set<string> {
  const phones = new Set<string>();
  const idx = ocrText.search(SUPERVISOR_SPLIT);
  if (idx >= 0) {
    for (const phone of extractHkMobilesFromChunk(ocrText.slice(idx))) {
      phones.add(phone);
    }
  }
  const lines = ocrText.split(/\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (
      !/supervisor|主管|直屬|直属|lam\s*ken|lamken|浩然|楊|杨/i.test(line)
    ) {
      continue;
    }
    for (const phone of extractHkMobilesFromChunk(line)) phones.add(phone);
    for (const phone of extractHkMobilesFromChunk(lines[i + 1] ?? "")) {
      phones.add(phone);
    }
  }
  return phones;
}

function collectServiceHotlinePhones(ocrText: string): Set<string> {
  const phones = new Set<string>();
  for (const line of ocrText.split(/\n/)) {
    if (
      !/服務熱線|服务热线|服\s*務\s*熱\s*線|service\s*hotline|SPHMAAR|BEAR|服務.*熱線|服務.*热线/i.test(
        line
      ) &&
      !/\bHS\s*[:：]/i.test(line) &&
      !/6821\s*6615/.test(line.replace(/\s/g, ""))
    ) {
      continue;
    }
    for (const phone of extractHkMobilesFromChunk(line)) phones.add(phone);
  }
  return phones;
}

function collectFaxPhones(ocrText: string): Set<string> {
  const phones = new Set<string>();
  for (const line of ocrText.split(/\n/)) {
    const faxMatch = line.match(
      /fax\s*[:：]?\s*(?:\(852\)\s*)?(\d{4})\s*(\d{4})/i
    );
    if (!faxMatch) continue;
    const normalized = normalizeHongKongWhatsAppDigits(
      `${faxMatch[1]}${faxMatch[2]}`
    );
    if (normalized) phones.add(normalized);
  }
  return phones;
}

function collectDirectLinePhones(ocrText: string): Set<string> {
  const phones = new Set<string>();
  for (const line of ocrText.split(/\n/)) {
    if (!/direct\s*line|直線|直线/i.test(line)) continue;
    for (const phone of extractHkMobilesFromChunk(line)) phones.add(phone);
  }
  return phones;
}

function collectExcludedPhones(ocrText: string): Set<string> {
  const excluded = new Set<string>();
  const section = agentSectionBeforeSupervisor(ocrText);
  for (const phone of collectSupervisorPhones(ocrText)) excluded.add(phone);
  for (const phone of collectServiceHotlinePhones(ocrText)) excluded.add(phone);
  for (const phone of collectFaxPhones(ocrText)) excluded.add(phone);
  if (/mobile\s*phone|手提/i.test(section)) {
    for (const phone of collectDirectLinePhones(ocrText)) excluded.add(phone);
  }
  return excluded;
}

function isCropVariant(id: string): boolean {
  return (
    id.startsWith("js-crop-") ||
    id.startsWith("js-center-") ||
    id.startsWith("system-center-")
  );
}

function centerCropScaleFromVariantId(id: string): number {
  if (id.includes("center-80-3x")) return 3;
  if (id.includes("center-80-2x")) return 2;
  if (id.includes("center-80")) return 1;
  return 0;
}

function labeledPicksFromVariants(
  variants: NameCardOcrVariant[],
  excluded: Set<string>
): string[] {
  const picks = new Set<string>();
  for (const variant of variants) {
    const labeled = pickLabeledAgentMobile(variant.text, excluded);
    if (labeled && !excluded.has(labeled)) picks.add(labeled);
  }
  return [...picks];
}

/** When labeled OCR disagrees by one prefix digit but shares suffix, trust higher-scale crop. */
function pickLabeledFromBestCenterCrop(
  variants: NameCardOcrVariant[],
  excluded: Set<string>
): string | null {
  const labeledRows = variants
    .filter((v) => v.id.startsWith("js-center-"))
    .map((variant) => ({
      scale: centerCropScaleFromVariantId(variant.id),
      labeled: pickLabeledAgentMobile(variant.text, excluded),
    }))
    .filter((row) => row.labeled && !excluded.has(row.labeled!))
    .sort((a, b) => b.scale - a.scale);

  if (labeledRows.length === 0) return null;

  const bySuffix = new Map<string, { phone: string; scale: number }>();
  for (const row of labeledRows) {
    const phone = row.labeled!;
    const suffix = phone.slice(-4);
    const existing = bySuffix.get(suffix);
    if (!existing || row.scale > existing.scale) {
      bySuffix.set(suffix, { phone, scale: row.scale });
    }
  }

  if (bySuffix.size === 1) {
    return [...bySuffix.values()][0].phone;
  }

  return labeledRows[0].labeled ?? null;
}

export function resolveWhatsAppFromOcrVariants(
  variants: NameCardOcrVariant[]
): string | null {
  const fullJsText = variants.find((v) => v.id === "js-full")?.text ?? "";
  const exclusionContext =
    fullJsText ||
    variants.find((v) => v.id === "system-full")?.text ||
    variants.map((v) => v.text).join("\n");
  const excluded = collectExcludedPhones(exclusionContext);
  const fullJsPick = fullJsText
    ? pickWhatsAppFromNameCardOcr(fullJsText, excluded)
    : null;
  const systemFullText =
    variants.find((v) => v.id === "system-full")?.text ?? "";
  const systemFullPick = systemFullText
    ? pickWhatsAppFromNameCardOcr(systemFullText, excluded)
    : null;
  const telFaxConsensus = nameCardOcrNeedsConsensus(fullJsText);

  if (
    telFaxConsensus &&
    systemFullPick &&
    !excluded.has(systemFullPick) &&
    (!fullJsPick || systemFullPick !== fullJsPick)
  ) {
    return systemFullPick;
  }

  const votes = new Map<string, number>();

  for (const variant of variants) {
    let pick = pickWhatsAppFromNameCardOcr(variant.text, excluded);
    if (!pick || excluded.has(pick)) continue;

    if (telFaxConsensus && variant.id === "js-full") continue;

    if (isCropVariant(variant.id)) {
      if (excluded.has(pick)) continue;
      if (fullJsPick && pick !== fullJsPick && !telFaxConsensus) continue;
    }

    votes.set(pick, (votes.get(pick) ?? 0) + 1);
  }

  const bestCenterLabeled = pickLabeledFromBestCenterCrop(variants, excluded);
  if (bestCenterLabeled) return bestCenterLabeled;

  const unanimousLabeled = labeledPicksFromVariants(variants, excluded);
  if (unanimousLabeled.length === 1) return unanimousLabeled[0];

  if (votes.size === 0) {
    return unanimousLabeled.length === 1 ? unanimousLabeled[0] : null;
  }

  const ranked = [...votes.entries()].sort((a, b) => b[1] - a[1]);
  const [winner, winnerVotes] = ranked[0];
  if (ranked[1] && ranked[1][1] === winnerVotes) return null;

  if (winnerVotes >= 2) return winner;

  if (
    winnerVotes === 1 &&
    telFaxConsensus &&
    variants.some((v) => isCropVariant(v.id))
  ) {
    return winner;
  }

  if (votes.size === 1 && winnerVotes === 1) {
    if (telFaxConsensus && !variants.some((v) => isCropVariant(v.id))) {
      return null;
    }
    if (fullJsPick === winner) return winner;
    if (fullJsText) {
      const ambiguous = countAgentMobiles(fullJsText, excluded) >= 2;
      const labeled = pickLabeledAgentMobile(fullJsText, excluded);
      if (ambiguous && (!labeled || labeled !== winner)) return null;
    }
    return winner;
  }

  return null;
}

function countAgentMobiles(ocrText: string, excluded: Set<string>): number {
  const section = agentSectionBeforeSupervisor(ocrText);
  const phones = extractHkMobilesFromChunk(section).filter(
    (p) => !excluded.has(p)
  );
  return new Set(phones).size;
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
    /(?:\([86]52\)\s*)?(\d{4})\s*(\d{4})/g
  )) {
    const digits = `${match[1] ?? ""}${match[2] ?? ""}`;
    const normalized = normalizeHongKongWhatsAppDigits(digits);
    if (normalized) found.add(normalized);
  }
  return [...found];
}

function lineHasWhatsAppMarker(line: string): boolean {
  if (/whatsapp/i.test(line)) return true;
  if (/\(wa\)/i.test(line)) return true;
  if (/@\s*h\b/i.test(line)) return true;
  if (/\bw\s*a\s*[:：]/i.test(line)) return true;
  if (/\bwa\s*\)/i.test(line)) return true;
  return false;
}

function whatsappMarkedNumbers(section: string): string[] {
  const marked = new Set<string>();
  const lines = section.split(/\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!lineHasWhatsAppMarker(line)) continue;
    for (const phone of extractHkMobilesFromChunk(line)) marked.add(phone);
    if (!/whatsapp/i.test(line)) continue;
    const next = lines[i + 1] ?? "";
    if (/direct\s*line|fax|mobile\s*phone|直線|直线/i.test(next)) continue;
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

function pickLabeledAgentMobile(
  section: string,
  excluded: Set<string>
): string | null {
  const patterns = [
    /(?:mobile\s*phone|mobile|手提電話|手提电话|提\s*電\s*話|提\s*電\s*话)\s*[:：]\s*(?:\([86]52\)\s*)?(\d{4})\s*(\d{4})/i,
    /whatsapp\s*[\s:：]*(?:\([86]52\)\s*)?(\d{4})\s*(\d{4})/i,
    /(?:\([86]52\)\s*)?(\d{4})\s*(\d{4})\s*whatsapp/i,
    /#2RiG\s*[:：]\s*(?:\([86]52\)\s*)?(\d{4})\s*(\d{4})/i,
    /HRMIE\s*[:：]\s*(?:\([86]52\)\s*)?(\d{4})\s*(\d{4})/i,
    /\{S\d+[^:]*[:：]\s*(?:\([86]52\)\s*)?(\d{4})\s*(\d{4})/i,
  ];
  for (const pattern of patterns) {
    const match = section.match(pattern);
    if (!match) continue;
    const labeled = normalizeHongKongWhatsAppDigits(
      `${match[1]}${match[2]}`
    );
    if (labeled && !excluded.has(labeled)) return labeled;
  }

  for (const line of section.split(/\n/)) {
    if (
      /服務熱線|服务热线|服\s*務\s*熱\s*線|service\s*hotline|SPHMAAR|BEAR/i.test(
        line
      ) ||
      /\bHS\s*[:：]/i.test(line) ||
      /6821\s*6615/.test(line.replace(/\s/g, ""))
    ) {
      continue;
    }
    if (
      !/手提|提\s*電\s*話|#2RiG|HRMIE|\{S\d+|mobile\s*phone|\bmobile\b/i.test(
        line
      )
    ) {
      continue;
    }
    for (const phone of extractHkMobilesFromChunk(line)) {
      if (!excluded.has(phone)) return phone;
    }
  }

  return null;
}

function hasCentalineAmbiguousDualLine(section: string): boolean {
  const hasDirect = /直線|直线|direct\s*line/i.test(section);
  const hasHk = /\b香港\b|hong\s*kong\s*(?:mobile|line)/i.test(section);
  if (!hasDirect || !hasHk) return false;
  const mobiles = extractHkMobilesFromChunk(section);
  return mobiles.length >= 2 && whatsappMarkedNumbers(section).length === 0;
}

function hasDirectLineAndMobilePhone(section: string): boolean {
  return /direct\s*line|直線|直线/i.test(section) && /mobile\s*phone/i.test(section);
}

/**
 * Pick one WhatsApp / agent mobile from public name-card OCR text.
 * Returns wa.me digits (852…) or null when ambiguous.
 */
export function pickWhatsAppFromNameCardOcr(
  ocrText: string,
  excludedPhones: Set<string> = new Set()
): string | null {
  if (!ocrText.trim()) return null;
  if (MAINLAND_HINT.test(ocrText) && !/whatsapp/i.test(ocrText)) {
    // still allow if HK whatsapp explicitly marked in agent section
  }

  const section = agentSectionBeforeSupervisor(ocrText);

  if (hasCentalineAmbiguousDualLine(section)) {
    return null;
  }

  if (/direct\s*line|直線|直线/i.test(section) && !/mobile\s*phone/i.test(section)) {
    return null;
  }

  if (hasDirectLineAndMobilePhone(section)) {
    const labeled = pickLabeledAgentMobile(section, excludedPhones);
    if (labeled) return labeled;
    return null;
  }

  const labeled = pickLabeledAgentMobile(section, excludedPhones);
  if (labeled) return labeled;

  const marked = whatsappMarkedNumbers(section).filter(
    (p) => !excludedPhones.has(p)
  );
  if (marked.length === 1) return marked[0];
  if (marked.length > 1) return null;

  const licenseIdx = section.search(/[SE]-\d{5,6}/i);
  if (licenseIdx > 0) {
    const beforeLicense = section.slice(0, licenseIdx);
    const beforePhones = extractHkMobilesFromChunk(beforeLicense).filter(
      (p) => !excludedPhones.has(p)
    );
    const uniqueBefore = [...new Set(beforePhones)];
    if (uniqueBefore.length === 1) return uniqueBefore[0];
  }

  const mobiles = extractHkMobilesFromChunk(section).filter(
    (p) => !excludedPhones.has(p)
  );
  const uniqueMobiles = [...new Set(mobiles)];
  if (uniqueMobiles.length === 1) return uniqueMobiles[0];
  return null;
}

export async function pickWhatsAppFromNameCardImageBuffer(
  imageBuffer: Buffer
): Promise<string | null> {
  const variants = await buildNameCardOcrVariants(imageBuffer);
  return resolveWhatsAppFromOcrVariants(variants);
}