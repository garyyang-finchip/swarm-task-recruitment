#!/usr/bin/env node
// Sepolia evidence run for the Swarm Task Recruitment reference implementation.
//
// Deploys the reference contracts and executes cases A, B, C and D against the LIVE swarm registry
// (Swarm AI Framework reference deployment), the LIVE token-bound task tender kernel and the LIVE
// collective-decision registries on Sepolia, then (segment R2) the two revision-2 refusals: a
// third-party deposit in a bonded round and a relayed assent with a substituted charter signature, and
// (segment R3) the revision-3 refusals: a reaffirmation nobody offered and an offer against a replaced
// terms version. Case A also reads back the frozen pool and recomputes the ranking against its record.
// Two modes, one step list:
//
//   direct  — an RPC the process can reach (a local anvil for rehearsal):
//             node tools/sepolia/run.js direct --rpc http://127.0.0.1:8545 --keys keys.json --env env.json --fixtures
//             (--fixtures deploys the swarm registry, the ACDF registries and a TaskToken first)
//   relay   — the process cannot reach the chain: it signs the next batch of transactions into a
//             file, a relay broadcasts them (tools/sepolia/relay.js in a browser) and returns the
//             receipts, and the run resumes:
//             node tools/sepolia/run.js relay plan   --state state.json --keys keys.json --env env.json [--gasref rehearsal.json]
//             node tools/sepolia/run.js relay ingest --state state.json --keys keys.json --env env.json --receipts receipts-N.json
//
// Keys and state files hold private keys and are never committed. What the run derives (addresses,
// ids, hashes, reads) is written to --out (default deployments/sepolia; the revision-2 run used deployments/sepolia-r2).
"use strict";
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const ROOT = path.resolve(__dirname, "..", "..");
const OUT_DIR = path.join(ROOT, "out");
const argv = process.argv.slice(2);
const mode = argv[0];
const sub = mode === "relay" ? argv[1] : null;
const opt = (name, dflt) => { const i = argv.indexOf("--" + name); return i >= 0 ? argv[i + 1] : dflt; };
const flag = (name) => argv.includes("--" + name);
const CHAIN_ID = BigInt(opt("chain", "11155111"));
const OUT = path.resolve(opt("out", path.join(ROOT, "deployments", "sepolia")));
fs.mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- constants
const id = (s) => ethers.id(s);
const ZERO32 = ethers.ZeroHash;
const DAY = 86400n;
const ROLE = { worker: id("sai.role.worker"), reviewer: id("sai.role.reviewer"), verifier: id("sai.role.verifier") };
const TERM = { shared: id("sai.payoff.shared"), partitioned: id("sai.topology.partitioned"), leader: id("sai.coordination.leader"), collective: id("sai.coordination.collective") };
const ORIGIN_TASK = id("sai.origin.task");
const DP = { ACTIVATE: 0, ABORT: 1, SUSPEND: 2, RESUME: 3, ADVANCE: 4, CONCLUDE: 5, DISSOLVE: 6, SUCCEED: 7, ADMIT: 8, REMOVE: 9, REINSTATE: 10, AMEND: 11, ATTACH: 12, DETACH: 13, SET_ACCOUNT: 14, REPRESENT: 15 };
const KIND = { NONE: 0, ADDRESS: 1, ROLE: 2, ANY_MEMBER: 3, INITIATOR: 4 };
const ACT = { review: id("review:internal"), data: id("data:read-raw"), publish: id("publish:signoff") };
const H = { charterA: id("str-evidence charter A v1"), commitA: id("str-evidence commitment A v1"), objectiveA: id("str-evidence objective A"),
  charterC: id("str-evidence charter C v1"), commitC: id("str-evidence commitment C v1"), charterC2: id("str-evidence charter C v2"), commitC2: id("str-evidence commitment C v2 (public report, named authors)"),
  objectiveC: id("str-evidence objective C"), policy: id("str-evidence policy v1"), terms1: id("str-evidence terms v1"), terms2: id("str-evidence terms v2 (work package 2)"),
  termsC2: id("str-evidence terms C v2 (public report)"), req: id("str-evidence requirement v1"), scope: id("scope: 2 workers + 1 independent reviewer") };
// Merkle action roots (sorted pairs)
const leaf = (ref) => ethers.keccak256(ethers.solidityPacked(["bytes32"], [ref]));
const pair = (a, b) => (BigInt(a) <= BigInt(b)) ? ethers.keccak256(ethers.concat([a, b])) : ethers.keccak256(ethers.concat([b, a]));
const ROOT_REVIEW = leaf(ACT.review), ROOT_REVIEW_DATA = pair(leaf(ACT.review), leaf(ACT.data)), ROOT_PUBLISH_DATA = pair(leaf(ACT.publish), leaf(ACT.data));
const ROOT_PUBLISH_REVIEW = pair(leaf(ACT.publish), leaf(ACT.review));

// ---------------------------------------------------------------- artifacts
function artifact(file, name) { return JSON.parse(fs.readFileSync(path.join(OUT_DIR, file, name + ".json"), "utf8")); }
function linkedInitCode(art, libs) {
  let code = art.bytecode.object;
  for (const [file, byName] of Object.entries(art.bytecode.linkReferences || {})) {
    for (const [lib, positions] of Object.entries(byName)) {
      const addr = libs[lib]; if (!addr) throw new Error("unlinked library " + lib);
      const hex = addr.toLowerCase().replace("0x", "");
      for (const p of positions) { const start = 2 + p.start * 2; code = code.slice(0, start) + hex + code.slice(start + p.length * 2); }
    }
  }
  if (code.includes("$__")) throw new Error("placeholder left in " + file);
  return code;
}
const A = {
  PlacementLib: artifact("PlacementLib.sol", "PlacementLib"),
  RecruitmentRegistry: artifact("RecruitmentRegistry.sol", "RecruitmentRegistry"),
  SwarmPlacementAdapter: artifact("SwarmPlacementAdapter.sol", "SwarmPlacementAdapter"),
  TaskTenderSource: artifact("TaskTenderSource.sol", "TaskTenderSource"),
  AscendingBidSelection: artifact("AscendingBidSelection.sol", "AscendingBidSelection"),
  NativeBondModule: artifact("NativeBondModule.sol", "NativeBondModule"),
  SwarmDecisionAdapter: artifact("SwarmDecisionAdapter.sol", "SwarmDecisionAdapter"),
  SwarmRegistry: artifact("SwarmRegistry.sol", "SwarmRegistry"),
  SpecValidator: artifact("SpecValidator.sol", "SpecValidator"),
  LifecycleLib: artifact("LifecycleLib.sol", "LifecycleLib"),
  MembershipLib: artifact("MembershipLib.sol", "MembershipLib"),
  ResourceLib: artifact("ResourceLib.sol", "ResourceLib"),
  ACDFPolicyRegistry: artifact("ACDFPolicyRegistry.sol", "ACDFPolicyRegistry"),
  ACDFRegistry: artifact("ACDFRegistry.sol", "ACDFRegistry"),
  TaskToken: artifact("TaskToken.sol", "TaskToken"),
};
const I = Object.fromEntries(Object.entries(A).map(([k, a]) => [k, new ethers.Interface(a.abi)]));
// events emitted by the registry from the linked library
const ILib = I.PlacementLib;

// ---------------------------------------------------------------- ids
const swarmIdOf = (registry, n) => ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["uint256", "address", "uint256"], [CHAIN_ID, registry, n]));
const callIdOf = (registry, n) => ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["uint256", "address", "uint256"], [CHAIN_ID, registry, n]));
const roundIdOf = (callId, n) => ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["bytes32", "uint32"], [callId, n]));
const placementIdOf = (roundId, account) => ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["bytes32", "address"], [roundId, account]));

// ---------------------------------------------------------------- specs
function authorities(coord, adapter, overrides) {
  const auths = [];
  for (let i = 0; i < 16; i++) auths.push({ kind: KIND.ADDRESS, target: coord, roleId: ZERO32 });
  auths[DP.ADMIT] = { kind: KIND.ADDRESS, target: adapter, roleId: ZERO32 };
  for (const [dp, a] of Object.entries(overrides || {})) auths[DP[dp]] = a;
  return auths;
}
const phase = (coordination) => ({ name: ethers.encodeBytes32String("phase"), payoff: TERM.shared, topology: TERM.partitioned, coordination, boundary: 1 /*GATED*/, admission: 0 /*RECRUIT*/, inputWindow: 0n, descriptorHash: ZERO32 });
function specA(coord, adapter) {
  return { roles: [{ roleId: ROLE.worker, min: 2, max: 0, eligibility: ethers.ZeroAddress, selfJoin: false }, { roleId: ROLE.reviewer, min: 1, max: 1, eligibility: ethers.ZeroAddress, selfJoin: false }],
    phases: [phase(TERM.leader)], authorities: authorities(coord, adapter), activation: 0 /*ROSTER_MET*/, contributions: 1, minMembers: 3, maxMembers: 0,
    recruitmentWindow: 7n * DAY, maxDuration: 60n * DAY, inactivityTimeout: 0n, ineligibleGrace: DAY, settlementWindow: DAY, amendmentExitWindow: 2n * DAY, descriptorHash: ZERO32 };
}
function specC(coord, adapter, council) {
  return { roles: [{ roleId: ROLE.verifier, min: 3, max: 3, eligibility: ethers.ZeroAddress, selfJoin: false }, { roleId: ROLE.worker, min: 1, max: 0, eligibility: ethers.ZeroAddress, selfJoin: false }, { roleId: ROLE.reviewer, min: 1, max: 1, eligibility: ethers.ZeroAddress, selfJoin: false }],
    phases: [phase(TERM.collective)], authorities: authorities(coord, adapter, { AMEND: { kind: KIND.ADDRESS, target: council, roleId: ZERO32 } }), activation: 0, contributions: 1, minMembers: 5, maxMembers: 0,
    recruitmentWindow: 7n * DAY, maxDuration: 60n * DAY, inactivityTimeout: 0n, ineligibleGrace: DAY, settlementWindow: DAY, amendmentExitWindow: 2n * DAY, descriptorHash: ZERO32 };
}
const objective = (hash, task, tokenId) => ({ objectiveHash: hash, kind: 0, acceptanceAuthority: ethers.ZeroAddress, obligation: { chainId: CHAIN_ID, target: task, id: tokenId }, milestoneCount: 0 });

// ---------------------------------------------------------------- EIP-712 (joinBySig of the swarm registry, assentBySig of STR)
function joinSig(wallet, registry, swarmId, roleId, charterHash, seatEpoch, phaseIdx, deadline) {
  const domain = { name: "SAI", version: "1", chainId: CHAIN_ID, verifyingContract: registry };
  const types = { Join: [{ name: "swarmId", type: "bytes32" }, { name: "account", type: "address" }, { name: "roleId", type: "bytes32" }, { name: "charterHash", type: "bytes32" },
    { name: "seatEpoch", type: "uint256" }, { name: "phase", type: "uint32" }, { name: "deadline", type: "uint256" }] };
  return wallet.signingKey.sign(ethers.TypedDataEncoder.hash(domain, types, { swarmId, account: wallet.address, roleId, charterHash, seatEpoch, phase: phaseIdx, deadline })).serialized;
}
function assentSig(wallet, registry, a, nonce, deadline) {
  const domain = { name: "STR", version: "1", chainId: CHAIN_ID, verifyingContract: registry };
  const types = { Assent: [{ name: "roundId", type: "bytes32" }, { name: "account", type: "address" }, { name: "roleId", type: "bytes32" }, { name: "termsHash", type: "bytes32" }, { name: "dataHash", type: "bytes32" },
    { name: "actionRoot", type: "bytes32" }, { name: "bid", type: "uint256" }, { name: "groupId", type: "bytes32" }, { name: "groupSize", type: "uint16" }, { name: "expiresAt", type: "uint64" }, { name: "revocable", type: "bool" },
    { name: "charterHash", type: "bytes32" }, { name: "charterDeadline", type: "uint256" }, { name: "charterSig", type: "bytes" }, { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" }] };
  return wallet.signingKey.sign(ethers.TypedDataEncoder.hash(domain, types, { ...a, account: wallet.address, nonce, deadline })).serialized;
}

// ---------------------------------------------------------------- the run
class NeedValue extends Error {}
function need(st, key) { if (st[key] === undefined) throw new NeedValue(key); return st[key]; }
// a read whose arguments come from an earlier read waits for that read's result (a later relay batch)
function needRead(st, label) { if (!st.reads || st.reads[label] === undefined) throw new NeedValue("read: " + label); return st.reads[label]; }

function steps(ctx, st, keys) {
  const D = keys.deployer.address, coord = keys.coord.address, rival = keys.rival.address;
  const w = { w1: keys.w1, w2: keys.w2, w3: keys.w3, c1: keys.c1, c2: keys.c2, c3: keys.c3, rv: keys.rv, rv2: keys.rv2, b1: keys.b1 };
  const list = [];
  const push = (s) => list.push(s);
  const call = (label, from, to, iface, fn, args, gas, extra) => push({ label, from, gas, to: () => (typeof to === "function" ? to() : to),
    data: () => iface.encodeFunctionData(fn, typeof args === "function" ? args() : args), value: (extra && extra.value) || 0n, ...(extra || {}) });
  const read = (label, to, iface, fn, args, decode) => push({ label, read: true, to: () => (typeof to === "function" ? to() : to),
    data: () => iface.encodeFunctionData(fn, typeof args === "function" ? args() : args), after: (ret, s) => { s.reads = s.reads || {}; s.reads[label] = decode(iface.decodeFunctionResult(fn, ret)); } });
  const wait = (label, untilKey) => push({ label, wait: true, until: () => need(st, untilKey) });
  const str = () => need(st, "RecruitmentRegistry"), SR = () => need(st, "SwarmRegistry"), task = () => need(st, "TaskToken"), sink = () => need(st, "SwarmPlacementAdapter");
  const T = ctx.t0; // plan time (seconds); windows are relative to it
  const taskRef = () => ({ chainId: CHAIN_ID, target: task(), id: need(st, "tokenId"), version: 1n, taskHash: ctx.taskHash });
  const quotasA = [{ roleId: ROLE.worker, min: 2, max: 0 }, { roleId: ROLE.reviewer, min: 1, max: 1 }];
  const quotasC = [{ roleId: ROLE.verifier, min: 3, max: 3 }, { roleId: ROLE.worker, min: 1, max: 0 }, { roleId: ROLE.reviewer, min: 1, max: 1 }];
  const callInput = (mandate, mandateId, swarmId, req) => ({ task: taskRef(), source: need(st, "TaskTenderSource"), mandate, mandateId, sink: sink(), swarmId, requirementHash: H.req, requirement: req, uri: "ipfs://str-evidence-call" });
  const roundInput = (o) => ({ policyHash: H.policy, termsHash: H.terms1, intake: 1 /*ROLLING*/, selectorKind: 0 /*ADDRESS*/, selector: coord, screen: ethers.ZeroAddress, bond: ethers.ZeroAddress,
    observer: D, assentUntil: BigInt(T + 3600), deliverUntil: BigInt(T + 6 * 3600), cureWindow: 300n, phase: 0, roles: quotasA, ...o });
  const select = (label, roundId, ids, statuses, rule) => call(label, "coord", str, I.RecruitmentRegistry, "select",
    () => [typeof roundId === "function" ? roundId() : roundId, typeof ids === "function" ? ids() : ids, statuses, id(rule)], 150_000n + 60_000n * BigInt(statuses.length));
  const SEL = { RECOMMENDED: 1, WAITLISTED: 2, CONDITIONAL: 3, DELIVERABLE: 4 };

  // ---- fixtures (rehearsal only) or live dependencies
  if (ctx.fixtures) {
    push({ label: "SpecValidator", from: "deployer", to: null, gas: 1_500_000n, data: () => A.SpecValidator.bytecode.object, after: (r, s) => { s.SpecValidator = r.contractAddress; } });
    push({ label: "LifecycleLib", from: "deployer", to: null, gas: 9_000_000n, data: () => linkedInitCode(A.LifecycleLib, { SpecValidator: need(st, "SpecValidator") }), after: (r, s) => { s.LifecycleLib = r.contractAddress; } });
    push({ label: "MembershipLib", from: "deployer", to: null, gas: 6_000_000n, data: () => A.MembershipLib.bytecode.object, after: (r, s) => { s.MembershipLib = r.contractAddress; } });
    push({ label: "ResourceLib", from: "deployer", to: null, gas: 3_000_000n, data: () => A.ResourceLib.bytecode.object, after: (r, s) => { s.ResourceLib = r.contractAddress; } });
    push({ label: "SwarmRegistry", from: "deployer", to: null, gas: 9_000_000n, data: () => linkedInitCode(A.SwarmRegistry, { LifecycleLib: need(st, "LifecycleLib"), MembershipLib: need(st, "MembershipLib"), ResourceLib: need(st, "ResourceLib") }) + I.SwarmRegistry.encodeDeploy([[], []]).slice(2), after: (r, s) => { s.SwarmRegistry = r.contractAddress; } });
    push({ label: "ACDFPolicyRegistry", from: "deployer", to: null, gas: 2_500_000n, data: () => A.ACDFPolicyRegistry.bytecode.object, after: (r, s) => { s.ACDFPolicyRegistry = r.contractAddress; } });
    push({ label: "ACDFRegistry", from: "deployer", to: null, gas: 6_000_000n, data: () => A.ACDFRegistry.bytecode.object + I.ACDFRegistry.encodeDeploy([need(st, "ACDFPolicyRegistry")]).slice(2), after: (r, s) => { s.ACDFRegistry = r.contractAddress; } });
    push({ label: "TaskToken", from: "deployer", to: null, gas: 6_000_000n, data: () => A.TaskToken.bytecode.object + I.TaskToken.encodeDeploy(["Task Tender", "TASK"]).slice(2), after: (r, s) => { s.TaskToken = r.contractAddress; } });
  } else {
    st.SwarmRegistry = ctx.swarmRegistry; st.ACDFRegistry = ctx.acdfRegistry; st.TaskToken = ctx.taskToken;
  }

  // ---- funding of the actors that send their own transactions
  for (const [who, amt] of [["coord", "0.2"], ["rival", "0.02"], ["w1", "0.03"], ["w2", "0.02"], ["c1", "0.02"], ["c2", "0.02"], ["rv", "0.01"]]) {
    push({ label: `fund ${who}`, from: "deployer", gas: 21_000n, to: () => keys[who].address, data: () => "0x", value: ethers.parseEther(amt) });
  }

  // ---- reference contracts
  push({ label: "PlacementLib", from: "deployer", to: null, gas: 2_500_000n, data: () => A.PlacementLib.bytecode.object, after: (r, s) => { s.PlacementLib = r.contractAddress; } });
  push({ label: "RecruitmentRegistry", from: "deployer", to: null, gas: 6_000_000n, data: () => linkedInitCode(A.RecruitmentRegistry, { PlacementLib: need(st, "PlacementLib") }), after: (r, s) => { s.RecruitmentRegistry = r.contractAddress; } });
  push({ label: "SwarmPlacementAdapter", from: "deployer", to: null, gas: 2_000_000n, data: () => A.SwarmPlacementAdapter.bytecode.object + I.SwarmPlacementAdapter.encodeDeploy([str(), SR()]).slice(2), after: (r, s) => { s.SwarmPlacementAdapter = r.contractAddress; } });
  push({ label: "TaskTenderSource", from: "deployer", to: null, gas: 800_000n, data: () => A.TaskTenderSource.bytecode.object, after: (r, s) => { s.TaskTenderSource = r.contractAddress; } });
  push({ label: "AscendingBidSelection", from: "deployer", to: null, gas: 800_000n, data: () => A.AscendingBidSelection.bytecode.object + I.AscendingBidSelection.encodeDeploy([str()]).slice(2), after: (r, s) => { s.AscendingBidSelection = r.contractAddress; } });
  push({ label: "SwarmDecisionAdapter", from: "deployer", to: null, gas: 6_000_000n, data: () => A.SwarmDecisionAdapter.bytecode.object + I.SwarmDecisionAdapter.encodeDeploy([SR(), need(st, "ACDFRegistry"), ROLE.verifier, 2, 3, 15n * 60n, 2n * 60n]).slice(2), after: (r, s) => { s.SwarmDecisionAdapter = r.contractAddress; } });

  // ---- the task: minted, funded and FROZEN by the deployer (publisher and judge)
  push({ label: "task: mint", from: "deployer", gas: 600_000n, to: task, data: () => I.TaskToken.encodeFunctionData("mintTask", [D, D, D, id("str-evidence td v1"), ctx.taskHash, "ipfs://str-evidence-task-v1",
    { asset: ethers.ZeroAddress, rewardPerCompletion: ethers.parseEther("0.001"), maxCompletions: 1, submitBy: 0, settleBy: BigInt(T) + 60n * DAY, epochLength: 0, maxCompletionsPerEpoch: 0, judgmentWindow: 7n * DAY }]),
    after: (r, s) => { for (const l of r.logs) { try { const p = I.TaskToken.parseLog(l); if (p && p.name === "TaskUpdated") s.tokenId = p.args.tokenId.toString(); } catch {} } if (s.tokenId === undefined) throw new Error("tokenId not found"); } });
  call("task: fund", "deployer", task, I.TaskToken, "fundTask", () => [need(st, "tokenId"), ethers.parseEther("0.001")], 200_000n, { value: ethers.parseEther("0.001") });
  call("task: freeze", "deployer", task, I.TaskToken, "freezeTask", () => [need(st, "tokenId")], 100_000n);
  // ---- mandate: the publisher names coord; a self-declared root is refused
  call("mandate: register coord", "deployer", str, I.RecruitmentRegistry, "registerMandate", () => [taskRef(), need(st, "TaskTenderSource"), coord, H.scope, 0], 300_000n,
    { after: (r, s) => { s.mandateId = null; for (const l of r.logs) { try { const p = I.RecruitmentRegistry.parseLog(l); if (p && p.name === "MandateRegistered") s.mandateId = p.args.mandateId; } catch {} } } });
  call("mandate: rival self-declares (refused)", "rival", str, I.RecruitmentRegistry, "registerMandate", () => [taskRef(), need(st, "TaskTenderSource"), rival, id("my own scope"), 0], 300_000n, { expectRevert: "STR_NotPublisher" });

  // ================================================================ Case A
  call("A: form", "coord", SR, I.SwarmRegistry, "form", () => [specA(coord, sink()), H.charterA, H.commitA, ctx.charterURIA || "ipfs://str-evidence-charter-a", ZERO32, { kind: ORIGIN_TASK, ref: ethers.zeroPadValue(ethers.toBeHex(BigInt(need(st, "tokenId"))), 32) }, objective(H.objectiveA, task(), need(st, "tokenId"))], 2_500_000n,
    { after: (r, s) => { for (const l of r.logs) { try { const p = I.SwarmRegistry.parseLog(l); if (p && p.name === "SwarmFormed") s.swarmA = p.args.swarmId; } catch {} } if (!s.swarmA) throw new Error("swarmA not found"); } });
  call("A: openCall (DELEGATED)", "coord", str, I.RecruitmentRegistry, "openCall", () => [callInput(1, need(st, "mandateId"), need(st, "swarmA"), quotasA)], 600_000n, { after: (r, s) => { s.callA = callIdOf(str(), 1); } });
  call("A: rival openCall (NONE, same task)", "rival", str, I.RecruitmentRegistry, "openCall", () => [callInput(0, ZERO32, need(st, "swarmA"), quotasA)], 600_000n, { after: (r, s) => { s.callA2 = callIdOf(str(), 2); } });
  call("A: rival openCall (DELEGATED, refused)", "rival", str, I.RecruitmentRegistry, "openCall", () => [callInput(1, need(st, "mandateId"), need(st, "swarmA"), quotasA)], 600_000n, { expectRevert: "STR_MandateNotHeld" });
  call("A: authorize sink for callA", "coord", sink, I.SwarmPlacementAdapter, "setCallAuthorization", () => [need(st, "swarmA"), need(st, "callA"), 0, [ROLE.worker, ROLE.reviewer], true], 200_000n);
  call("A: openRound 1 (BATCH, ranked module)", "coord", str, I.RecruitmentRegistry, "openRound", () => [need(st, "callA"), roundInput({ intake: 0, selectorKind: 1, selector: need(st, "AscendingBidSelection") })], 700_000n,
    { after: (r, s) => { s.roundA1 = roundIdOf(s.callA, 1); } });
  const rA1 = () => need(st, "roundA1");
  // the short-lived assent of w1 is the expired-offer negative later on
  assentStep("A: assent w1 (ask 5, expires in 12 min)", w.w1, (env) => encodeAssent(w.w1, rA1(), ROLE.worker, ROOT_REVIEW_DATA, 5n, { expiresAt: BigInt(T + 12 * 60), swarmId: need(st, "swarmA"), charterHash0: H.charterA }, "A: assent w1", env), (r, s) => { s.pw1 = placementIdOf(rA1(), w.w1.address); s.w1ExpiresAt = T + 12 * 60; });
  for (const [who, bid] of [["w2", 3n], ["w3", 4n], ["c1", 3n]]) {
    assentStep(`A: assent ${who} (ask ${bid})`, w[who], (env) => encodeAssent(w[who], rA1(), ROLE.worker, ROOT_REVIEW_DATA, bid, { swarmId: need(st, "swarmA"), charterHash0: H.charterA }, `A: assent ${who}`, env), (r, s) => { s["p" + who] = placementIdOf(rA1(), w[who].address); });
  }
  assentStep("A: assent rv (reviewer)", w.rv, (env) => encodeAssent(w.rv, rA1(), ROLE.reviewer, ROOT_REVIEW, 0n, { swarmId: need(st, "swarmA"), charterHash0: H.charterA }, "A: assent rv", env), (r, s) => { s.prv = placementIdOf(rA1(), w.rv.address); });
  call("A: closeIntake (recruiter, early)", "coord", str, I.RecruitmentRegistry, "closeIntake", () => [rA1()], 700_000n,
    { after: (r, s) => { for (const l of r.logs) { try { const p = ILib.parseLog(l); if (p && p.name === "IntakeClosed") s.poolRootA1 = p.args.poolRoot; } catch {} } } });
  call("A: selectByModule", "deployer", str, I.RecruitmentRegistry, "selectByModule", () => [rA1()], 600_000n);
  // a verifier's view of the ranking, from the chain alone: the frozen pool, the recorded roots, and the
  // module's inputs commitment and order recomputed from them
  read("A: frozen pool", str, I.RecruitmentRegistry, "poolOf", () => [rA1()], (d) => d[0].map((x) => x));
  read("A: round 1 selection record", str, I.RecruitmentRegistry, "getRound", () => [rA1()], (d) => ({ poolRoot: d[0].poolRoot, inputsRoot: d[0].inputsRoot, rankRoot: d[0].rankRoot }));
  read("A: module inputs recomputed from the frozen pool", () => need(st, "AscendingBidSelection"), I.AscendingBidSelection, "snapshot", () => [rA1(), needRead(st, "A: frozen pool")],
    (d) => ({ inputsRoot: d[0], matchesRecord: d[0] === st.reads["A: round 1 selection record"].inputsRoot }));
  read("A: ranking recomputed from the frozen pool", () => need(st, "AscendingBidSelection"), I.AscendingBidSelection, "rank", () => [rA1(), needRead(st, "A: frozen pool")],
    (d) => { const rr = ethers.keccak256(ethers.solidityPacked(d[0].map(() => "bytes32"), d[0])); return { order: d[0].map((x) => x), rankRoot: rr, matchesRecord: rr === st.reads["A: round 1 selection record"].rankRoot }; });
  call("A: deliver w2", "deployer", str, I.RecruitmentRegistry, "deliver", () => [need(st, "pw2")], 900_000n);
  call("A: deliver c1", "deployer", str, I.RecruitmentRegistry, "deliver", () => [need(st, "pc1")], 900_000n);
  read("A: coverage before reviewer", str, I.RecruitmentRegistry, "coverageMet", () => [need(st, "callA")], (d) => ({ met: d[0], missing: d[1] }));
  read("A: rosterMet before reviewer", SR, I.SwarmRegistry, "rosterMet", () => [need(st, "swarmA")], (d) => d[0]);
  call("A: deliver rv", "deployer", str, I.RecruitmentRegistry, "deliver", () => [need(st, "prv")], 900_000n);
  read("A: coverage after reviewer", str, I.RecruitmentRegistry, "coverageMet", () => [need(st, "callA")], (d) => ({ met: d[0], missing: d[1] }));
  read("A: rosterMet after reviewer", SR, I.SwarmRegistry, "rosterMet", () => [need(st, "swarmA")], (d) => d[0]);
  call("A: activate (ROSTER_MET, anyone)", "deployer", SR, I.SwarmRegistry, "activate", () => [need(st, "swarmA")], 300_000n);
  read("A: swarm state", SR, I.SwarmRegistry, "getSwarm", () => [need(st, "swarmA")], (d) => ({ state: Number(d[0].state), phase: Number(d[0].phase), commitmentVersion: Number(d[0].commitmentVersion) }));
  read("A: authorizedFor(w2, data:read-raw)", str, I.RecruitmentRegistry, "authorizedFor", () => [need(st, "pw2"), ACT.data, [leaf(ACT.review)]], (d) => ({ authorized: d[0], termsVersion: Number(d[1]), charterCurrent: d[2] }));
  read("A: authorizedFor(w2, publish:signoff)", str, I.RecruitmentRegistry, "authorizedFor", () => [need(st, "pw2"), ACT.publish, []], (d) => ({ authorized: d[0], termsVersion: Number(d[1]), charterCurrent: d[2] }));
  call("A: closeRound 1", "coord", str, I.RecruitmentRegistry, "closeRound", () => [rA1()], 200_000n);
  read("A: round 1", str, I.RecruitmentRegistry, "getRound", () => [rA1()], (d) => ({ state: Number(d[0].state), outcome: Number(d[0].outcome), delivered: Number(d[0].deliveredCount), assents: Number(d[0].assentCount) }));
  // A-neg: the expired offer
  wait("A: wait for w1's assent to expire", "w1ExpiresAt");
  call("A-neg: deliver w1 after expiry (refused)", "deployer", str, I.RecruitmentRegistry, "deliver", () => [need(st, "pw1")], 900_000n, { expectRevert: "STR_OfferExpired" });
  call("A-neg: w1 applies on the swarm directly", "w1", SR, I.SwarmRegistry, "applyToJoin", () => [need(st, "swarmA"), ROLE.worker, H.charterA], 300_000n);
  read("A-neg: w1 member status (CANDIDATE, not ACTIVE)", SR, I.SwarmRegistry, "memberStatus", () => [need(st, "swarmA"), w.w1.address], (d) => ({ status: Number(d[0]), exitReason: Number(d[1]) }));
  read("A-neg: w1 placement (no delivery)", str, I.RecruitmentRegistry, "getPlacement", () => [need(st, "pw1")], (d) => ({ state: Number(d[0].state), selection: Number(d[0].selection), deliveredAt: Number(d[0].deliveredAt) }));
  call("A-neg: expire w1", "deployer", str, I.RecruitmentRegistry, "expire", () => [need(st, "pw1")], 150_000n);

  // ================================================================ Case B
  call("B: reportLapse rv (observer)", "deployer", str, I.RecruitmentRegistry, "reportLapse", () => [need(st, "prv"), id("duty: answer review requests within 48h"), id("evidence: request #1 unanswered")], 150_000n,
    { after: (r, s) => { s.rvLapseStandsAt = Number(r.timestamp) + 300 + 30; } });
  call("B: reportLapse w2 (observer; w2 will leave instead of being replaced)", "deployer", str, I.RecruitmentRegistry, "reportLapse", () => [need(st, "pw2"), id("duty: answer review requests within 48h"), id("evidence: request #2 unanswered")], 150_000n);
  read("B: lapseStanding rv (cure window running)", str, I.RecruitmentRegistry, "lapseStanding", () => [need(st, "prv")], (d) => d[0]);
  call("B: openRound 2 (reviewer backfill)", "coord", str, I.RecruitmentRegistry, "openRound", () => [need(st, "callA"), roundInput({ roles: [{ roleId: ROLE.reviewer, min: 1, max: 1 }] })], 600_000n, { after: (r, s) => { s.roundA2 = roundIdOf(s.callA, 2); } });
  assentStep("B: assent rv2 (reviewer)", w.rv2, (env) => encodeAssent(w.rv2, need(st, "roundA2"), ROLE.reviewer, ROOT_REVIEW, 0n, { swarmId: need(st, "swarmA"), charterHash0: H.charterA }, "B: assent rv2", env), (r, s) => { s.prv2 = placementIdOf(s.roundA2, w.rv2.address); });
  select("B: select rv2 DELIVERABLE", () => need(st, "roundA2"), () => [need(st, "prv2")], [SEL.DELIVERABLE], "coord's list B2");
  wait("B: wait for the cure window to pass", "rvLapseStandsAt");
  read("B: lapseStanding rv (standing)", str, I.RecruitmentRegistry, "lapseStanding", () => [need(st, "prv")], (d) => d[0]);
  call("B3a: deliverSubstitute rv2 for rv", "deployer", str, I.RecruitmentRegistry, "deliverSubstitute", () => [need(st, "prv2"), need(st, "prv")], 900_000n);
  read("B3a: rv member status (EXITED, REPLACED)", SR, I.SwarmRegistry, "memberStatus", () => [need(st, "swarmA"), w.rv.address], (d) => ({ status: Number(d[0]), exitReason: Number(d[1]) }));
  read("B3a: rv2 member status (ACTIVE)", SR, I.SwarmRegistry, "memberStatus", () => [need(st, "swarmA"), w.rv2.address], (d) => ({ status: Number(d[0]), exitReason: Number(d[1]) }));
  read("B3a: rv2 receipt", str, I.RecruitmentRegistry, "getPlacement", () => [need(st, "prv2")], (d) => ({ kind: Number(d[0].kind), method: Number(d[0].method), seatEpoch: d[0].seatEpoch.toString(), previous: d[0].previous }));
  read("B3a: authorizedFor(rv, review) now false", str, I.RecruitmentRegistry, "authorizedFor", () => [need(st, "prv"), ACT.review, []], (d) => ({ authorized: d[0], termsVersion: Number(d[1]), charterCurrent: d[2] }));
  call("B: closeRound 2", "coord", str, I.RecruitmentRegistry, "closeRound", () => [need(st, "roundA2")], 200_000n);
  // B3b/B3c: a member who left
  call("B3b: w2 leaves the swarm", "w2", SR, I.SwarmRegistry, "leave", () => [need(st, "swarmA")], 300_000n);
  read("B3b: coverage after w2 left", str, I.RecruitmentRegistry, "coverageMet", () => [need(st, "callA")], (d) => ({ met: d[0], missing: d[1] }));
  call("B3c: openRound 3 (worker backfill)", "coord", str, I.RecruitmentRegistry, "openRound", () => [need(st, "callA"), roundInput({ roles: [{ roleId: ROLE.worker, min: 1, max: 1 }] })], 600_000n, { after: (r, s) => { s.roundA3 = roundIdOf(s.callA, 3); } });
  assentStep("B3c: assent w3 (worker)", w.w3, (env) => encodeAssent(w.w3, need(st, "roundA3"), ROLE.worker, ROOT_REVIEW, 0n, { swarmId: need(st, "swarmA"), charterHash0: H.charterA }, "B3c: assent w3", env), (r, s) => { s.pw3b = placementIdOf(s.roundA3, w.w3.address); });
  select("B3c: select w3 DELIVERABLE", () => need(st, "roundA3"), () => [need(st, "pw3b")], [SEL.DELIVERABLE], "coord's list B3");
  call("B3b: deliverSubstitute w3 for w2 (refused: w2 left)", "deployer", str, I.RecruitmentRegistry, "deliverSubstitute", () => [need(st, "pw3b"), need(st, "pw2")], 900_000n, { expectRevert: "SPA_PreviousNotSeated" });
  call("B3c: deliver w3 (ordinary admission fills the vacancy)", "deployer", str, I.RecruitmentRegistry, "deliver", () => [need(st, "pw3b")], 900_000n);
  read("B3c: coverage restored", str, I.RecruitmentRegistry, "coverageMet", () => [need(st, "callA")], (d) => ({ met: d[0], missing: d[1] }));
  read("B3c: w3 receipt", str, I.RecruitmentRegistry, "getPlacement", () => [need(st, "pw3b")], (d) => ({ kind: Number(d[0].kind), method: Number(d[0].method), seatEpoch: d[0].seatEpoch.toString() }));
  call("B: closeRound 3", "coord", str, I.RecruitmentRegistry, "closeRound", () => [need(st, "roundA3")], 200_000n);

  // ================================================================ Case D (incumbent)
  call("D: openRound 4 (work package, terms v2)", "coord", str, I.RecruitmentRegistry, "openRound", () => [need(st, "callA"), roundInput({ termsHash: H.terms2, policyHash: id("str-evidence policy: work package 2"), roles: [{ roleId: ROLE.worker, min: 1, max: 1 }] })], 600_000n, { after: (r, s) => { s.roundA4 = roundIdOf(s.callA, 4); } });
  assentStep("D: assent c1 (incumbent worker, terms v2, no charter carried)", w.c1, (env) => encodeAssent(w.c1, need(st, "roundA4"), ROLE.worker, ROOT_REVIEW_DATA, 0n, { termsHash: H.terms2, noCharter: true }, "D: assent c1", env), (r, s) => { s.pc1d = placementIdOf(s.roundA4, w.c1.address); });
  select("D: select c1 DELIVERABLE", () => need(st, "roundA4"), () => [need(st, "pc1d")], [SEL.DELIVERABLE], "coord's list D");
  read("D: worker seats before", SR, I.SwarmRegistry, "roleCount", () => [need(st, "swarmA"), ROLE.worker], (d) => ({ active: Number(d[0]), suspended: Number(d[1]) }));
  call("D: deliver c1 (INCUMBENT)", "deployer", str, I.RecruitmentRegistry, "deliver", () => [need(st, "pc1d")], 500_000n);
  read("D: worker seats after (unchanged)", SR, I.SwarmRegistry, "roleCount", () => [need(st, "swarmA"), ROLE.worker], (d) => ({ active: Number(d[0]), suspended: Number(d[1]) }));
  read("D: c1 receipt", str, I.RecruitmentRegistry, "getPlacement", () => [need(st, "pc1d")], (d) => ({ kind: Number(d[0].kind), method: Number(d[0].method), seatEpoch: d[0].seatEpoch.toString() }));
  read("D: authorizedFor(c1 new receipt, data:read-raw)", str, I.RecruitmentRegistry, "authorizedFor", () => [need(st, "pc1d"), ACT.data, [leaf(ACT.review)]], (d) => ({ authorized: d[0], termsVersion: Number(d[1]), charterCurrent: d[2] }));
  call("D: closeRound 4", "coord", str, I.RecruitmentRegistry, "closeRound", () => [need(st, "roundA4")], 200_000n);

  // ================================================================ Case C
  call("C: form (AMEND = council)", "coord", SR, I.SwarmRegistry, "form", () => [specC(coord, sink(), need(st, "SwarmDecisionAdapter")), H.charterC, H.commitC, ctx.charterURIC || "ipfs://str-evidence-charter-c", ZERO32, { kind: ORIGIN_TASK, ref: ethers.zeroPadValue(ethers.toBeHex(BigInt(need(st, "tokenId"))), 32) }, objective(H.objectiveC, task(), need(st, "tokenId"))], 2_500_000n,
    { after: (r, s) => { for (const l of r.logs) { try { const p = I.SwarmRegistry.parseLog(l); if (p && p.name === "SwarmFormed") s.swarmC = p.args.swarmId; } catch {} } if (!s.swarmC) throw new Error("swarmC not found"); } });
  call("C: openCall (NONE)", "coord", str, I.RecruitmentRegistry, "openCall", () => [callInput(0, ZERO32, need(st, "swarmC"), quotasC)], 600_000n, { after: (r, s) => { s.callC = callIdOf(str(), 3); } });
  call("C: authorize sink for callC", "coord", sink, I.SwarmPlacementAdapter, "setCallAuthorization", () => [need(st, "swarmC"), need(st, "callC"), 0, [ROLE.verifier, ROLE.worker, ROLE.reviewer], true], 250_000n);
  call("C: openRound 1 (ROLLING, coord selects)", "coord", str, I.RecruitmentRegistry, "openRound", () => [need(st, "callC"), roundInput({ roles: quotasC })], 700_000n, { after: (r, s) => { s.roundC1 = roundIdOf(s.callC, 1); } });
  for (const who of ["c1", "c2", "c3"]) {
    assentStep(`C: assent ${who} (verifier)`, w[who], (env) => encodeAssent(w[who], need(st, "roundC1"), ROLE.verifier, ROOT_REVIEW, 0n, { swarmId: need(st, "swarmC"), charterHash0: H.charterC }, `C: assent ${who}`, env), (r, s) => { s["pC" + who] = placementIdOf(s.roundC1, w[who].address); });
  }
  assentStep("C: assent w1 as Q (worker: review + raw data)", w.w1, (env) => encodeAssent(w.w1, need(st, "roundC1"), ROLE.worker, ROOT_REVIEW_DATA, 0n, { swarmId: need(st, "swarmC"), charterHash0: H.charterC }, "C: assent Q", env), (r, s) => { s.pQ = placementIdOf(s.roundC1, w.w1.address); });
  assentStep("C: assent rv as R (reviewer: internal review only)", w.rv, (env) => encodeAssent(w.rv, need(st, "roundC1"), ROLE.reviewer, ROOT_REVIEW, 0n, { swarmId: need(st, "swarmC"), charterHash0: H.charterC }, "C: assent R", env), (r, s) => { s.pR = placementIdOf(s.roundC1, w.rv.address); });
  select("C: select all five DELIVERABLE", () => need(st, "roundC1"), () => [need(st, "pCc1"), need(st, "pCc2"), need(st, "pCc3"), need(st, "pQ"), need(st, "pR")], [SEL.DELIVERABLE, SEL.DELIVERABLE, SEL.DELIVERABLE, SEL.DELIVERABLE, SEL.DELIVERABLE], "coord's list C");
  for (const k of ["pCc1", "pCc2", "pCc3", "pQ", "pR"]) call(`C: deliver ${k}`, "deployer", str, I.RecruitmentRegistry, "deliver", () => [need(st, k)], 900_000n);
  call("C: activate", "deployer", SR, I.SwarmRegistry, "activate", () => [need(st, "swarmC")], 300_000n);
  read("C: coverage", str, I.RecruitmentRegistry, "coverageMet", () => [need(st, "callC")], (d) => ({ met: d[0], missing: d[1] }));
  const amendCall = () => I.SwarmRegistry.encodeFunctionData("amend", [need(st, "swarmC"), H.charterC2, ctx.charterURIC2 || "ipfs://str-evidence-charter-c-v2", ZERO32, H.commitC2, false]);
  call("C1: council.open AMEND (material: new commitment)", "deployer", () => need(st, "SwarmDecisionAdapter"), I.SwarmDecisionAdapter, "open", () => [need(st, "swarmC"), DP.AMEND, amendCall(), [w.c1.address, w.c2.address, w.c3.address]], 1_500_000n,
    { after: (r, s) => { for (const l of r.logs) { try { const p = I.SwarmDecisionAdapter.parseLog(l); if (p && p.name === "ProposalOpened") s.issueC = p.args.issueId; } catch {} } if (!s.issueC) { for (const l of r.logs) { try { const p = I.ACDFRegistry.parseLog(l); if (p && p.name === "IssueFiled") s.issueC = p.args.issueId; } catch {} } } if (!s.issueC) throw new Error("issue id not found"); } });
  if (st.c1Lapsed) {
    // Relay incident (revision-3 Sepolia run): the bridge to the broadcasting browser went offline after
    // council.open, the 15-minute ballot window of that issue lapsed, and the first ballot sent after the
    // reconnection reverted with "ACDF: body window closed" (recorded in the run as an incident). The lapsed
    // issue is settled as it stands (no ballots: no decision, status quo), which ends its proceeding, and the
    // same proposal is opened again; the ballots below then fall inside the new window.
    call("C1: settleRound of the lapsed issue (no ballots: no decision)", "deployer", () => need(st, "ACDFRegistry"), I.ACDFRegistry, "settleRound", () => [need(st, "issueC1Lapsed")], 1_500_000n);
    read("C1: lapsed issue result (no decision, status quo)", () => need(st, "ACDFRegistry"), I.ACDFRegistry, "getResult", () => [need(st, "issueC1Lapsed")], (d) => ({ state: Number(d[0].state), outcomeType: Number(d[0].outcomeType), outcomeYes: d[0].outcomeYes }));
    call("C1: council.open AMEND again (same proposal, new ballot window)", "deployer", () => need(st, "SwarmDecisionAdapter"), I.SwarmDecisionAdapter, "open", () => [need(st, "swarmC"), DP.AMEND, amendCall(), [w.c1.address, w.c2.address, w.c3.address]], 9_000_000n,
      { after: (r, s) => { let id; for (const l of r.logs) { try { const p = I.SwarmDecisionAdapter.parseLog(l); if (p && p.name === "ProposalOpened") id = p.args.issueId; } catch {} } if (!id) { for (const l of r.logs) { try { const p = I.ACDFRegistry.parseLog(l); if (p && p.name === "IssueFiled") id = p.args.issueId; } catch {} } } if (!id) throw new Error("issue id not found"); s.issueC = id; } });
  }
  call("C1: c1 votes yes", "c1", () => need(st, "ACDFRegistry"), I.ACDFRegistry, "castBallot", () => [need(st, "issueC"), 1, 0, true], 300_000n);
  call("C1: c2 votes yes", "c2", () => need(st, "ACDFRegistry"), I.ACDFRegistry, "castBallot", () => [need(st, "issueC"), 1, 0, true], 300_000n);
  call("C1: settleRound", "deployer", () => need(st, "ACDFRegistry"), I.ACDFRegistry, "settleRound", () => [need(st, "issueC")], 400_000n);
  read("C1: decision result", () => need(st, "ACDFRegistry"), I.ACDFRegistry, "getResult", () => [need(st, "issueC")], (d) => ({ state: Number(d[0].state), outcomeType: Number(d[0].outcomeType), outcomeYes: d[0].outcomeYes, effectClass: Number(d[0].effectClass), consumer: d[0].consumer }));
  call("C1: council.execute (the AMEND authority amends)", "deployer", () => need(st, "SwarmDecisionAdapter"), I.SwarmDecisionAdapter, "execute", () => [need(st, "issueC")], 600_000n);
  read("C1: swarm C after amendment", SR, I.SwarmRegistry, "getSwarm", () => [need(st, "swarmC")], (d) => ({ state: Number(d[0].state), charterHash: d[0].charterHash, charterVersion: Number(d[0].charterVersion), commitmentVersion: Number(d[0].commitmentVersion), exitWindowUntil: Number(d[0].exitWindowUntil) }));
  read("C2: R member status (still ACTIVE)", SR, I.SwarmRegistry, "memberStatus", () => [need(st, "swarmC"), w.rv.address], (d) => ({ status: Number(d[0]), exitReason: Number(d[1]) }));
  read("C2: R accepted commitment version (old)", SR, I.SwarmRegistry, "acceptedCharterOf", () => [need(st, "swarmC"), w.rv.address], (d) => ({ charterHash: d[0], charterVersion: Number(d[1]), commitmentVersion: Number(d[2]) }));
  read("C3: authorizedFor(R, publish:signoff) false", str, I.RecruitmentRegistry, "authorizedFor", () => [need(st, "pR"), ACT.publish, []], (d) => ({ authorized: d[0], termsVersion: Number(d[1]), charterCurrent: d[2] }));
  read("C3: authorizedFor(R, review:internal) true, charter not current", str, I.RecruitmentRegistry, "authorizedFor", () => [need(st, "pR"), ACT.review, []], (d) => ({ authorized: d[0], termsVersion: Number(d[1]), charterCurrent: d[2] }));
  call("C4: Q accepts charter v2", "w1", SR, I.SwarmRegistry, "acceptCharter", () => [need(st, "swarmC"), H.charterC2], 200_000n);
  call("C4: coordinator offers Q terms v2 (publish + raw data) against version 1", "coord", str, I.RecruitmentRegistry, "offerTerms", () => [need(st, "pQ"), 1, H.termsC2, ROOT_PUBLISH_DATA], 200_000n);
  call("C4: Q accepts the offer (reaffirm against version 1)", "w1", str, I.RecruitmentRegistry, "reaffirm", () => [need(st, "pQ"), 1, H.termsC2, ROOT_PUBLISH_DATA], 200_000n);
  read("C4: authorizedFor(Q, publish:signoff) true, v2, charter current", str, I.RecruitmentRegistry, "authorizedFor", () => [need(st, "pQ"), ACT.publish, [leaf(ACT.data)]], (d) => ({ authorized: d[0], termsVersion: Number(d[1]), charterCurrent: d[2] }));
  read("C4: authorizedFor(R, publish:signoff) still false", str, I.RecruitmentRegistry, "authorizedFor", () => [need(st, "pR"), ACT.publish, []], (d) => ({ authorized: d[0], termsVersion: Number(d[1]), charterCurrent: d[2] }));
  call("C: closeRound 1", "coord", str, I.RecruitmentRegistry, "closeRound", () => [need(st, "roundC1")], 200_000n);
  read("C: round 1", str, I.RecruitmentRegistry, "getRound", () => [need(st, "roundC1")], (d) => ({ state: Number(d[0].state), outcome: Number(d[0].outcome), delivered: Number(d[0].deliveredCount) }));

  // ================================================================ R2: the two revision-2 fixes, on chain
  // A bonded worker round on call A. The rival tries the pre-emption of revision 1 (a 1-wei deposit for
  // the candidate's placement, then reclaimed): its deposit can only land on its own placement id. The
  // rival then relays the candidate's signed assent with a substituted charter signature: refused, nonce
  // untouched. The genuine relay goes through and the delivery locks the candidate's own deposit.
  const BOND = ethers.parseEther("0.001");
  const bond = () => need(st, "NativeBondModule");
  const rA5 = () => need(st, "roundA5");
  const garbageCharterSig = ethers.concat([id("str-evidence substituted charter sig r"), id("str-evidence substituted charter sig s"), "0x1b"]);
  push({ label: "NativeBondModule", from: "deployer", to: null, gas: 1_500_000n, data: () => A.NativeBondModule.bytecode.object + I.NativeBondModule.encodeDeploy([str(), D, D, BOND, 3600n, [id("breach: disclosed confidential data")]]).slice(2), after: (r, s) => { s.NativeBondModule = r.contractAddress; } });
  push({ label: "fund b1", from: "deployer", gas: 21_000n, to: () => w.b1.address, data: () => "0x", value: ethers.parseEther("0.005") });
  call("R2: openRound 5 (bonded worker round)", "coord", str, I.RecruitmentRegistry, "openRound", () => [need(st, "callA"), roundInput({ bond: bond(), roles: [{ roleId: ROLE.worker, min: 1, max: 1 }] })], 600_000n, { after: (r, s) => { s.roundA5 = roundIdOf(s.callA, 5); } });
  call("R2: rival deposits 1 wei in the bonded round", "rival", bond, I.NativeBondModule, "deposit", () => [rA5()], 150_000n, { value: 1n });
  read("R2: deposit record of b1's placement (empty)", bond, I.NativeBondModule, "depositorOf", () => [placementIdOf(rA5(), w.b1.address)], (d) => d[0]);
  read("R2: deposit record of the rival's own placement", bond, I.NativeBondModule, "depositorOf", () => [placementIdOf(rA5(), rival)], (d) => d[0]);
  call("R2: rival reclaims", "rival", bond, I.NativeBondModule, "reclaim", () => [placementIdOf(rA5(), rival)], 150_000n);
  read("R2: deposit record of the rival's placement after reclaim (cleared)", bond, I.NativeBondModule, "depositorOf", () => [placementIdOf(rA5(), rival)], (d) => d[0]);
  call("R2: b1 deposits the bond", "b1", bond, I.NativeBondModule, "deposit", () => [rA5()], 150_000n, { value: BOND });
  push({ label: "R2: rival relays b1's assent with a substituted charter signature (refused)", from: "rival", gas: 900_000n, to: () => str(), expectRevert: "STR_BadSignature",
    data: () => encodeAssent(w.b1, rA5(), ROLE.worker, ROOT_REVIEW, 0n, { swarmId: need(st, "swarmA"), charterHash0: H.charterA, substituteCharterSig: garbageCharterSig }, "R2: assent b1", { nonce: 0 }) });
  read("R2: b1 assent nonce after the refused relay (unchanged)", str, I.RecruitmentRegistry, "nonces", () => [w.b1.address], (d) => Number(d[0]));
  assentStep("R2: assent b1 (relayed with its own charter signature)", w.b1, (env) => encodeAssent(w.b1, rA5(), ROLE.worker, ROOT_REVIEW, 0n, { swarmId: need(st, "swarmA"), charterHash0: H.charterA }, "R2: assent b1", env), (r, s) => { s.pb1 = placementIdOf(rA5(), w.b1.address); });
  read("R2: b1 assent nonce after the genuine relay", str, I.RecruitmentRegistry, "nonces", () => [w.b1.address], (d) => Number(d[0]));
  select("R2: select b1 DELIVERABLE", rA5, () => [need(st, "pb1")], [SEL.DELIVERABLE], "coord's list R2");
  call("R2: deliver b1 (locks b1's own deposit)", "deployer", str, I.RecruitmentRegistry, "deliver", () => [need(st, "pb1")], 900_000n);
  read("R2: bond locked for b1", bond, I.NativeBondModule, "lockedOf", () => [need(st, "pb1")], (d) => d[0].toString());
  read("R2: b1 member status (ACTIVE)", SR, I.SwarmRegistry, "memberStatus", () => [need(st, "swarmA"), w.b1.address], (d) => ({ status: Number(d[0]), exitReason: Number(d[1]) }));
  read("R2: b1 receipt", str, I.RecruitmentRegistry, "getPlacement", () => [need(st, "pb1")], (d) => ({ state: Number(d[0].state), kind: Number(d[0].kind), method: Number(d[0].method), seatEpoch: d[0].seatEpoch.toString() }));
  call("R2: closeRound 5", "coord", str, I.RecruitmentRegistry, "closeRound", () => [rA5()], 200_000n);

  // ================================================================ R3: the revision-3 refusals, on chain
  // R, recruited to review only, tries to write itself terms covering publication with nothing offered:
  // refused, and the receipt still answers no. The coordinator then tries to offer Q terms against the
  // version Q's acceptance replaced: refused, because every version names the one it replaces.
  call("R3: R reaffirms publication with nothing offered (refused)", "rv", str, I.RecruitmentRegistry, "reaffirm",
    () => [need(st, "pR"), 1, id("str-evidence terms R wrote itself"), ROOT_PUBLISH_REVIEW], 300_000n, { expectRevert: "STR_NoTermsOffer" });
  read("R3: authorizedFor(R, publish:signoff) still false", str, I.RecruitmentRegistry, "authorizedFor", () => [need(st, "pR"), ACT.publish, [leaf(ACT.review)]], (d) => ({ authorized: d[0], termsVersion: Number(d[1]), charterCurrent: d[2] }));
  call("R3: coordinator offers Q terms against the replaced version 1 (refused)", "coord", str, I.RecruitmentRegistry, "offerTerms",
    () => [need(st, "pQ"), 1, id("str-evidence terms v3"), ROOT_PUBLISH_DATA], 300_000n, { expectRevert: "STR_StaleTermsVersion" });
  read("R3: Q receipt terms (version 2)", str, I.RecruitmentRegistry, "getPlacement", () => [need(st, "pQ")], (d) => ({ termsVersion: Number(d[0].termsVersion), termsHash: d[0].termsHash, actionRoot: d[0].actionRoot }));
  read("R3: open terms offer for Q (none)", str, I.RecruitmentRegistry, "termsOfferOf", () => [need(st, "pQ")], (d) => ({ baseVersion: Number(d[0].baseVersion), termsHash: d[0].termsHash }));
  return list;

  // ---- helpers bound to this run
  function assentStep(label, wallet, encode, after) {
    const step = { label, from: "deployer", gas: 900_000n, signer: wallet.address, to: () => str(), after };
    // the assent nonce is the number of earlier assent steps of the same signer (one assent per step)
    step.data = () => encode({ nonce: list.filter((x) => x.signer === wallet.address && list.indexOf(x) < list.indexOf(step)).length });
    push(step);
  }
  function encodeAssent(wallet, roundId, roleId, actionRoot, bid, o, label, env) {
    const deadline = BigInt(T + 5 * 3600);
    const inp = { roundId, roleId, termsHash: o.termsHash || H.terms1, dataHash: id(label), actionRoot, bid, groupId: ZERO32, groupSize: 0, expiresAt: o.expiresAt || BigInt(T + 5 * 3600), revocable: true,
      charterHash: ZERO32, charterDeadline: 0n, charterSig: "0x" };
    if (!o.noCharter) { inp.charterHash = o.charterHash0; inp.charterDeadline = deadline; inp.charterSig = joinSig(wallet, SR(), o.swarmId, roleId, o.charterHash0, 0n, 0, deadline); }
    const sig = assentSig(wallet, str(), inp, BigInt(env.nonce), deadline);
    if (o.substituteCharterSig) inp.charterSig = o.substituteCharterSig;   // R2: what a front-runner would send under the same signature
    return I.RecruitmentRegistry.encodeFunctionData("assentBySig", [inp, wallet.address, deadline, sig]);
  }
}

// ---------------------------------------------------------------- keys
function loadKeys(file) {
  const raw = JSON.parse(fs.readFileSync(file, "utf8")); const keys = {};
  for (const [k, pk] of Object.entries(raw)) keys[k] = new ethers.Wallet(pk);
  return keys;
}
const errIface = new ethers.Interface([...A.RecruitmentRegistry.abi, ...A.PlacementLib.abi, ...A.SwarmPlacementAdapter.abi, ...A.SwarmRegistry.abi, ...A.TaskToken.abi, ...A.NativeBondModule.abi].filter((x) => x.type === "error"));
function reasonOf(data) {
  if (!data || data === "0x") return "";
  try { const e = errIface.parseError(data); return e ? e.name : data.slice(0, 10); } catch { try { return ethers.AbiCoder.defaultAbiCoder().decode(["string"], "0x" + data.slice(10))[0]; } catch { return data.slice(0, 10); } }
}

// ---------------------------------------------------------------- direct mode (rehearsal)
async function runDirect() {
  const provider = new ethers.JsonRpcProvider(opt("rpc"), undefined, { staticNetwork: true });
  const keys = loadKeys(opt("keys"));
  const ctx = { fixtures: flag("fixtures"), ...(opt("env") ? JSON.parse(fs.readFileSync(opt("env"), "utf8")) : {}) };
  ctx.t0 = ctx.t0 || Math.floor(Date.now() / 1000); ctx.taskHash = ctx.taskHash || id("str-evidence task v1");
  const st = { steps: [], reads: {} };
  const list = steps(ctx, st, keys);
  const fee = await provider.getFeeData();
  for (const s of list) {
    if (s.wait) {
      const until = Number(s.until());
      const now = (await provider.getBlock("latest")).timestamp;
      if (now <= until) { await provider.send("evm_setNextBlockTimestamp", [until + 1]); await provider.send("evm_mine", []); }
      console.log(`${s.label.padEnd(56)} (time advanced to ${until + 1})`); st.steps.push({ label: s.label, waitedUntil: until }); continue;
    }
    if (s.read) {
      const ret = await provider.call({ to: s.to(), data: s.data() });
      s.after(ret, st); console.log(`${s.label.padEnd(56)} -> ${JSON.stringify(st.reads[s.label], (k, v) => typeof v === "bigint" ? v.toString() : v)}`); continue;
    }
    const wallet = keys[s.from].connect(provider);
    const tx = { to: s.to ? s.to() : null, data: s.data(), value: s.value || 0n, gasLimit: s.gas, maxFeePerGas: fee.maxFeePerGas, maxPriorityFeePerGas: fee.maxPriorityFeePerGas };
    const sent = await wallet.sendTransaction(tx);
    let r; try { r = await sent.wait(); } catch (e) { r = await provider.getTransactionReceipt(sent.hash); if (!r) throw e; }
    if (s.expectRevert) {
      if (r.status !== 0) throw new Error("expected a revert, got success: " + s.label);
      let reason = ""; try { await provider.call({ from: wallet.address, to: tx.to, data: tx.data, value: tx.value, blockTag: r.blockNumber - 1 }); } catch (e) { reason = reasonOf(e.data) || e.shortMessage || String(e); }
      if (!reason.includes(s.expectRevert)) throw new Error(`expected revert "${s.expectRevert}", got "${reason}": ${s.label}`);
      st.steps.push({ label: s.label, from: s.from, hash: r.hash, gasUsed: r.gasUsed.toString(), block: r.blockNumber, reverted: true, reason: s.expectRevert });
      console.log(`${s.label.padEnd(56)} gas ${r.gasUsed.toString().padStart(8)}  refused as expected: ${s.expectRevert}`); continue;
    }
    if (r.status !== 1) { let reason = ""; try { await provider.call({ from: wallet.address, to: tx.to, data: tx.data, value: tx.value, blockTag: r.blockNumber - 1 }); } catch (e) { reason = reasonOf(e.data) || e.shortMessage || String(e); } throw new Error(`failed: ${s.label} (${reason})`); }
    if (s.after) { const blk = await provider.getBlock(r.blockNumber); s.after({ hash: r.hash, status: r.status, contractAddress: r.contractAddress, gasUsed: r.gasUsed, blockNumber: r.blockNumber, timestamp: blk.timestamp, logs: r.logs.map((l) => ({ address: l.address, topics: [...l.topics], data: l.data })) }, st); }
    st.steps.push({ label: s.label, from: s.from, hash: r.hash, gasUsed: r.gasUsed.toString(), block: r.blockNumber, contractAddress: r.contractAddress || undefined });
    console.log(`${s.label.padEnd(56)} gas ${r.gasUsed.toString().padStart(8)}  ${r.contractAddress || ""}`);
  }
  fs.writeFileSync(path.join(OUT, "rehearsal.json"), JSON.stringify(st, (k, v) => (typeof v === "bigint" ? v.toString() : v), 2));
  console.log("done; rehearsal written to", path.join(OUT, "rehearsal.json"));
}

// ---------------------------------------------------------------- relay mode
function loadState(file) { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { steps: [], reads: {}, nonces: {}, next: 0, batches: 0 }; }
function saveState(file, st) { fs.writeFileSync(file, JSON.stringify(st, (k, v) => (typeof v === "bigint" ? v.toString() : v), 2)); }

async function relayPlan() {
  const stateFile = opt("state"); const st = loadState(stateFile);
  const keys = loadKeys(opt("keys"));
  const ctx = JSON.parse(fs.readFileSync(opt("env"), "utf8"));
  // windows are relative to the time each batch is planned (a hand relay can take long between batches)
  ctx.t0 = Math.floor(Date.now() / 1000);
  const list = steps(ctx, st, keys);
  const maxFee = ethers.parseUnits(ctx.maxFeeGwei || "2", "gwei"), prio = ethers.parseUnits(ctx.priorityGwei || "0.05", "gwei");
  const gasref = {};
  if (opt("gasref")) for (const r of JSON.parse(fs.readFileSync(opt("gasref"), "utf8")).steps) if (r.gasUsed) gasref[r.label] = BigInt(r.gasUsed);
  const mult = BigInt(ctx.gasMultiplier || 4);
  const limitFor = (s) => { const ref = gasref[s.label]; const scaled = ref ? ref * mult + 100_000n : 0n; return scaled > s.gas ? scaled : s.gas; };
  const batch = []; const reads = [];
  let i = st.next; let waitUntil = null;
  for (; i < list.length && batch.length < (ctx.batchSize || 16); i++) {
    const s = list[i];
    if (s.wait) { let u; try { u = Number(s.until()); } catch (e) { if (e instanceof NeedValue) break; throw e; } if (Math.floor(Date.now() / 1000) <= u) { waitUntil = u; break; } st.steps.push({ label: s.label, waitedUntil: u }); continue; }
    if (s.read) { let to, data; try { to = s.to(); data = s.data(); } catch (e) { if (e instanceof NeedValue) break; throw e; } batch.push({ index: i, label: s.label, read: true, to, data }); continue; } // evaluated in order by the relay, after the preceding transactions
    let to, data;
    try { to = s.to ? s.to() : null; data = s.data(); } catch (e) { if (e instanceof NeedValue) break; throw e; }
    const nonce = st.nonces[s.from] ?? (ctx.nonces || {})[s.from] ?? 0;
    const tx = { type: 2, chainId: CHAIN_ID, nonce, to, data, value: s.value || 0n, gasLimit: limitFor(s), maxFeePerGas: maxFee, maxPriorityFeePerGas: prio };
    const raw = await keys[s.from].signTransaction(tx);
    const predicted = to ? null : ethers.getCreateAddress({ from: keys[s.from].address, nonce });
    batch.push({ index: i, label: s.label, from: keys[s.from].address, to, data, nonce, gasLimit: limitFor(s).toString(), raw, hash: ethers.keccak256(raw), predictedAddress: predicted, expectRevert: s.expectRevert || undefined });
    st.nonces[s.from] = nonce + 1;
    if (predicted) st[s.label] = predicted;          // deployments are deterministic: later steps may use the address
    if (s.label === "A: openCall (DELEGATED)") st.callA = callIdOf(st.RecruitmentRegistry, 1);
    if (s.label === "A: rival openCall (NONE, same task)") st.callA2 = callIdOf(st.RecruitmentRegistry, 2);
    if (s.label === "C: openCall (NONE)") st.callC = callIdOf(st.RecruitmentRegistry, 3);
    if (s.label.startsWith("A: openRound 1")) st.roundA1 = roundIdOf(st.callA, 1);
    if (s.label.startsWith("B: openRound 2")) st.roundA2 = roundIdOf(st.callA, 2);
    if (s.label.startsWith("B3c: openRound 3")) st.roundA3 = roundIdOf(st.callA, 3);
    if (s.label.startsWith("D: openRound 4")) st.roundA4 = roundIdOf(st.callA, 4);
    if (s.label.startsWith("C: openRound 1")) st.roundC1 = roundIdOf(st.callC, 1);
    if (s.label.startsWith("R2: openRound 5")) st.roundA5 = roundIdOf(st.callA, 5);
  }
  st.batches += 1;
  const file = path.join(OUT, `batch-${st.batches}.json`);
  fs.writeFileSync(file, JSON.stringify({ batch: st.batches, nextAfter: i, waitUntil, txs: batch, reads }, null, 2));
  st.pendingBatch = { file, nextAfter: i, indices: batch.map((b) => b.index), readIndices: reads.map((r) => r.index), waitUntil, planTime: ctx.t0 };
  saveState(stateFile, st);
  console.log(`batch ${st.batches}: ${batch.length} transactions, ${reads.length} reads (steps ${st.next}..${i - 1}); ${list.length - i} steps remain${waitUntil ? `; then wait until ${new Date(waitUntil * 1000).toISOString()}` : ""}`);
  for (const b of batch) console.log(`  ${b.index}  ${b.label}  (nonce ${b.nonce}, limit ${b.gasLimit})${b.predictedAddress ? "  -> " + b.predictedAddress : ""}`);
}

async function relayIngest() {
  const stateFile = opt("state"); const st = loadState(stateFile);
  const keys = loadKeys(opt("keys"));
  const ctx = JSON.parse(fs.readFileSync(opt("env"), "utf8"));
  const pending = st.pendingBatch; if (!pending) throw new Error("no pending batch");
  if (pending.planTime) ctx.t0 = pending.planTime; // same windows as the batch was signed with
  const list = steps(ctx, st, keys);
  const result = JSON.parse(fs.readFileSync(opt("receipts"), "utf8"));
  const receipts = result.receipts || result;
  if (receipts.length !== pending.indices.length) console.warn(`warning: ${receipts.length} receipts for ${pending.indices.length} transactions`);
  for (let k = 0; k < receipts.length; k++) {
    const r = receipts[k]; const s = list[pending.indices[k]];
    if (s.read) { if (r.error) throw new Error(`read failed: ${s.label}: ${r.error}`); s.after(r.result, st); st.steps.push({ label: s.label, read: true, block: r.block, result: st.reads[s.label] }); console.log(`  read ${s.label} -> ${JSON.stringify(st.reads[s.label], (kk, v) => typeof v === "bigint" ? v.toString() : v)}`); continue; }
    const hash = r.transactionHash || r.hash;
    if (s.expectRevert) {
      const reason = reasonOf(r.revertData) || r.revertReason || "";
      if (Number(r.status) !== 0) { st.failed = { step: s.label, hash }; saveState(stateFile, st); throw new Error(`expected a revert, got success: ${s.label}`); }
      if (!reason.includes(s.expectRevert)) { st.failed = { step: s.label, hash, reason }; saveState(stateFile, st); throw new Error(`expected revert "${s.expectRevert}", got "${reason}": ${s.label}`); }
      st.steps.push({ label: s.label, from: s.from, hash, gasUsed: BigInt(r.gasUsed).toString(), block: Number(r.blockNumber), reverted: true, reason: s.expectRevert }); continue;
    }
    if (Number(r.status) !== 1) { st.failed = { step: s.label, hash, reason: reasonOf(r.revertData) }; saveState(stateFile, st); throw new Error(`step failed: ${s.label} (${hash}) ${reasonOf(r.revertData)}`); }
    const norm = { hash, status: 1, contractAddress: r.contractAddress ? ethers.getAddress(r.contractAddress) : null, gasUsed: BigInt(r.gasUsed), blockNumber: Number(r.blockNumber), timestamp: Number(r.blockTimestamp || 0), logs: r.logs || [] };
    if (s.after) s.after(norm, st);
    st.steps.push({ label: s.label, from: s.from, hash, gasUsed: norm.gasUsed.toString(), block: norm.blockNumber, contractAddress: norm.contractAddress || undefined });
  }
  const reads = result.reads || [];
  for (let k = 0; k < reads.length; k++) { const s = list[pending.readIndices[k]]; s.after(reads[k].result, st); st.steps.push({ label: s.label, read: true, block: reads[k].block, result: st.reads[s.label] }); }
  st.next = pending.nextAfter; delete st.pendingBatch;
  saveState(stateFile, st);
  console.log(`ingested ${receipts.length} receipts and ${reads.length} reads; next step ${st.next} of ${list.length}`);
  for (const rd of reads) console.log(`  read ${list[pending.readIndices[reads.indexOf(rd)]].label} -> ${JSON.stringify(st.reads[list[pending.readIndices[reads.indexOf(rd)]].label], (k, v) => typeof v === "bigint" ? v.toString() : v)}`);
}

(async () => {
  if (mode === "direct") await runDirect();
  else if (mode === "relay" && sub === "plan") await relayPlan();
  else if (mode === "relay" && sub === "ingest") await relayIngest();
  else { console.error("usage: run.js direct --rpc URL --keys FILE [--env FILE] [--fixtures] | relay plan|ingest --state FILE --keys FILE --env FILE [--gasref FILE] [--receipts FILE]"); process.exit(2); }
})().catch((e) => { console.error(e); process.exit(1); });
