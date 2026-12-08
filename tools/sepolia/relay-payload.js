#!/usr/bin/env node
// Builds the JavaScript a browser page evaluates to broadcast one planned batch (relay mode):
//   node tools/sepolia/relay-payload.js deployments/sepolia-r2/batch-N.json [rpcUrl]            > payload.js
//   node tools/sepolia/relay-payload.js --window [rpcUrl]                                        > page.js
// The page sends every signed transaction in order and waits for its receipt; an entry marked `read`
// is an eth_call evaluated at that point, after the preceding transactions were mined. A failed
// transaction is replayed at the previous block to capture the revert data. A transaction the RPC
// already knows (a resend after an interrupted relay) is followed by its planned hash. The result,
// {receipts}, is what `run.js relay ingest --receipts` consumes.
//
// Default: the batch is embedded and the script evaluates to the result as a JSON string.
// --window: the script installs `window.__relay()`, which reads the compressed batch from the
// chunks in `window.__p` (tools/sepolia/chunks.js prints them with their sha-256) and leaves the
// result deflated and base64-encoded in `window.__res` (hash in `window.__resHash`), for a relay
// whose return channel is limited in size; tools/sepolia/unpack.js turns it back into JSON.
"use strict";
const fs = require("fs");
const zlib = require("zlib");
const args = process.argv.slice(2);
const windowMode = args[0] === "--window";
const rpc = (windowMode ? args[1] : args[1]) || "https://ethereum-sepolia-rpc.publicnode.com";

const core = `
const RPC = ${JSON.stringify(rpc)};
let rid = 1;
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const rpcCall = async (method, params, tries = 5) => {
  for (let t = 0; ; t++) {
    try {
      const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: rid++, method, params }) });
      const j = await r.json();
      if (j.error) { const e = new Error(j.error.message); e.data = j.error.data; e.rpc = true; throw e; }
      return j.result;
    } catch (e) { if (e.rpc || t >= tries) throw e; await sleep(1500 * (t + 1)); }
  }
};
async function relayBatch(batch, progress) {
  const receipts = [];
  for (const tx of batch.txs) {
    if (tx.read) {
      const latest = await rpcCall("eth_blockNumber", []);
      try { receipts.push({ label: tx.label, read: true, result: await rpcCall("eth_call", [{ to: tx.to, data: tx.data }, latest]), block: parseInt(latest, 16) }); }
      catch (e) { receipts.push({ label: tx.label, read: true, error: String(e.message || e), block: parseInt(latest, 16) }); break; }
      if (progress) progress(receipts.length); continue;
    }
    let hash;
    try { hash = await rpcCall("eth_sendRawTransaction", [tx.raw]); }
    catch (e) {
      const known = tx.hash ? await rpcCall("eth_getTransactionByHash", [tx.hash]).catch(() => null) : null;
      if (known) hash = tx.hash; else { receipts.push({ label: tx.label, sendError: String(e.message || e) }); break; }
    }
    let rec = null;
    for (let i = 0; i < 150 && !rec; i++) { await sleep(2000); rec = await rpcCall("eth_getTransactionReceipt", [hash]); }
    if (!rec) { receipts.push({ label: tx.label, transactionHash: hash, pending: true }); break; }
    let blk = null;
    for (let i = 0; i < 10 && !blk; i++) { blk = await rpcCall("eth_getBlockByNumber", [rec.blockNumber, false]); if (!blk) await sleep(1500); }
    const out = { label: tx.label, transactionHash: rec.transactionHash, status: parseInt(rec.status, 16), gasUsed: parseInt(rec.gasUsed, 16), blockNumber: parseInt(rec.blockNumber, 16),
      blockTimestamp: blk ? parseInt(blk.timestamp, 16) : 0, contractAddress: rec.contractAddress, effectiveGasPrice: rec.effectiveGasPrice, logs: rec.logs.map((l) => ({ address: l.address, topics: l.topics, data: l.data })) };
    if (out.status === 0) {
      try { await rpcCall("eth_call", [{ from: tx.from, to: tx.to, data: tx.data, value: "0x0" }, "0x" + (out.blockNumber - 1).toString(16)]); out.revertData = "0x"; }
      catch (e) { out.revertData = typeof e.data === "string" ? e.data : (e.data && e.data.data) || ""; out.revertMessage = String(e.message || ""); }
    }
    receipts.push(out);
    if (progress) progress(receipts.length);
    if (out.status === 0 && !tx.expectRevert) break;
  }
  return { receipts };
}
const inflateB64 = async (b64) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
};
`;

let js;
if (windowMode) {
  js = `${core}
const deflateB64 = async (text) => {
  const buf = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
};
const sha12 = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
window.__sha12 = sha12;
window.__relay = async () => {
  window.__res = null; window.__resHash = null; window.__err = null; window.__prog = 0;
  try {
    const batch = JSON.parse(await inflateB64(window.__p.join("")));
    const result = await relayBatch(batch, (n) => { window.__prog = n; });
    window.__res = await deflateB64(JSON.stringify(result)); window.__resHash = await sha12(window.__res);
  } catch (e) { window.__err = String(e && e.stack || e); }
};
"relay installed";
`;
} else {
  const batch = JSON.parse(fs.readFileSync(args[0], "utf8"));
  const payload = zlib.deflateRawSync(Buffer.from(JSON.stringify({ txs: batch.txs }), "utf8")).toString("base64");
  js = `${core}
const batch = JSON.parse(await inflateB64(${JSON.stringify(payload)}));
JSON.stringify(await relayBatch(batch));
`;
}
process.stdout.write(js);
