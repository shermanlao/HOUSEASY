import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { promiseWithTimeout } from "./async-timeout";

describe("promiseWithTimeout", () => {
  it("resolves when the inner promise settles in time", async () => {
    const value = await promiseWithTimeout(
      Promise.resolve(42),
      500,
      "fast"
    );
    assert.equal(value, 42);
  });

  it("rejects when the inner promise never settles", async () => {
    await assert.rejects(
      () =>
        promiseWithTimeout(
          new Promise<number>(() => {}),
          30,
          "hang"
        ),
      /hang timed out after 30ms/
    );
  });
});