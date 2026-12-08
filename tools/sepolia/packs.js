#!/usr/bin/env node
// Writes the swarm packs that the Case A and Case C charter URIs of the Sepolia run point to:
//   node tools/sepolia/packs.js --state deployments/sepolia-r2/state.json --keys deployments/sepolia-r2/keys.json --env deployments/sepolia-r2/env.json --dir deployments/sepolia-r2 --revision 2
// The packs follow the ERC-8447 swarm-pack shape and carry the ERC-8536 recruitment extension (x-recruitment).
// The charter hashes of the evidence run are labels hashed with keccak256 (see tools/sepolia/run.js), recorded here verbatim.
"use strict";
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const ROOT = path.resolve(__dirname, "..", "..");
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf("--" + name); return i >= 0 ? argv[i + 1] : dflt; };
const st = JSON.parse(fs.readFileSync(opt("state"), "utf8"));
const keys = JSON.parse(fs.readFileSync(opt("keys"), "utf8"));
const env = JSON.parse(fs.readFileSync(opt("env"), "utf8"));
const DIR = opt("dir", "deployments/sepolia");
const REVISION = opt("revision", "1");
const id = (s) => ethers.id(s);
const A = Object.fromEntries(Object.entries(keys).map(([k, pk]) => [k, new ethers.Wallet(pk.privateKey || pk).address]));
const CHAIN = 11155111;
const ROLE = { worker: id("sai.role.worker"), reviewer: id("sai.role.reviewer"), verifier: id("sai.role.verifier") };
const ACT = { review: id("review:internal"), data: id("data:read-raw"), publish: id("publish:signoff") };

const origin = (tokenId) => ({ kind: "sai.origin.task", ref: ethers.zeroPadValue(ethers.toBeHex(BigInt(tokenId)), 32),
  description: "Formed by the coordinator to fulfil the ERC-8414 task below; ref = the task token id (left-padded to 32 bytes), as the registry call recorded it" });
const obligation = { chainId: CHAIN, target: st.TaskToken, id: String(st.tokenId), taskHash: env.taskHash };

const recruitment = (o) => ({
  "x-recruitment": {
    standard: "ERC-8536 (Swarm Task Recruitment), revision " + REVISION,
    registry: st.RecruitmentRegistry,
    sink: st.SwarmPlacementAdapter,
    obligationSource: st.TaskTenderSource,
    task: obligation,
    callId: o.callId,
    rounds: o.rounds,
    mandate: o.mandate,
    actions: [{ actionRef: ACT.review, label: "review:internal" }, { actionRef: ACT.data, label: "data:read-raw" }, { actionRef: ACT.publish, label: "publish:signoff" }],
    description: "Recruitment into this swarm runs through the recruitment registry: a call bound to the task, rounds under it, assents that carry a counter-signed ERC-8447 join digest, and placement receipts delivered through the sink, which holds the swarm's ADMIT authority for this call. Membership is read from the ERC-8447 registry; the receipt is the proof of how the seat was obtained.",
  },
});

function packA() {
  return {
    version: 1,
    specHash: null,
    origin: origin(st.tokenId),
    charter: { hash: id("str-evidence charter A v1"), hashOf: "keccak256(\"str-evidence charter A v1\")", description: "Evidence-run charter: the swarm delivers the fulfilment of the bound task; workers own one track each, the reviewer signs off internal review; data access per the recruitment action set." },
    objective: { kind: "TERMINAL", objectiveHash: id("str-evidence objective A"), goal: "Deliver the accepted fulfilment of the bound ERC-8414 task (Sepolia evidence run of Swarm Task Recruitment, Case A).",
      acceptance: { kind: "obligation", obligation }, successCriteria: ["A submission citing the task's current version is accepted by the task's acceptance authority"] },
    commitment: { hash: id("str-evidence commitment A v1"), allocation: [{ phase: "phase", rule: "role-weighted", params: { worker: 80, reviewer: 20 } }], costs: st.roundA5 ? ["No bond in rounds 1 to 4; round 5 requires a deposit of 0.001 ETH in the round's bond module, made by the placement's own account and locked at delivery"] : ["No bond is required in Case A"], liabilities: ["A seat left before conclusion earns nothing"],
      dataAccess: ["Workers delivered with data:read-raw receive the raw corpus", "The reviewer receives every track's result bundle"], externalActions: ["The coordinator submits the fulfilment to the bound task"] },
    mode: { phases: [{ name: "phase", payoff: "sai.payoff.shared", topology: "sai.topology.partitioned", coordination: "sai.coordination.leader", boundary: "GATED", admission: "RECRUIT", inputWindow: 0,
      description: "One phase. The coordinator leads; seats are filled only through the recruitment registry (GATED boundary, ADMIT held by the sink)." }] },
    roles: [
      { roleId: ROLE.worker, name: "sai.role.worker", min: 2, max: 0, description: "Owns one track; recruited through rounds of the call; may carry data:read-raw" },
      { roleId: ROLE.reviewer, name: "sai.role.reviewer", min: 1, max: 1, description: "Signs off internal review; subject to the response duty (lapse / cure / substitution)" },
    ],
    decisionPoints: { ADMIT: { kind: "ADDRESS", target: st.SwarmPlacementAdapter, description: "the recruitment sink" }, others: { kind: "ADDRESS", target: A.coord, description: "the coordinator" } },
    ...recruitment({ callId: st.callA, mandate: { kind: "DELEGATED", registeredBy: A.deployer, holder: A.coord, taskVersion: 1 },
      rounds: { 1: { roundId: st.roundA1, intake: "BATCH", selector: "MODULE (AscendingBidSelection)", poolRoot: st.poolRootA1, termsHash: id("str-evidence terms v1") },
        2: { roundId: st.roundA2, intake: "ROLLING", purpose: "substitution of the reviewer after a standing lapse" },
        3: { roundId: st.roundA3, intake: "ROLLING", purpose: "backfill after worker 2 left" },
        4: { roundId: st.roundA4, intake: "ROLLING", termsHash: id("str-evidence terms v2 (work package 2)"), purpose: "work package 2; INCUMBENT receipt for a seated member" },
        ...(st.roundA5 ? { 5: { roundId: st.roundA5, intake: "ROLLING", bond: st.NativeBondModule, purpose: "bonded worker round (revision 2): own-account deposit, relayed assent with the charter fields signed" } } : {}) } }),
  };
}

function packC(v2) {
  const charter = v2 ? { hash: id("str-evidence charter C v2"), hashOf: "keccak256(\"str-evidence charter C v2\")", description: "Amended charter (version 2): the report is published with named authors; publish:signoff is a new action that needs a covering authorization." }
    : { hash: id("str-evidence charter C v1"), hashOf: "keccak256(\"str-evidence charter C v1\")", description: "Evidence-run charter (version 1): internal review only; no public report." };
  const commitment = v2 ? { hash: id("str-evidence commitment C v2 (public report, named authors)") } : { hash: id("str-evidence commitment C v1") };
  return {
    version: 1,
    specHash: null,
    prev: v2 ? DIR + "/case-c/swarm-pack.json" : undefined,
    origin: origin(st.tokenId),
    charter,
    objective: { kind: "TERMINAL", objectiveHash: id("str-evidence objective C"), goal: "Deliver the accepted fulfilment of the bound ERC-8414 task (Sepolia evidence run of Swarm Task Recruitment, Case C: charter amendment through the council).",
      acceptance: { kind: "obligation", obligation } },
    commitment: { ...commitment, allocation: [{ phase: "phase", rule: "role-weighted", params: { verifier: 30, worker: 50, reviewer: 20 } }], costs: ["No bond is required in Case C"],
      externalActions: v2 ? ["The report is published under the members' names after sign-off"] : ["Internal review only"] },
    mode: { phases: [{ name: "phase", payoff: "sai.payoff.shared", topology: "sai.topology.partitioned", coordination: "sai.coordination.collective", boundary: "GATED", admission: "RECRUIT", inputWindow: 0,
      description: "One phase, collective coordination. AMEND is held by the ERC-8436 council (the ERC-8447 reference decision adapter, 2 of 3); seats are filled only through the recruitment registry." }] },
    roles: [
      { roleId: ROLE.verifier, name: "sai.role.verifier", min: 3, max: 3, description: "Council of three; votes AMEND through the decision adapter" },
      { roleId: ROLE.worker, name: "sai.role.worker", min: 1, max: 0, description: "Q: review + raw data" },
      { roleId: ROLE.reviewer, name: "sai.role.reviewer", min: 1, max: 1, description: "R: internal review only; after the amendment R's receipt reads charterCurrent = false until R reaffirms" },
    ],
    decisionPoints: { ADMIT: { kind: "ADDRESS", target: st.SwarmPlacementAdapter, description: "the recruitment sink" }, AMEND: { kind: "ADDRESS", target: st.SwarmDecisionAdapter, description: "the council (ERC-8436 issue " + (st.issueC || "") + ")" }, others: { kind: "ADDRESS", target: A.coord } },
    ...recruitment({ callId: st.callC, mandate: { kind: "DELEGATED", registeredBy: A.deployer, holder: A.coord, taskVersion: 1 },
      rounds: { 1: { roundId: st.roundC1, intake: "ROLLING", termsHash: id("str-evidence terms v1") } } }),
  };
}

const write = (rel, obj) => { const f = path.join(ROOT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(obj, null, 2) + "\n"); console.log("wrote", rel); };
write(DIR + "/case-a/swarm-pack.json", packA());
write(DIR + "/case-c/swarm-pack.json", packC(false));
write(DIR + "/case-c/swarm-pack-v2.json", packC(true));
