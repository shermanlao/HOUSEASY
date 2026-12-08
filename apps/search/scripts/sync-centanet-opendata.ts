import { syncCentanetOpenData } from "../src/sync/centanet-opendata";

syncCentanetOpenData()
  .then((result) => console.log("Synced Centaline Open Data:", result))
  .catch(console.error);
