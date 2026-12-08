#!/usr/bin/env node
// Turns a relay result left in `window.__res` (deflated, base64; see relay-payload.js --window) back
// into the receipts file `run.js relay ingest --receipts` reads, after checking its sha-256 prefix:
//   node tools/sepolia/unpack.js result.b64 receipts-N.json <sha12 of the base64>
"use strict";
const fs = require("fs"), zlib = require("zlib"), crypto = require("crypto");
const [b64file, out, expect] = process.argv.slice(2);
const b64 = fs.readFileSync(b64file, "utf8").replace(/\s+/g, "");
const h = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);
if (expect && h(b64) !== expect) { console.error("base64 hash mismatch", h(b64), "expected", expect); process.exit(1); }
const json = zlib.inflateRawSync(Buffer.from(b64, "base64")).toString("utf8");
const parsed = JSON.parse(json);
fs.writeFileSync(out, JSON.stringify(parsed, null, 2) + "\n");
console.log("ok", out, (parsed.receipts || []).length, "entries");
