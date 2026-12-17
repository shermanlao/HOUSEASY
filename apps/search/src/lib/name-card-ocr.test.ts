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
const FIXTURE_VINCENT_CARD = path.join(
  __dirname,
  "fixtures/agent-namecard-vincent.jpg"
);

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

  it("flags Tel/Fax lines as needing multi-pass consensus", () => {
    const misread = `Tel: 2882 6782 Fax: 2565 6665 | @h 9837 3432`;
    assert.equal(nameCardOcrNeedsConsensus(misread), true);
    assert.equal(
      resolveWhatsAppFromOcrVariants([{ id: "js-full", text: misread }]),
      null
    );
  });

  it("Vincent card resolves to 85298373482 not misread 3432", async () => {
    const buffer = await readFile(FIXTURE_VINCENT_CARD);
    const pick = await pickWhatsAppFromNameCardImageBuffer(buffer);
    assert.equal(pick, "85298373482");
    assert.notEqual(pick, "85298373432");
  });
});