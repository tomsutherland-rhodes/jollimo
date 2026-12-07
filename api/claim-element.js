import { handle } from "../lib/gateway.mjs";

export default function claimElement(req, res) {
  return handle(req, res);
}

export const config = { api: { bodyParser: false } };
