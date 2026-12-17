import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  nameCardOcrNeedsConsensus,
  pickWhatsAppFromNameCardImageBuffer,
  pickWhatsAppFromNameCardOcr,
  resolveWhatsAppFromOcrVariants,
} from "./name-card-ocr";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = path.join(__dirname, "fixtures");
const FIXTURE_VINCENT_CARD = path.join(FIXTURE_DIR, "agent-namecard-vincent.jpg");
const FIXTURE_BILLY_CARD = path.join(FIXTURE_DIR, "agent-namecard-billy.jpg");
const FIXTURE_CHERIE_CARD = path.join(FIXTURE_DIR, "agent-namecard-cherrie.jpg");
const FIXTURE_IVY_CARD = path.join(FIXTURE_DIR, "agent-namecard-ivy.jpg");
const OCR_VARIANTS = path.join(FIXTURE_DIR, "ocr-variants");

async function loadOcrVariants(name: string) {
  return JSON.parse(
    await readFile(path.join(OCR_VARIANTS, name), "utf8")
  ) as { id: string; text: string }[];
}

async function withTesseractPath(
  value: string | undefined,
  fn: () => Promise<void>
): Promise<void> {
  const prev = process.env.TESSERACT_PATH;
  if (value === undefined) delete process.env.TESSERACT_PATH;
  else process.env.TESSERACT_PATH = value;
  try {
    await fn();
  } finally {
    if (prev === undefined) delete process.env.TESSERACT_PATH;
    else process.env.TESSERACT_PATH = prev;
  }
}

describe("pickWhatsAppFromNameCardOcr", () => {
  it("prefers duplicate WhatsApp line (Ivy-style OCR)", () => {
    const text = `Zhu Shaofeng Ivy
Property Consultant
6849 2883
6849 2883
ivyzhu@ricacorp.com
S-719748
Supervisor Ryan Kwok 9792 6870`;
    assert.equal(pickWhatsAppFromNameCardOcr(text), "85268492883");
  });

  it("excludes supervisor numbers", () => {
    const text = `Mobile: 9136 3448
Supervisor : Kenny Mak 9222 2585`;
    assert.equal(pickWhatsAppFromNameCardOcr(text), "85291363448");
  });

  it("returns null for Centaline 直線 + 香港 without WhatsApp label", () => {
    const text = `Ivan 6021 8176 直線 9252 6001 香港`;
    assert.equal(pickWhatsAppFromNameCardOcr(text), null);
  });

  it("reads Mobile: label before supervisor block", () => {
    const text = `May K. W. Yung
Mobile: 9136 3448
Supervisor: Kenny Mak 9222 2585`;
    assert.equal(pickWhatsAppFromNameCardOcr(text), "85291363448");
  });

  it("accepts single Jackie-style mobile before licence", () => {
    const text = `Jackie Senior Account Manager 9344 7680 jackieman@centanet.com`;
    assert.equal(pickWhatsAppFromNameCardOcr(text), "85293447680");
  });

  it("prefers Mobile Phone over Direct Line (Lok)", () => {
    const text = `Lok Tsz Lung
Tuen Mun Ocean Walk Branch
WhatsApp
Direct Line (852) 6020 9250
Mobile Phone: (852) 6753 7239
S-430644`;
    assert.equal(pickWhatsAppFromNameCardOcr(text), "85267537239");
    assert.notEqual(pickWhatsAppFromNameCardOcr(text), "85260209250");
  });

  it("does not treat Walk in branch name as WhatsApp", () => {
    const text = `Tuen Mun Ocean Walk Branch
Direct Line (852) 6020 9250`;
    assert.equal(pickWhatsAppFromNameCardOcr(text), null);
  });

  it("flags Tel/Fax lines as needing multi-pass consensus", () => {
    const misread = `Tel: 2882 6782 Fax: 2565 6665 | @h 9837 3432`;
    assert.equal(nameCardOcrNeedsConsensus(misread), true);
    assert.equal(
      resolveWhatsAppFromOcrVariants([{ id: "js-full", text: misread }]),
      null
    );
  });
});

describe("resolveWhatsAppFromOcrVariants (regression fixtures)", () => {
  it("Jackie with native tesseract votes", async () => {
    const variants = await loadOcrVariants("jackie-native.json");
    assert.equal(resolveWhatsAppFromOcrVariants(variants), "85293447680");
  });

  it("Jackie without native tesseract", async () => {
    const variants = await loadOcrVariants("jackie-no-native.json");
    assert.equal(resolveWhatsAppFromOcrVariants(variants), "85293447680");
    assert.notEqual(resolveWhatsAppFromOcrVariants(variants), "85290624903");
  });

  it("Sam Yim prefers agent WhatsApp not supervisor", async () => {
    const variants = await loadOcrVariants("sam-native.json");
    assert.equal(resolveWhatsAppFromOcrVariants(variants), "85259620865");
    assert.notEqual(resolveWhatsAppFromOcrVariants(variants), "85293584705");
  });

  it("Lok uses mobile not direct line", async () => {
    const variants = await loadOcrVariants("lok-centanet.json");
    assert.equal(resolveWhatsAppFromOcrVariants(variants), "85267537239");
  });

  it("Paul 4142969 uses Mobile line despite noisy full-frame OCR", async () => {
    const variants = await loadOcrVariants("paul-chan-4142969.json");
    assert.equal(resolveWhatsAppFromOcrVariants(variants), "85294240580");
  });
});

describe("Centaline photographed name card", () => {
  it("Benny desk photo resolves with tesseract.js only (no native binary)", async () => {
    const buffer = await readFile(
      path.join(FIXTURE_DIR, "agent-namecard-benny-photo.jpg")
    );
    await withTesseractPath("/missing/nonexistent", async () => {
      const pick = await pickWhatsAppFromNameCardImageBuffer(buffer);
      assert.equal(pick, "85260872576");
      assert.notEqual(pick, "85268216615");
    });
  });

  it("excludes service hotline when OCR labels 手提 vs 服務熱線", () => {
    const text = `SPHMAAR : (852) 6821 6615
#2RiG : (852) 6087 2576`;
    assert.equal(pickWhatsAppFromNameCardOcr(text), "85260872576");
    assert.notEqual(pickWhatsAppFromNameCardOcr(text), "85268216615");
  });
});

describe("pickWhatsAppFromNameCardImageBuffer env", () => {
  it("Vincent resolves with default native tesseract", async () => {
    const buffer = await readFile(FIXTURE_VINCENT_CARD);
    await withTesseractPath(undefined, async () => {
      const pick = await pickWhatsAppFromNameCardImageBuffer(buffer);
      assert.equal(pick, "85298373482");
      assert.notEqual(pick, "85298373432");
    });
  });

  it("Vincent resolves without native tesseract", async () => {
    const buffer = await readFile(FIXTURE_VINCENT_CARD);
    await withTesseractPath("/missing", async () => {
      const pick = await pickWhatsAppFromNameCardImageBuffer(buffer);
      assert.equal(pick, "85298373482");
      assert.notEqual(pick, "85298373432");
    });
  });

  it("Cherrie card OCR without native tesseract does not invent a number", async () => {
    const buffer = await readFile(FIXTURE_CHERIE_CARD);
    await withTesseractPath("/missing", async () => {
      const pick = await pickWhatsAppFromNameCardImageBuffer(buffer);
      assert.ok(pick === null || pick === "85262821601");
    });
  });

  it("Billy card without native tesseract", async () => {
    const buffer = await readFile(FIXTURE_BILLY_CARD);
    await withTesseractPath("/missing", async () => {
      assert.equal(
        await pickWhatsAppFromNameCardImageBuffer(buffer),
        "85290839592"
      );
    });
  });

  it("Ivy card without native tesseract", async () => {
    const buffer = await readFile(FIXTURE_IVY_CARD);
    await withTesseractPath("/missing", async () => {
      assert.equal(
        await pickWhatsAppFromNameCardImageBuffer(buffer),
        "85268492883"
      );
    });
  });
});