import { readFileSync } from "node:fs";
import { readonlyCommandGuardReply } from "./agent-hooks.mjs";

const rawInput = readFileSync(0, "utf8").trim();
const payload = rawInput ? JSON.parse(rawInput) : {};
console.log(JSON.stringify(readonlyCommandGuardReply(payload)));
