import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  buildListingWhatsAppLink,
  normalizeHongKongWhatsAppDigits,
  pickAgentWhatsAppPhone,
} from "./whatsapp-contact";
import {
  decodeUrlFromNameCardQrImageBuffer,
  enrichH28AgentWhatsApp,
  extractAgentNameCardImageUrl,
  extractRicacorpAgentProfileUrls,
  parseRicacorpWhatsAppFromAgentPageHtml,
} from "./h28-agent-whatsapp";
import { pickWhatsAppFromNameCardImageBuffer } from "./name-card-ocr";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_CHERIE_HTML = path.join(__dirname, "h28-namecard-btn.fixture.html");
const FIXTURE_IVY_HTML = path.join(__dirname, "h28-namecard-ivy.fixture.html");
const FIXTURE_CHERIE_CARD = path.join(__dirname, "fixtures/agent-namecard-cherrie.jpg");
const FIXTURE_IVY_CARD = path.join(__dirname, "fixtures/agent-namecard-ivy.jpg");

describe("normalizeHongKongWhatsAppDigits", () => {
  it("accepts spaced HK mobile", () => {
    assert.equal(normalizeHongKongWhatsAppDigits("6282 1601"), "85262821601");
  });

  it("accepts 852 prefix", () => {
    assert.equal(normalizeHongKongWhatsAppDigits("85262821601"), "85262821601");
  });

  it("rejects landline", () => {
    assert.equal(normalizeHongKongWhatsAppDigits("2638 0234"), null);
  });

  it("rejects mainland mobile", () => {
    assert.equal(normalizeHongKongWhatsAppDigits("13800138000"), null);
  });
});

describe("buildListingWhatsAppLink", () => {
  it("builds wa.me with enquiry text", () => {
    const { href, missingPhone } = buildListingWhatsAppLink({
      whatsappPhone: "62821601",
      whatsappText: "你好，想查詢樓盤",
    });
    assert.equal(missingPhone, false);
    assert.ok(href?.startsWith("https://wa.me/85262821601?text="));
  });

  it("does not build text-only share picker URL", () => {
    const { href, missingPhone } = buildListingWhatsAppLink({
      whatsappText: "蔡卓怡 你好，我在 28Hse 看到這個樓盤",
    });
    assert.equal(href, null);
    assert.equal(missingPhone, true);
  });
});

describe("h28 agent whatsapp integration", () => {
  it("reads nameCardBtn attr", async () => {
    const html = await readFile(FIXTURE_CHERIE_HTML, "utf8");
    assert.ok(extractAgentNameCardImageUrl(html)?.includes("202608171002133236911"));
  });

  it("Cherrie card QR -> rc.061315", async () => {
    const buffer = await readFile(FIXTURE_CHERIE_CARD);
    assert.equal(
      await decodeUrlFromNameCardQrImageBuffer(buffer),
      "https://property.ricacorp.com/hk/agent/rc.061315"
    );
  });

  it("enriches Cherrie listing to 85262821601", async () => {
    const html = await readFile(FIXTURE_CHERIE_HTML, "utf8");
    const enriched = await enrichH28AgentWhatsApp(html, {
      name: "蔡卓怡",
      license: "S-535375",
      whatsappText: "查詢",
    });
    assert.equal(enriched.whatsappPhone, "85262821601");
    assert.ok(buildListingWhatsAppLink(enriched).href?.includes("85262821601"));
  });

  it("Ivy OCR resolves 85268492883 not wrong-profile 91554384", async () => {
    const buffer = await readFile(FIXTURE_IVY_CARD);
    const fromOcr = await pickWhatsAppFromNameCardImageBuffer(buffer);
    assert.equal(fromOcr, "85268492883");
    assert.notEqual(fromOcr, "85291554384");
  });

  it("enriches Ivy listing via OCR when shop QR profile mismatches", async () => {
    const html = await readFile(FIXTURE_IVY_HTML, "utf8");
    const enriched = await enrichH28AgentWhatsApp(html, {
      name: "朱少鋒 Ivy Zhu",
      license: "S-719748",
      whatsappText: "查詢",
    });
    assert.equal(enriched.whatsappPhone, "85268492883");
    assert.notEqual(enriched.whatsappPhone, "85291554384");
  });

  it("parses ricacorp server app state", () => {
    const snippet = `<script id="serverApp-state" type="application/json">{&q;AGENT&q;:{&q;whatsapp&q;:&q;62821601&q;,&q;licenseNo&q;:&q;S-535375&q;}}</script>`;
    assert.equal(parseRicacorpWhatsAppFromAgentPageHtml(snippet), "85262821601");
  });

  it("ignores ricacorp logo without agent path", () => {
    const html = `<img src="https://www.28hse.com/assets/img/agent/RICACORP.jpg" />`;
    assert.deepEqual(extractRicacorpAgentProfileUrls(html), []);
  });

  it("leaves whatsappPhone unset when no card", async () => {
    const enriched = await enrichH28AgentWhatsApp(`<div>美聯</div>`, {
      name: "代理",
      whatsappText: "查詢",
    });
    assert.equal(enriched.whatsappPhone, undefined);
    assert.equal(buildListingWhatsAppLink(enriched).href, null);
  });
});