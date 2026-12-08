import { syncSquarefootListings } from "../src/sync/squarefoot";

syncSquarefootListings()
  .then((count) => console.log(`Synced ${count} Squarefoot listings`))
  .catch(console.error);
