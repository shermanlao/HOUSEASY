import { runAllSyncs } from "../src/lib/sync-runner";
import { logSync } from "../src/lib/sync-progress";

async function main() {
  logSync(
    "all",
    "Starting full sync (28Hse → Squarefoot → Centaline). Progress logs every list page / 25 listings..."
  );
  const startedAt = Date.now();
  const result = await runAllSyncs();
  const elapsed = Math.round((Date.now() - startedAt) / 1000);
  console.log("");
  logSync("all", `28Hse: ${result.h28} listings`);
  logSync("all", `Squarefoot: ${result.squarefoot} listings`);
  logSync(
    "all",
    `Centaline Open Data: ${result.centanet.transactions} transactions, ${result.centanet.stocks} stocks`
  );
  logSync("all", `Sync complete in ${elapsed}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
