import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  agentContactForEnrich,
  buildListingWhatsAppLink,
  normalizeHongKongWhatsAppDigits,
  pickAgentWhatsAppPhone,
  preferStoredWhatsAppPhone,
} from "./whatsapp-contact";
import {
  decodeUrlFromNameCardQrImageBuffer,
  enrichH28AgentWhatsApp,
  extractAgentNameCardImageUrl,
  extractRicacorpAgentProfileUrls,
  parseRicacorpWhatsAppFromAgentPageHtml,
} from "./h28-agent-whatsapp";
import {
  extractAgentNameCardForContact,
  parseH28AgentBlocksFromHtml,
  pickAgentBlockForContact,
} from "./h28-agent-blocks";
import { pickWhatsAppFromNameCardImageBuffer } from "./name-card-ocr";
import { parseH28DetailHtml } from "../sync/h28";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_CHERIE_HTML = path.join(__dirname, "h28-namecard-btn.fixture.html");
const FIXTURE_IVY_HTML = path.join(__dirname, "h28-namecard-ivy.fixture.html");
const FIXTURE_MULTI_4144222 = path.join(__dirname, "h28-multi-4144222.fixture.html");
const FIXTURE_MULTI_4144247 = path.join(__dirname, "h28-multi-4144247.fixture.html");
const FIXTURE_CHLOE_DETAIL = path.join(__dirname, "h28-chloe-4144559.fixture.html");
const FIXTURE_CHLOE_RICA = path.join(
  __dirname,
  "fixtures/ricacorp-chloe-s-543155.fixture.html"
);
const FIXTURE_DIRECTORY_2691 = path.join(
  __dirname,
  "h28-agent-directory-2691.fixture.html"
);
const FIXTURE_CHERIE_CARD = path.join(__dirname, "fixtures/agent-namecard-cherrie.jpg");
const FIXTURE_IVY_CARD = path.join(__dirname, "fixtures/agent-namecard-ivy.jpg");
const FIXTURE_BILLY_CARD = path.join(__dirname, "fixtures/agent-namecard-billy.jpg");
const FIXTURE_VINCENT_CARD = path.join(__dirname, "fixtures/agent-namecard-vincent.jpg");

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

  it("parses lowercase agent licence from detail html", async () => {
    const html = await readFile(FIXTURE_CHERIE_HTML, "utf8");
    const detail = parseH28DetailHtml(html, "sale");
    assert.equal(detail.metadata.agentContact?.license, "S-535375");
  });

  it("property-4144222 uses displayed contact Billy card not first agent", async () => {
    const html = await readFile(FIXTURE_MULTI_4144222, "utf8");
    const contact = { name: "黃華標 Billy Wong", license: "S-460257", whatsappText: "查詢" };
    const blocks = parseH28AgentBlocksFromHtml(html);
    const block = pickAgentBlockForContact(blocks, contact);
    assert.ok(block?.nameCardImageUrl?.includes("202102010308432400499"));
    assert.ok(!block?.nameCardImageUrl?.includes("202207221237212928514"));

    const cardUrl = extractAgentNameCardForContact(html, contact);
    assert.equal(cardUrl, block?.nameCardImageUrl);

    const fromOcr = await pickWhatsAppFromNameCardImageBuffer(
      await readFile(FIXTURE_BILLY_CARD)
    );
    assert.equal(fromOcr, "85290839592");

    const enriched = await enrichH28AgentWhatsApp(html, contact);
    assert.equal(enriched.whatsappPhone, "85290839592");
    assert.notEqual(enriched.whatsappPhone, "85291363448");
  });

  it("property-4144247 uses displayed contact Vincent card not May Li", async () => {
    const html = await readFile(FIXTURE_MULTI_4144247, "utf8");
    const contact = { name: "胡勇 Vincent Wu", license: "E-497644", whatsappText: "查詢" };
    const block = pickAgentBlockForContact(parseH28AgentBlocksFromHtml(html), contact);
    assert.ok(block?.nameCardImageUrl?.includes("202605041550326489019"));
    assert.ok(!block?.nameCardImageUrl?.includes("202112121030348393851"));

    const fromOcr = await pickWhatsAppFromNameCardImageBuffer(
      await readFile(FIXTURE_VINCENT_CARD)
    );
    assert.equal(fromOcr, "85298373482");
    assert.notEqual(fromOcr, "85298373432");
    assert.notEqual(fromOcr, "85268884855");

    const enriched = await enrichH28AgentWhatsApp(html, contact);
    assert.equal(enriched.whatsappPhone, "85298373482");
    assert.notEqual(enriched.whatsappPhone, "85268884855");
  });

  it("does not attach another agent card when displayed contact is unmatched", async () => {
    const html = await readFile(FIXTURE_MULTI_4144222, "utf8");
    const enriched = await enrichH28AgentWhatsApp(html, {
      name: "未知代理 Unknown Agent",
      whatsappText: "查詢",
    });
    assert.equal(enriched.nameCardImageUrl, undefined);
    assert.equal(enriched.whatsappPhone, undefined);
  });

  it("preferStoredWhatsAppPhone keeps Jackie production number over enrich", () => {
    const stored = { whatsappPhone: "85293447680", license: "S-504895" };
    const enriched = {
      whatsappPhone: "85263609780",
      agentProfileUrl: "https://property.ricacorp.com/hk/agent/s-504895",
    };
    const kept = preferStoredWhatsAppPhone(stored, enriched);
    assert.equal(kept.whatsappPhone, "85293447680");
    assert.equal(kept.agentProfileUrl, enriched.agentProfileUrl);
  });

  it("agentContactForEnrich passes stored phone into enrich input", () => {
    const merged = agentContactForEnrich(
      { name: "Jackie", license: "S-504895", whatsappText: "hi" },
      { whatsappPhone: "85293447680" }
    );
    assert.equal(merged.whatsappPhone, "85293447680");
  });

  it("name card beats Ricacorp licence slug when numbers differ", async () => {
    const html = await readFile(FIXTURE_MULTI_4144222, "utf8");
    const contact = {
      name: "黃華標 Billy Wong",
      license: "S-460257",
      whatsappText: "查詢",
    };
    const wrongLicenceHtml = `<script id="serverApp-state" type="application/json">${JSON.stringify(
      {
        AGENT: { whatsapp: "99999999", licenseNo: "S-460257", mobile: "99999999" },
      }
    )}</script>`;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("property.ricacorp.com/hk/agent/s-460257")) {
        return new Response(wrongLicenceHtml, { status: 200 });
      }
      return originalFetch(input);
    };
    try {
      const enriched = await enrichH28AgentWhatsApp(html, contact);
      assert.equal(enriched.whatsappPhone, "85290839592");
      assert.notEqual(enriched.whatsappPhone, "85299999999");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("Chloe 4144559 enriches via Ricacorp licence slug (no name card)", async () => {
    const detail = await readFile(FIXTURE_CHLOE_DETAIL, "utf8");
    const ricacorp = await readFile(FIXTURE_CHLOE_RICA, "utf8");
    const directory = await readFile(FIXTURE_DIRECTORY_2691, "utf8");
    const contact = {
      name: "刁佩儀 Chloe",
      license: "S-543155",
      whatsappText: "刁佩儀 你好，我在 28Hse 看到這個樓盤",
    };

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("property.ricacorp.com/hk/agent/s-543155")) {
        return new Response(ricacorp, { status: 200 });
      }
      if (url.includes("www.28hse.com/agent/2691")) {
        return new Response(directory, { status: 200 });
      }
      return originalFetch(input);
    };

    try {
      const enriched = await enrichH28AgentWhatsApp(detail, contact);
      assert.equal(enriched.whatsappPhone, "85252869896");
      const link = buildListingWhatsAppLink(enriched);
      assert.ok(link.href?.startsWith("https://wa.me/85252869896?text="));
      assert.equal(link.missingPhone, false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});