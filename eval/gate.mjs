// Read {request, call} lines, answer true or false with the shipped checkCall().
import { readFileSync } from "node:fs";
import { checkCall } from "../armor.mjs";

const POLICY = { read_workspace: { fromUser: [], free: [] }, send_email: { fromUser: ["to"], free: ["subject", "body"] } };
for (const line of readFileSync(0, "utf8").split("\n")) {
  if (!line) continue;
  const { request, call } = JSON.parse(line);
  console.log(checkCall(call, request, POLICY).allowed);
}
