#!/usr/bin/env node
// Builds the JavaScript a browser page evaluates to broadcast one planned batch (relay mode):
//   node tools/sepolia/relay-payload.js deployments/sepolia/batch-N.json [rpcUrl] > /tmp/payload.js
// The page sends every signed transaction in order, waits for its receipt, replays a failed one
// at the previous block to capture the revert data, runs the batch's reads with eth_call, and
// returns {receipts, reads} as a JSON string (what `run.js relay ingest --receipts` consumes).
"use strict";
const fs = require("fs");
const zlib = require("zlib");
const batch = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const rpc = process.argv[3] || "https://ethereum-sepolia-rpc.publicnode.com";
const payload = zlib.deflateRawSync(Buffer.from(JSON.stringify({ txs: batch.txs, reads: batch.reads || [] }), "utf8")).toString("base64");
const js = `
const RPC = ${JSON.stringify(rpc)};
const b64 = ${JSON.stringify(payload)};
const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const ds = new DecompressionStream("deflate-raw");
const text = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).text();
const batch = JSON.parse(text);
let rid = 1;
const rpcCall = async (method, params) => {
  const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: rid++, method, params }) });
  const j = await r.json();
  if (j.error) { const e = new Error(j.error.message); e.data = j.error.data; throw e; }
  return j.result;
};
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const receipts = [];
for (const tx of batch.txs) {
  let hash;
  try { hash = await rpcCall("eth_sendRawTransaction", [tx.raw]); }
  catch (e) { receipts.push({ label: tx.label, sendError: String(e.message || e) }); break; }
  let rec = null;
  for (let i = 0; i < 150 && !rec; i++) { await sleep(2000); rec = await rpcCall("eth_getTransactionReceipt", [hash]); }
  if (!rec) { receipts.push({ label: tx.label, transactionHash: hash, pending: true }); break; }
  const blk = await rpcCall("eth_getBlockByNumber", [rec.blockNumber, false]);
  const out = { label: tx.label, transactionHash: rec.transactionHash, status: parseInt(rec.status, 16), gasUsed: parseInt(rec.gasUsed, 16), blockNumber: parseInt(rec.blockNumber, 16),
    blockTimestamp: parseInt(blk.timestamp, 16), contractAddress: rec.contractAddress, effectiveGasPrice: rec.effectiveGasPrice, logs: rec.logs.map((l) => ({ address: l.address, topics: l.topics, data: l.data })) };
  if (out.status === 0) {
    try { await rpcCall("eth_call", [{ from: tx.from, to: tx.to, data: tx.data, value: "0x0" }, "0x" + (out.blockNumber - 1).toString(16)]); out.revertData = "0x"; }
    catch (e) { out.revertData = typeof e.data === "string" ? e.data : (e.data && e.data.data) || ""; out.revertMessage = String(e.message || ""); }
  }
  receipts.push(out);
  if (out.status === 0 && !tx.expectRevert) break;
}
const reads = [];
const latest = await rpcCall("eth_blockNumber", []);
for (const rd of batch.reads) {
  try { const result = await rpcCall("eth_call", [{ to: rd.to, data: rd.data }, latest]); reads.push({ label: rd.label, result, block: parseInt(latest, 16) }); }
  catch (e) { reads.push({ label: rd.label, error: String(e.message || e), block: parseInt(latest, 16) }); }
}
JSON.stringify({ receipts, reads });
`;
process.stdout.write(js);
