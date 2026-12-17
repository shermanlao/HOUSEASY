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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_HTML = path.join(__dirname, "h28-namecard-btn.fixture.html");
const FIXTURE_CARD = path.join(__dirname, "fixtures/agent-namecard-cherrie.jpg");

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
    assert.ok(href?.includes(encodeURIComponent("你好，想查詢樓盤")));
  });

  it("does not build text-only share picker URL", () => {
    const { href, missingPhone } = buildListingWhatsAppLink({
      whatsappText: "蔡卓怡 你好，我在 28Hse 看到這個樓盤",
    });
    assert.equal(href, null);
    assert.equal(missingPhone, true);
  });

  it("uses contact phone when whatsappPhone omitted", () => {
    const { href } = buildListingWhatsAppLink({
      phone: "91234567",
      whatsappText: "查詢",
    });
    assert.equal(href, "https://wa.me/85291234567?text=" + encodeURIComponent("查詢"));
  });
});

describe("pickAgentWhatsAppPhone", () => {
  it("prefers whatsappPhone over phone", () => {
    assert.equal(
      pickAgentWhatsAppPhone({
        whatsappPhone: "62821601",
        phone: "26380234",
      }),
      "85262821601"
    );
  });
});

describe("h28 agent whatsapp helpers", () => {
  it("extracts ricacorp profile URL from html", () => {
    const html = `<a href="https://property.ricacorp.com/hk/agent/rc.061315">agent</a>`;
    assert.deepEqual(extractRicacorpAgentProfileUrls(html), [
      "https://property.ricacorp.com/hk/agent/rc.061315",
    ]);
  });

  it("ignores ricacorp company logo paths without agent id", () => {
    const html = `<img src="https://www.28hse.com/assets/img/agent/RICACORP.jpg" />`;
    assert.deepEqual(extractRicacorpAgentProfileUrls(html), []);
  });

  it("reads name card URL from nameCardBtn attr", async () => {
    const html = await readFile(FIXTURE_HTML, "utf8");
    assert.equal(
      extractAgentNameCardImageUrl(html),
      "https://i1.28hse.com/2026/08/202608171002133236911_large.jpg"
    );
  });

  it("decodes ricacorp agent URL from name-card QR", async () => {
    const buffer = await readFile(FIXTURE_CARD);
    const decoded = await decodeUrlFromNameCardQrImageBuffer(buffer);
    assert.equal(decoded, "https://property.ricacorp.com/hk/agent/rc.061315");
  });

  it("parses ricacorp server app state", () => {
    const snippet = `<script id="serverApp-state" type="application/json">{&q;AGENT&q;:{&q;whatsapp&q;:&q;62821601&q;,&q;mobile&q;:&q;62821601&q;}}</script>`;
    assert.equal(parseRicacorpWhatsAppFromAgentPageHtml(snippet), "85262821601");
  });

  it("enriches reported listing pattern to 62821601 via name card", async () => {
    const html = await readFile(FIXTURE_HTML, "utf8");
    const enquiry =
      "蔡卓怡 你好，我在 28Hse 看到這個 玖瓏山 售 $2,800 萬元 樓盤(ID:4144305)。";
    const enriched = await enrichH28AgentWhatsApp(html, {
      name: "蔡卓怡",
      whatsappText: enquiry,
    });
    assert.equal(enriched.whatsappPhone, "85262821601");
    assert.equal(
      enriched.agentProfileUrl,
      "https://property.ricacorp.com/hk/agent/rc.061315"
    );
    const { href, missingPhone } = buildListingWhatsAppLink(enriched);
    assert.equal(missingPhone, false);
    assert.ok(href?.startsWith("https://wa.me/85262821601?text="));
  });

  it("leaves whatsappPhone unset when no card and no phone", async () => {
    const html = `<div class="agent">美聯物業</div>`;
    const enriched = await enrichH28AgentWhatsApp(html, {
      name: "代理",
      whatsappText: "查詢樓盤",
    });
    assert.equal(enriched.whatsappPhone, undefined);
    assert.equal(buildListingWhatsAppLink(enriched).href, null);
  });
});