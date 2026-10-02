import { rmSync } from "node:fs";
// Wipes the local file store. Only for running on your own machine.
rmSync(".data", { recursive: true, force: true });
console.log("Local data wiped. Run npm run seed to put the example events back.");
