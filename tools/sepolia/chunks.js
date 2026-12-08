#!/usr/bin/env node
// Prints chunk i of the compressed batch payload (for hand relay through relay-payload.js --window),
// or the manifest with the sha-256 prefix of every chunk and of the whole payload:
//   node tools/sepolia/chunks.js deployments/sepolia-r2/batch-N.json manifest [size]
//   node tools/sepolia/chunks.js deployments/sepolia-r2/batch-N.json <i> [size]
// The calldata of a contract creation is dropped from the payload: the signed raw transaction carries it.
"use strict";
const fs = require("fs"), zlib = require("zlib"), crypto = require("crypto");
const [file, arg, sizeArg] = process.argv.slice(2);
const size = parseInt(sizeArg || "5000");
const b = JSON.parse(fs.readFileSync(file, "utf8"));
const txs = b.txs.map((t) => (t.to === null && !t.read ? { ...t, data: undefined } : t));
const p = zlib.deflateRawSync(Buffer.from(JSON.stringify({ txs }))).toString("base64");
const parts = []; for (let i = 0; i < p.length; i += size) parts.push(p.slice(i, i + size));
const h = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);
if (arg === "manifest") console.log(JSON.stringify({ total: p.length, parts: parts.length, size, hashes: parts.map(h), full: h(p) }));
else process.stdout.write(parts[parseInt(arg)]);
