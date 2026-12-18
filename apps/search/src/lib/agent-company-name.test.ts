import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as cheerio from "cheerio";
import {
  extractH28CompanyName,
  sanitizeAgentCompanyName,
} from "./agent-company-name";
import { parseH28DetailHtml } from "../sync/h28";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const BENNY_FIXTURE = join(import.meta.dirname, "h28-benny-4144540.fixture.html");

const STORED_BENNY_LEAK =
  "中原地產代理限公司.sqf2d-company > h4.ui.header a.company_fullname_btn::after{ content:none !important; }營業名稱（營業詳情說明書上所載）中原地產代理有限公司";

const STORED_MEILON_LEAK =
  "美聯物業代理有限公司.sqf2d-company > h4.ui.header a.company_fullname_btn::after{ content:none !important; }營業名稱（營業詳情說明書上所載）美聯物業代理有限公司";

const STORED_CENTALINE_SHORT_LABEL =
  "中原地產代理限公司.sqf2d-company > h4.ui.header a.company_fullname_btn::after{ content:none !important; }營業名稱（營業詳情說明書所載）中原地產代理有限公司";

const STORED_HKP_BILLY =
  "香港置業(地產代理).sqf2d-company > h4.ui.header a.company_fullname_btn::after{ content:none !important; }營業名稱（營業詳情說明書上所載）香港置業";

const STORED_MLP_BRANCH =
  "美聯物業(麗城分行).sqf2d-company > h4.ui.header a.company_fullname_btn::after{ content:none !important; }營業名稱（營業詳情說明書上所載）美聯物業";

describe("sanitizeAgentCompanyName", () => {
  it("cleans stored 28Hse CSS and label leakage (中原)", () => {
    assert.equal(sanitizeAgentCompanyName(STORED_BENNY_LEAK), "中原地產代理有限公司");
  });

  it("cleans stored leakage for another agency (美聯)", () => {
    assert.equal(sanitizeAgentCompanyName(STORED_MEILON_LEAK), "美聯物業代理有限公司");
  });

  it("strips short licence label without 上 (4134929 cohort)", () => {
    assert.equal(
      sanitizeAgentCompanyName(STORED_CENTALINE_SHORT_LABEL),
      "中原地產代理有限公司"
    );
  });

  it("dedupes 香港置業 link text and short licensed name (Billy 4144222)", () => {
    assert.equal(sanitizeAgentCompanyName(STORED_HKP_BILLY), "香港置業(地產代理)");
  });

  it("dedupes 美聯 branch link and short licensed name (4136892)", () => {
    assert.equal(sanitizeAgentCompanyName(STORED_MLP_BRANCH), "美聯物業(麗城分行)");
  });

  it("leaves already-clean names unchanged", () => {
    assert.equal(sanitizeAgentCompanyName("利嘉閣地產有限公司"), "利嘉閣地產有限公司");
    assert.equal(sanitizeAgentCompanyName(" 香港置業代理有限公司 "), "香港置業代理有限公司");
    assert.equal(sanitizeAgentCompanyName("中原地產代理有限公司"), "中原地產代理有限公司");
    assert.equal(sanitizeAgentCompanyName("美聯物業代理有限公司"), "美聯物業代理有限公司");
  });
});

describe("extractH28CompanyName", () => {
  it("parses company block with inline style on detail HTML", () => {
    const html = `<html><body>
<div class="sqf2d-company">
<h4 class="ui header">
<a class="company_fullname_btn" href="/agent/2189">中原地產代理限公司</a>
<style>.sqf2d-company > h4.ui.header a.company_fullname_btn::after{ content:none !important; }</style>
營業名稱（營業詳情說明書上所載）中原地產代理有限公司
</h4>
</div>
<h4>吳家希 Benny Ng</h4>
</body></html>`;
    const $ = cheerio.load(html);
    const bodyText = $("body").text().replace(/\s+/g, " ");
    assert.equal(extractH28CompanyName($, bodyText), "中原地產代理有限公司");
  });

  it("parses 香港置業 without 有限公司 on licensed line", () => {
    const html = `<html><body>
<h4 class="ui header">
<a class="company_fullname_btn">香港置業(地產代理)</a>
<style>.sqf2d-company > h4.ui.header a.company_fullname_btn::after{ content:none !important; }</style>
營業名稱（營業詳情說明書上所載）香港置業
</h4>
<h4>黃華標 Billy Wong</h4>
</body></html>`;
    const $ = cheerio.load(html);
    const bodyText = $("body").text().replace(/\s+/g, " ");
    assert.equal(extractH28CompanyName($, bodyText), "香港置業(地產代理)");
  });
});

describe("parseH28DetailHtml company metadata", () => {
  it("returns clean company name from Benny fixture", async () => {
    const html = await readFile(BENNY_FIXTURE, "utf8");
    const detail = parseH28DetailHtml(html, "sale");
    assert.equal(detail.metadata.agentCompany?.name, "中原地產代理有限公司");
  });
});