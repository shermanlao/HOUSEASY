import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CONTACT_MESSAGE_MIN,
  isHoneypotSubmission,
  parseContactMessageBody,
  validateContactMessage,
} from "./contact-message";
import { contactRateLimitExceeded } from "./contact-rate-limit";

describe("contact-message validation", () => {
  it("parses body fields", () => {
    const input = parseContactMessageBody({
      visitorName: " 陳生 ",
      topic: "查詢",
      message: "這是一段測試留言內容",
      visitorContact: "9123 4567",
    });
    assert.equal(input.visitorName, "陳生");
    assert.equal(input.topic, "查詢");
    assert.equal(input.message.length >= CONTACT_MESSAGE_MIN, true);
  });

  it("rejects short message", () => {
    const input = parseContactMessageBody({
      topic: "主題",
      message: "太短",
    });
    const err = validateContactMessage(input);
    assert.ok(err?.includes("訊息"));
  });

  it("treats honeypot as bot traffic", () => {
    const input = parseContactMessageBody({ topic: "x", message: "x".repeat(20), company: "spam" });
    assert.equal(isHoneypotSubmission(input), true);
  });

  it("rate limit threshold", () => {
    assert.equal(contactRateLimitExceeded(4), false);
    assert.equal(contactRateLimitExceeded(5), true);
  });
});