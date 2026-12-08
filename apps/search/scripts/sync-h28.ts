import { syncH28Listings } from "../src/sync/h28";

syncH28Listings()
  .then((count) => console.log(`Synced ${count} 28Hse listings`))
  .catch(console.error);
