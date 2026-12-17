import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ricacorpProfileConflictsWithContact,
  ricacorpProfileMatchesListingContact,
} from "./ricacorp-agent";

describe("ricacorp profile matching", () => {
  it("matches by licence", () => {
    assert.equal(
      ricacorpProfileMatchesListingContact(
        { licenseNo: "S-535375", chineseName: "蔡卓怡" },
        { name: "蔡卓怡", license: "S-535375" }
      ),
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