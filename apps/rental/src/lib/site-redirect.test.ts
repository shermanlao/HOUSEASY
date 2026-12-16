import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { absolutePublicUrl, publicOriginFromRequest } from "@/lib/site-redirect";

describe("public origin from proxy headers", () => {
  it("uses x-forwarded-host instead of internal listen host", () => {
    const request = new Request("http://127.0.0.1:3002/rental/api/auth/logout", {
      method: "POST",
      headers: {
        "x-forwarded-host": "houseasy.io",
        "x-forwarded-proto": "https",
        host: "127.0.0.1:3002",
      },
    });
    assert.equal(publicOriginFromRequest(request), "https://houseasy.io");
    assert.equal(
      absolutePublicUrl(request, "/rental/login").href,
      "https://houseasy.io/rental/login",
    );
  });
});