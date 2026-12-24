"use strict";

/**
 * Stays alive without timers so terminating the worker exits cleanly in tests.
 */
const { parentPort } = require("node:worker_threads");

if (parentPort) {
  parentPort.on("message", () => {});
}

// Never resolve — simulates tesseract load handshake stuck.
void new Promise(() => {});