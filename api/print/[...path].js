// Dedicated function for /print/* so the Vercel rewrite has a concrete target.
// The router normalises /api away and then matches /print/<book>/<unit>/.
import { handle } from "../../lib/gateway.mjs";

export default function print(req, res) {
  return handle(req, res);
}

export const config = {
  api: { bodyParser: false },
};
