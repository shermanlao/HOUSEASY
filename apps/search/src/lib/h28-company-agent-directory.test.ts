import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  extractH28CompanyAgentDirectoryUrl,
  parseH28CompanyAgentDirectoryHtml,
  pickDirectoryAgentForContact,
  resolveWhatsAppFromDirectoryAgent,
} from "./h28-company-agent-directory";
import { ricacorpAgentUrlForLicense } from "./ricacorp-agent";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_DETAIL = path.join(__dirname, "h28-chloe-4144559.fixture.html");
const FIXTURE_DIRECTORY = path.join(
  __dirname,
  "h28-agent-directory-2691.fixture.html"
);

describe("h28 company agent directory", () => {
  it("extracts company directory URL from listing detail", async () => {
    const html = await readFile(FIXTURE_DETAIL, "utf8");
    assert.equal(
      extractH28CompanyAgentDirectoryUrl(html),
      "https://www.28hse.com/agent/2691"
    );
  });

  it("parses Chloe S-543155 mobile from directory page", async () => {
    const html = await readFile(FIXTURE_DIRECTORY, "utf8");
    const agents = parseH28CompanyAgentDirectoryHtml(html);
  const chloe = agents.find((a) => a.license === "S-543155");
    assert.equal(chloe?.whatsappPhone, "85252869896");
  });

  it("matches displayed contact by licence not colleague", async () => {
    const html = await readFile(FIXTURE_DIRECTORY, "utf8");
    const agents = parseH28CompanyAgentDirectoryHtml(html);
    const contact = { name: "刁佩儀 Chloe", license: "S-543155" };
    const row = pickDirectoryAgentForContact(agents, contact);
    assert.equal(row?.whatsappPhone, "85252869896");
    assert.equal(
      resolveWhatsAppFromDirectoryAgent(row!, contact),
      "85252869896"
    );
  });

  it("parses licence with spaces in directory block (Paul S-129646)", () => {
    const html = `
      <h4>陳曉生 Paul Chan</h4>
      <p>代理牌照 S - 129646 Tel: 852-94240580</p>
    `;
    const agents = parseH28CompanyAgentDirectoryHtml(html);
    assert.equal(agents.length, 1);
    assert.equal(agents[0]?.license, "S-129646");
    assert.equal(agents[0]?.whatsappPhone, "85294240580");
  });

  it("builds Ricacorp public URL from licence slug", () => {
    assert.equal(
      ricacorpAgentUrlForLicense("S-543155"),
      "https://property.ricacorp.com/hk/agent/s-543155"
    );
  });
});