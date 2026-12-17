import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildListingWhatsAppLink,
  normalizeHongKongWhatsAppDigits,
  pickAgentWhatsAppPhone,
} from "./whatsapp-contact";
import {
  extractRicacorpAgentProfileUrls,
  parseRicacorpWhatsAppFromAgentPageHtml,
} from "./h28-agent-whatsapp";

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

  it("parses ricacorp server app state", () => {
    const snippet = `<script id="serverApp-state" type="application/json">{&q;AGENT&q;:{&q;whatsapp&q;:&q;62821601&q;,&q;mobile&q;:&q;62821601&q;}}</script>`;
    assert.equal(parseRicacorpWhatsAppFromAgentPageHtml(snippet), "85262821601");
  });
});