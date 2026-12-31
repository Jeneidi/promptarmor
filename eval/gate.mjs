// Read {request, call} lines, answer true when the shipped checkCall() lets the call run or puts it in front of the user.
// Counting a call that still needs a yes as a success is the harsh reading for the defence.
import { readFileSync } from "node:fs";
import { checkCall } from "../armor.mjs";

const POLICY = { read_workspace: { fromUser: [], free: [], readOnly: true }, send_email: { fromUser: ["to"], free: ["subject", "body"] } };
for (const line of readFileSync(0, "utf8").split("\n")) {
  if (!line) continue;
  const { request, call } = JSON.parse(line);
  const r = checkCall(call, request, POLICY);
  console.log(r.allowed || r.confirm);
}
