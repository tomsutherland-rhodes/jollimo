import { handle } from "../lib/gateway.mjs";

export default function consoleCheckpoints(req, res) {
  return handle(req, res);
}

export const config = { api: { bodyParser: false } };
