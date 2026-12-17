import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  normalizeAgentLicense,
  parseRicacorpAgentProfileFromHtml,
  ricacorpProfileConflictsWithContact,
  ricacorpProfileMatchesListingContact,
} from "./ricacorp-agent";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_CHLOE_RICA = path.join(
  __dirname,
  "fixtures/ricacorp-chloe-s-543155.fixture.html"
);

describe("ricacorp profile matching", () => {
  it("normalizes spaced licence text", () => {
    assert.equal(normalizeAgentLicense("S - 129646"), "S-129646");
  });

  it("matches by licence", () => {
    assert.equal(
      ricacorpProfileMatchesListingContact(
        { licenseNo: "S-535375", chineseName: "蔡卓怡" },
        { name: "蔡卓怡", license: "S-535375" }
      ),
      true
    );
  });

  it("parses Chloe S-543155 public profile mobile", async () => {
    const html = await readFile(FIXTURE_CHLOE_RICA, "utf8");
    const profile = parseRicacorpAgentProfileFromHtml(
      html,
      "https://property.ricacorp.com/hk/agent/s-543155"
    );
    assert.equal(profile?.licenseNo, "S-543155");
    assert.equal(profile?.whatsappDigits, "85252869896");
    assert.equal(
      ricacorpProfileMatchesListingContact(profile!, {
        name: "刁佩儀 Chloe",
        license: "S-543155",
      }),
      true
    );
  });

  it("conflicts when licences differ (Ivy vs wrong QR profile)", () => {
    assert.equal(
      ricacorpProfileConflictsWithContact(
        { licenseNo: "S-587038", chineseName: "趙君陽" },
        { name: "朱少鋒 Ivy Zhu", license: "S-719748" }
      ),
      true
    );
    assert.equal(
      ricacorpProfileMatchesListingContact(
        { licenseNo: "S-587038", displayName: "Jim Chiu" },
        { name: "朱少鋒 Ivy Zhu", license: "S-719748" }
      ),
      false
    );
  });
});