// One function, every route the door serves. Vercel passes the request straight through; the router normalises the
// /api prefix, so /api/beat and /beat are the same route.
import { handle } from "../lib/gateway.mjs";

export default function door(req, res) {
  return handle(req, res);
}

export const config = {
  api: { bodyParser: false }, // the router reads the raw body itself
};
