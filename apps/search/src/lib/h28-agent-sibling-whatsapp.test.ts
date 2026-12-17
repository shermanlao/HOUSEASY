import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { agentContactForEnrich } from "./whatsapp-contact";
import { parsedAgentContactSupersedesStored } from "./h28-listing-detail-validity";
import { enrichAgentWhatsAppForStoredListing } from "./h28-agent-sibling-whatsapp";
import { pickAgentWhatsAppPhone } from "./whatsapp-contact";
import { parseH28DetailHtml } from "../sync/h28";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_REDIRECT = path.join(__dirname, "h28-estate-redirect.fixture.html");
const FIXTURE_LIVE_BENNY = path.join(__dirname, "h28-benny-4144540.fixture.html");
const FIXTURE_BENNY_CARD = path.join(
  __dirname,
  "fixtures/agent-namecard-benny-photo.jpg"
);

const BENNY_STORED = {
  name: "吳家希 Benny Ng",
  license: "S-378743",
  whatsappText: "吳家希 你好，我在 28Hse 看到這個樓盤",
};

describe("agent contact merge on expired 28Hse detail", () => {
  it("does not let Squarefoot redirect replace stored Benny identity", async () => {
    const html = await readFile(FIXTURE_REDIRECT, "utf8");
    const parsed = {
      name: "Squarefoot 樓盤",
      whatsappText: "x",
    };
    assert.equal(
      parsedAgentContactSupersedesStored(parsed, BENNY_STORED, html, "4018281"),
      false
    );
    const merged = agentContactForEnrich(parsed, BENNY_STORED, {
      html,
      externalId: "4018281",
    });
    assert.equal(merged.name, "吳家希 Benny Ng");
    assert.equal(merged.license, "S-378743");
    assert.equal(merged.phone, undefined);
    const parsedFromRedirect = parseH28DetailHtml(html, "sale").metadata
      ?.agentContact;
    assert.ok(parsedFromRedirect?.phone?.includes("27488080"));
    const mergedParsed = agentContactForEnrich(parsedFromRedirect, BENNY_STORED, {
      html,
      externalId: "4018281",
    });
    assert.equal(mergedParsed.phone, undefined);
  });

  it("expired Benny enriches from live sibling name card (js OCR only)", async () => {
    const redirectHtml = await readFile(FIXTURE_REDIRECT, "utf8");
    const liveHtml = await readFile(FIXTURE_LIVE_BENNY, "utf8");
    const cardBuffer = await readFile(FIXTURE_BENNY_CARD);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("202605111650322087045_large.jpg")) {
        return new Response(cardBuffer, {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        });
      }
      return originalFetch(input);
    };

    const prevTess = process.env.TESSERACT_PATH;
    process.env.TESSERACT_PATH = "/tmp/nobin/no-tesseract";

    try {
      const enriched = await enrichAgentWhatsAppForStoredListing({
        html: redirectHtml,
        externalId: "4018281",
        type: "sale",
        storedContact: BENNY_STORED,
        parsedContact: { name: "Squarefoot 樓盤" },
        listingId: "expired-benny-1",
        siblingsOverride: [
          {
            id: "live-benny",
            externalId: "4144540",
            detailUrl: "https://www.28hse.com/buy/apartment/property-4144540",
            type: "sale",
            metadata: JSON.stringify({ agentContact: BENNY_STORED }),
          },
        ],
        fetchSiblingHtml: async () => liveHtml,
      });
      assert.equal(pickAgentWhatsAppPhone(enriched), "85260872576");
      assert.equal(enriched.name, "吳家希 Benny Ng");
      assert.equal(enriched.license, "S-378743");
      assert.equal(enriched.phone, undefined);
      assert.notEqual(pickAgentWhatsAppPhone(enriched), "85268216615");
    } finally {
      globalThis.fetch = originalFetch;
      if (prevTess === undefined) delete process.env.TESSERACT_PATH;
      else process.env.TESSERACT_PATH = prevTess;
    }
  });

  it("expired Jackie prefers sibling name-card 85293447680 over Ricacorp licence", async () => {
    const redirectHtml = await readFile(
      path.join(__dirname, "h28-jackie-4012798-redirect.fixture.html"),
      "utf8"
    );
    const JACKIE_STORED = {
      name: "萬頴心 Man Wing Sum Jackie",
      license: "S-504895",
      whatsappText: "查詢",
    };
    const wrongRica = `<script id="serverApp-state" type="application/json">${JSON.stringify(
      {
        AGENT: {
          mobile: "63609780",
          licenseNo: "S-504895",
        },
      }
    )}</script>`;

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("property.ricacorp.com/hk/agent/s-504895")) {
        return new Response(wrongRica, { status: 200 });
      }
      return originalFetch(input);
    };

    const prevTess = process.env.TESSERACT_PATH;
    process.env.TESSERACT_PATH = "/tmp/nobin/no-tesseract";

    try {
      const enriched = await enrichAgentWhatsAppForStoredListing({
        html: redirectHtml,
        externalId: "4012798",
        type: "sale",
        storedContact: JACKIE_STORED,
        parsedContact: { name: "Squarefoot 樓盤" },
        listingId: "expired-jackie",
        siblingsOverride: [
          {
            id: "live-jackie",
            externalId: "4144249",
            detailUrl: "https://www.28hse.com/buy/apartment/property-4144249",
            type: "sale",
            metadata: JSON.stringify({
              agentContact: {
                ...JACKIE_STORED,
                whatsappPhone: "85293447680",
              },
            }),
          },
        ],
      });
      assert.equal(pickAgentWhatsAppPhone(enriched), "85293447680");
      assert.notEqual(pickAgentWhatsAppPhone(enriched), "85263609780");
      assert.equal(enriched.agentProfileUrl, undefined);
      assert.equal(enriched.phone, undefined);
    } finally {
      globalThis.fetch = originalFetch;
      if (prevTess === undefined) delete process.env.TESSERACT_PATH;
      else process.env.TESSERACT_PATH = prevTess;
    }
  });
});