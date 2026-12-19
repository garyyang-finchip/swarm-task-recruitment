#!/usr/bin/env node
// Generates the test vectors under assets/erc-8536/vectors from an independent (ethers) implementation
// of the hashing rules, so that the Solidity side can be checked against them (test/STRVectors.t.sol).
"use strict";
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const OUT = path.join(__dirname, "..", "assets", "erc-8536", "vectors");
fs.mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- interface ids
function selector(sig) { return ethers.id(sig).slice(0, 10); }
function interfaceId(sigs) {
  let x = 0n;
  for (const s of sigs) x ^= BigInt(selector(s));
  return "0x" + x.toString(16).padStart(8, "0");
}
const TASKREF = "(uint256,address,uint256,uint64,bytes32)";
const QUOTA = "(bytes32,uint32,uint32)";
const CALLINPUT = `(${TASKREF},address,uint8,bytes32,address,bytes32,bytes32,${QUOTA}[],string)`;
const ROUNDINPUT = `(bytes32,bytes32,uint8,uint8,address,address,address,address,uint64,uint64,uint64,uint32,${QUOTA}[])`;
const ASSENTINPUT = "(bytes32,bytes32,bytes32,bytes32,bytes32,uint256,bytes32,uint16,uint64,bool,bytes32,uint256,bytes)";
const PLACING = "(bytes32,bytes32,bytes32,address,bytes32,uint32,address,bytes32,uint256,bytes)";
const registrySigs = [
  `mandateIdOf(${TASKREF},address,address,bytes32)`, `registerMandate(${TASKREF},address,address,bytes32,uint64)`,
  "revokeMandate(bytes32)", "getMandate(bytes32)",
  `openCall(${CALLINPUT})`, "retireCall(bytes32)", "getCall(bytes32)", "requirementOf(bytes32)", "coverageMet(bytes32)",
  `openRound(bytes32,${ROUNDINPUT})`, "closeIntake(bytes32)", "closeSelection(bytes32)", "closeRound(bytes32)",
  "getRound(bytes32)", "roleQuotasOf(bytes32)", "placementsOf(bytes32)", "deliveredOf(bytes32)", "deliveredInRole(bytes32,bytes32)",
  "placementIdOf(bytes32,address)", `assent(${ASSENTINPUT})`, `assentBySig(${ASSENTINPUT},address,uint256,bytes)`,
  `assentDigest(${ASSENTINPUT},address,uint256)`, "nonces(address)", "poolOf(bytes32)", "rescreen(bytes32)", "withdraw(bytes32)", "expire(bytes32)",
  "select(bytes32,bytes32[],uint8[],bytes32)", "selectByModule(bytes32)",
  "deliver(bytes32)", "deliverGroup(bytes32[])", "deliverSubstitute(bytes32,bytes32)",
  "getPlacement(bytes32)", "charterSigOf(bytes32)", "authorizedFor(bytes32,bytes32,bytes32[])", "seatHeld(bytes32)",
  "offerTerms(bytes32,uint32,bytes32,bytes32)", "reaffirm(bytes32,uint32,bytes32,bytes32)", "termsOfferOf(bytes32)", "reportLapse(bytes32,bytes32,bytes32)", "cureLapse(bytes32,bytes32)", "lapseStanding(bytes32)",
  "clock()", "CLOCK_MODE()",
];
const ids = {
  IRecruitmentRegistry: interfaceId(registrySigs),
  IPlacementSink: interfaceId([`place(${PLACING})`, `substitute(${PLACING})`, "seatHeld(bytes32,address,bytes32,uint256)",
    "acceptanceCurrent(bytes32,address)", "rosterGone(bytes32)", "supportsInterface(bytes4)"]),
  IObligationSource: interfaceId([`status(${TASKREF})`, `publisherOf(${TASKREF})`, "supportsInterface(bytes4)"]),
  IScreeningModule: interfaceId(["screen(bytes32,bytes32,address,bytes32)", "supportsInterface(bytes4)"]),
  ISelectionModule: interfaceId(["snapshot(bytes32,bytes32[])", "rank(bytes32,bytes32[])", "supportsInterface(bytes4)"]),
  IBondModule: interfaceId(["lock(bytes32,address,bytes32)", "release(bytes32)", "lockedOf(bytes32)", "supportsInterface(bytes4)"]),
};
fs.writeFileSync(path.join(OUT, "interface-ids.json"), JSON.stringify(ids, null, 2) + "\n");

// ---------------------------------------------------------------- EIP-712 assent digest
const chainId = 31337, registry = "0x000000000000000000000000000000000000abcd";
const domain = { name: "STR", version: "1", chainId, verifyingContract: registry };
const types = { Assent: [
  { name: "roundId", type: "bytes32" }, { name: "account", type: "address" }, { name: "roleId", type: "bytes32" },
  { name: "termsHash", type: "bytes32" }, { name: "dataHash", type: "bytes32" }, { name: "actionRoot", type: "bytes32" },
  { name: "bid", type: "uint256" }, { name: "groupId", type: "bytes32" }, { name: "groupSize", type: "uint16" },
  { name: "expiresAt", type: "uint64" }, { name: "revocable", type: "bool" }, { name: "charterHash", type: "bytes32" },
  { name: "charterDeadline", type: "uint256" }, { name: "charterSig", type: "bytes" },
  { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" } ] };
const account = "0x00000000000000000000000000000000000000a1";
const value = {
  roundId: ethers.id("round-1"), account, roleId: ethers.id("sai.role.worker"), termsHash: ethers.id("terms v1"),
  dataHash: ethers.id("application"), actionRoot: ethers.id("review:internal"), bid: 3n, groupId: ethers.ZeroHash,
  groupSize: 0, expiresAt: 1800432000n, revocable: true, charterHash: ethers.id("charter v1"),
  // a carried charter acceptance: any byte string is bound, hashed as EIP-712 prescribes for `bytes`
  charterDeadline: 1802592000n, charterSig: ethers.concat([ethers.id("charter sig r"), ethers.id("charter sig s"), "0x1b"]),
  nonce: 0n, deadline: 1800003600n,
};
const digest = ethers.TypedDataEncoder.hash(domain, types, value);
fs.writeFileSync(path.join(OUT, "assent-digest.json"), JSON.stringify({
  domain: { ...domain }, typeString: ethers.TypedDataEncoder.from(types).encodeType("Assent"),
  value: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, typeof v === "bigint" ? v.toString() : v])), digest,
}, (k, v) => typeof v === "bigint" ? v.toString() : v, 2) + "\n");

// ---------------------------------------------------------------- action root (sorted-pair Merkle)
const leaf = (s) => ethers.keccak256(ethers.solidityPacked(["bytes32"], [ethers.id(s)]));
const pair = (a, b) => (BigInt(a) <= BigInt(b)) ? ethers.keccak256(ethers.concat([a, b])) : ethers.keccak256(ethers.concat([b, a]));
const refs = ["review:internal", "data:read-raw", "publish:signoff"];
const l = refs.map(leaf);
const root3 = pair(pair(l[0], l[1]), l[2]);
fs.writeFileSync(path.join(OUT, "action-root.json"), JSON.stringify({
  note: "leaf = keccak256(abi.encodePacked(actionRef)); node = keccak256(sorted(a, b)); a single action's root is its leaf",
  refs, actionRefs: refs.map((r) => ethers.id(r)), leaves: l,
  root2: pair(l[0], l[1]), proofFor0In2: [l[1]],
  root3, proofFor2In3: [pair(l[0], l[1])], proofFor0In3: [l[1], l[2]],
}, null, 2) + "\n");

console.log("vectors written:", Object.keys(ids).map((k) => `${k}=${ids[k]}`).join(" "), "digest", digest);
