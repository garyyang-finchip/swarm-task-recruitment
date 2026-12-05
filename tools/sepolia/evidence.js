#!/usr/bin/env node
// Builds the Sepolia evidence record from a finished relay run:
//   node tools/sepolia/evidence.js --state deployments/sepolia/state.json --keys deployments/sepolia/keys.json [--gasref deployments/sepolia/rehearsal.json]
// Writes deployments/sepolia.json (machine-readable) and docs/sepolia-evidence.md (the record).
// The keys file is read only to derive the account addresses; no key material is written.
"use strict";
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const ROOT = path.resolve(__dirname, "..", "..");
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf("--" + name); return i >= 0 ? argv[i + 1] : dflt; };

const st = JSON.parse(fs.readFileSync(opt("state"), "utf8"));
const keys = JSON.parse(fs.readFileSync(opt("keys"), "utf8"));
const env = opt("env") ? JSON.parse(fs.readFileSync(opt("env"), "utf8")) : {};
const gasref = {};
if (opt("gasref")) for (const r of JSON.parse(fs.readFileSync(opt("gasref"), "utf8")).steps) if (r.gasUsed) gasref[r.label] = BigInt(r.gasUsed);

const accounts = Object.fromEntries(Object.entries(keys).map(([k, pk]) => [k, new ethers.Wallet(pk.privateKey || pk).address]));
const EXPLORER = "https://sepolia.etherscan.io";
const tx = (h) => `[\`${h.slice(0, 10)}…${h.slice(-6)}\`](${EXPLORER}/tx/${h})`;
const ad = (a) => `[\`${a}\`](${EXPLORER}/address/${a})`;
const n = (x) => BigInt(x).toLocaleString("en-US");

const contracts = {
  PlacementLib: st.PlacementLib, RecruitmentRegistry: st.RecruitmentRegistry, SwarmPlacementAdapter: st.SwarmPlacementAdapter,
  TaskTenderSource: st.TaskTenderSource, AscendingBidSelection: st.AscendingBidSelection, "SwarmDecisionAdapter (council, 2 of 3)": st.SwarmDecisionAdapter,
};
const deployTx = {};
for (const s of st.steps) if (s.contractAddress) deployTx[s.contractAddress.toLowerCase()] = s;

const record = {
  chainId: 11155111,
  network: "Sepolia",
  deployer: accounts.deployer,
  compiler: { solc: "0.8.24+commit.e11b9ed9", optimizer: { enabled: true, runs: 1 }, viaIR: true, evmVersion: "cancun", metadata: { bytecodeHash: "ipfs" } },
  source: "assets/erc-8536/contracts (revision 1; compiled before the number assignment from the same files at assets/erc-9999/contracts)",
  contracts: Object.fromEntries(Object.entries(contracts).map(([k, a]) => { const d = deployTx[a.toLowerCase()] || {}; return [k, { address: a, tx: d.hash, block: d.block, gasUsed: d.gasUsed }]; })),
  dependencies: { SwarmRegistry: st.SwarmRegistry, ACDFRegistry: st.ACDFRegistry, TaskToken: st.TaskToken, "ERC-8447 record": "garyyang-finchip/swarm-ai-framework deployments/sepolia.json" },
  accounts,
  task: { tokenId: st.tokenId, taskHash: env.taskHash },
  caseA: { swarmId: st.swarmA, callId: st.callA, rounds: { 1: st.roundA1, 2: st.roundA2, 3: st.roundA3, 4: st.roundA4 }, poolRoot: st.poolRootA1,
    placements: { w1: st.pw1, w2: st.pw2, w3: st.pw3, c1: st.pc1, rv: st.prv, rv2: st.prv2, "w3 (round 3)": st.pw3b, "c1 (round 4, INCUMBENT)": st.pc1d },
    secondCall: st.callA2, pack: "deployments/sepolia/case-a/swarm-pack.json" },
  caseC: { swarmId: st.swarmC, callId: st.callC, round: st.roundC1, placements: { c1: st.pCc1, c2: st.pCc2, c3: st.pCc3, Q: st.pQ, R: st.pR }, amendmentIssue: st.issueC,
    pack: "deployments/sepolia/case-c/swarm-pack.json", packV2: "deployments/sepolia/case-c/swarm-pack-v2.json" },
  reads: st.reads,
  steps: st.steps.map((s, i) => s.read ? { index: i, label: s.label, read: true, block: s.block, result: s.result } : s.waitedUntil ? { index: i, label: s.label, waitedUntil: s.waitedUntil }
    : { index: i, label: s.label, from: s.from, tx: s.hash, block: s.block, gasUsed: s.gasUsed, contractAddress: s.contractAddress,
    reverted: s.reverted || undefined, revertReason: s.reason || undefined, rehearsalGas: gasref[s.label] ? gasref[s.label].toString() : undefined }),
};
fs.writeFileSync(path.join(ROOT, "deployments", "sepolia.json"), JSON.stringify(record, null, 2) + "\n");

// ---------------------------------------------------------------- the record
const txs = st.steps.filter((s) => s.hash);
const readSteps = st.steps.filter((s) => s.read);
const totalGas = txs.reduce((a, s) => a + BigInt(s.gasUsed), 0n);
const firstBlock = Math.min(...txs.map((s) => s.block)), lastBlock = Math.max(...txs.map((s) => s.block));
const ratio = (s) => gasref[s.label] ? (Number(BigInt(s.gasUsed) * 100n / gasref[s.label]) / 100).toFixed(2) + "×" : "";
const reverted = txs.filter((s) => s.reverted).length;
const j = (v) => "`" + JSON.stringify(v) + "`";

let md = `# Sepolia evidence run — Swarm Task Recruitment reference implementation (revision 1)

Chain: Sepolia (chain id 11155111). Deployer: ${ad(accounts.deployer)}. Blocks ${firstBlock}–${lastBlock}, ${txs.length} transactions and ${readSteps.length} reads, ${n(totalGas)} gas in total. Every transaction below did what the step list expected on the first attempt: ${txs.length - reverted} succeeded (status 1) and ${reverted} were refused by the contracts as the step required (status 0, marked "refused" below, with the revert selector read back by replaying the call at the block); nothing was retried, replaced or skipped. One transaction precedes the run and is not part of it: the deployer's first funding transfer (${tx("0x92f1d94ebee7f9f8403dc825ccfe0f4719d8375251d35a669c917a50ea571537")}, nonce 0, block 12271080) ran out of gas under the Glamsterdam account-creation cost before the gas policy was raised; the step list was then re-planned from nonce 1 and nothing else had been broadcast.

The run deploys the reference contracts of revision 1 (now \`assets/erc-8536/contracts\`; built before the number assignment from the same files under \`assets/erc-9999/contracts\`, so the metadata hash appended to the deployed bytecode reflects the old source paths) and executes the four end-to-end cases of the test suite (\`test/STRCaseA.t.sol\` … \`test/STRCaseD.t.sol\`) against the **live** ERC-8447 swarm registry, the **live** ERC-8436 registry and the **live** ERC-8414 task token on Sepolia, with the same step list that \`tools/sepolia/run.js\` runs against a local node (\`tools/sepolia/rehearse.sh\`). Machine-readable record: \`deployments/sepolia.json\`; per-batch receipts: \`deployments/sepolia/receipts-*.json\`; the signed transactions as broadcast: \`deployments/sepolia/batch-*.json\`.

Sepolia runs the Glamsterdam fork (since 2026-10-06), whose state-creation repricing (EIP-8037) makes every deployment and every fresh storage write several times more expensive than on a pre-Glamsterdam node. The "ratio" column compares each transaction's gas with the same step on the local rehearsal chain (Cancun pricing); the gas limits were set to twelve times the rehearsal usage for that reason.

## Contracts

| Contract | Address | Deployment | Gas |
|---|---|---|---|
`;
for (const [name, a] of Object.entries(contracts)) { const d = deployTx[a.toLowerCase()] || {}; md += `| ${name} | ${ad(a)} | ${d.hash ? tx(d.hash) + " (block " + d.block + ")" : ""} | ${d.gasUsed ? n(d.gasUsed) : ""} |\n`; }
md += `
Compiler: solc ${record.compiler.solc}, optimizer enabled (runs 1), via-IR, EVM version cancun, metadata hash ipfs — the settings of \`foundry.toml\`. \`RecruitmentRegistry\` is linked against \`PlacementLib\`. \`SwarmPlacementAdapter\` takes the recruitment registry and the ERC-8447 registry; \`TaskTenderSource\` is stateless; \`AscendingBidSelection\` takes the recruitment registry; the decision adapter (the ERC-8447 reference council, 2 of 3) is the AMEND authority of the Case C swarm.

Live dependencies: ERC-8447 \`SwarmRegistry\` ${ad(st.SwarmRegistry)}, ERC-8436 \`ACDFRegistry\` ${ad(st.ACDFRegistry)}, ERC-8414 \`TaskToken\` ${ad(st.TaskToken)} (the task is token \`${st.tokenId}\`, task hash \`${env.taskHash || ""}\`).

## Accounts

| Role in the run | Address |
|---|---|
`;
const roleOf = { deployer: "deployer, task publisher", coord: "coordinator (initiator of both swarms, call holder)", rival: "rival (self-declared mandate, refused)", w1: "worker 1 (expiring offer; Q in Case C)", w2: "worker 2 (leaves; substitution target)", w3: "worker 3 (backfill; refused substitute)", c1: "council member 1 (INCUMBENT in Case D; verifier in Case C)", c2: "council member 2 / verifier", c3: "council member 3 / verifier", rv: "reviewer (lapses; R in Case C)", rv2: "reviewer 2 (substitute)" };
for (const [k, a] of Object.entries(accounts)) md += `| ${roleOf[k] || k} (\`${k}\`) | ${ad(a)} |\n`;

md += `
## Identifiers

| Item | Value |
|---|---|
| Case A swarm | \`${st.swarmA}\` |
| Case A call | \`${st.callA}\` |
| Case A second call (same task, legitimate) | \`${st.callA2}\` |
| Case A round 1 (BATCH, ascending bid) | \`${st.roundA1}\` — pool root \`${st.poolRootA1}\` |
| Case A round 2 (substitution of the reviewer) | \`${st.roundA2}\` |
| Case A round 3 (backfill after worker 2 left) | \`${st.roundA3}\` |
| Case A round 4 (work package, terms v2; INCUMBENT receipt) | \`${st.roundA4}\` |
| Case C swarm (AMEND = council) | \`${st.swarmC}\` |
| Case C call | \`${st.callC}\` |
| Case C round 1 | \`${st.roundC1}\` |
| Case C amendment issue (ERC-8436) | \`${st.issueC}\` |

Placement ids (round, account): w1 \`${st.pw1}\`, w2 \`${st.pw2}\`, w3 \`${st.pw3}\`, c1 \`${st.pc1}\`, rv \`${st.prv}\`, rv2 \`${st.prv2}\`, w3 (round 3) \`${st.pw3b}\`, c1 (round 4) \`${st.pc1d}\`; Case C: c1 \`${st.pCc1}\`, c2 \`${st.pCc2}\`, c3 \`${st.pCc3}\`, Q \`${st.pQ}\`, R \`${st.pR}\`.

## Reads

Each read is an \`eth_call\` made by the relay at the latest block right after the batch that precedes it, decoded by \`tools/sepolia/run.js\`.

| Read | Result |
|---|---|
`;
for (const [k, v] of Object.entries(st.reads || {})) md += `| ${k} | ${j(v)} |\n`;

md += `
## Steps

Transactions, reads (in the order the relay made them) and waits, numbered as in \`tools/sepolia/run.js\`.

| # | Step | From | Tx | Block | Gas | Ratio | Result |
|---|---|---|---|---|---|---|---|
`;
st.steps.forEach((s, i) => {
  if (s.read) { md += `| ${i} | ${s.label} | | read | ${s.block} | | | ${j(s.result)} |\n`; return; }
  if (s.waitedUntil) { md += `| ${i} | ${s.label} | | wait | | | | until ${new Date(s.waitedUntil * 1000).toISOString()} |\n`; return; }
  const res = s.reverted ? `refused: \`${s.reason}\`` : s.contractAddress ? `deployed ${ad(s.contractAddress)}` : "ok";
  md += `| ${i} | ${s.label} | \`${s.from}\` | ${tx(s.hash)} | ${s.block} | ${n(s.gasUsed)} | ${ratio(s)} | ${res} |\n`;
});

md += `
## What the run shows

- **Mandate is a registration, not a claim** (step "mandate: register coord" vs "mandate: rival self-declares (refused)" → \`STR_NotPublisher\`; "A: rival openCall (DELEGATED, refused)" → \`STR_MandateNotHeld\`). Only the task publisher can bind a DELEGATED call to the task, and the binding carries the task version.
- **Two calls on one task are legitimate** (\`callA2\`): the coordinator opens a second call bound to the same task without disturbing the first.
- **Case A — batch intake, deterministic selection, delivery re-checks, expiry.** Round 1 freezes the pool (\`poolRoot\`), \`AscendingBidSelection\` ranks lowest bid first (ties by assent order), the reviewer (bid 0) ranks first, and the two cheapest workers plus the reviewer are delivered; coverage and \`rosterMet\` read false before the reviewer and true after; the swarm reads ACTIVE. Worker 1's offer expired before delivery and the delivery was refused (\`STR_OfferExpired\`); applying on the swarm directly leaves w1 a CANDIDATE with no receipt.
- **Case B — response duty, substitution vs backfill.** The observer reports a lapse on the reviewer; \`lapseStanding\` is false during the cure window and true after it; \`deliverSubstitute\` seats rv2 with method SUBSTITUTE and \`previous\` pointing at rv's receipt, and rv's \`authorizedFor(review)\` turns false. Worker 2 leaves on its own: substitution for it is refused (\`SPA_PreviousNotSeated\`), coverage reads unmet, and a fresh round backfills w3 with method ADMIT.
- **Case D — the INCUMBENT receipt.** A work-package round with terms v2 is opened; council member c1, already seated, is delivered a second receipt of kind INCUMBENT whose \`authorizedFor\` covers the new action set while the seat is not re-admitted (seat counts unchanged).
- **Case C — charter amendment through the ERC-8436 council.** The AMEND authority is the decision adapter; the amendment is proposed, voted and enacted on the live ACDF registry; afterwards R's receipt reads \`charterCurrent = false\` while its internal-review authorization stands and its sign-off authorization is false; Q reaffirms and gets \`termsVersion\` 2 with \`charterCurrent = true\`. Non-reaffirmation changed nothing by itself (ERC-8447 §9.1).
`;
fs.mkdirSync(path.join(ROOT, "docs"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "docs", "sepolia-evidence.md"), md);
console.log(`wrote deployments/sepolia.json and docs/sepolia-evidence.md (${st.steps.length} steps: ${txs.length} transactions, ${readSteps.length} reads)`);
