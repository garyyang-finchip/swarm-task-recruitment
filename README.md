# ERC-8536: Swarm Task Recruitment (STR)

> Calls, rounds, assents, selections and placement receipts that bind a task version to the seats of a swarm — the recruitment layer between a task standard (ERC-8414) and a swarm standard (ERC-8447).

**Status:** reference v0.3.0 (2026-12-19), revision 3 of the draft (see *Revisions* below). Filed as ethereum/ERCs#2305 from branch `add-erc-swarm-task-recruitment`; number **ERC-8536** assigned by the editors on 2026-12-05. Discussion: Ethereum Magicians topic 30609 (`ERC-8536: Swarm Task Recruitment`). Revision 3 deployed on Sepolia on 2026-12-19 with all four end-to-end cases, the revision-2 refusals and the revision-3 refusals executed against the **live** ERC-8447 swarm registry (`0x2C1065a0a892619c1c4288abaf319326C303a1bc`), the live ERC-8436 registry and the live ERC-8414 task token (`docs/sepolia-evidence.md`; recruitment registry `0x78c96BD77944a10a2E964AC7B9D977D0d6070d99`). The package: the full ERC text, the reference registry and its library, the swarm-registry sink adapter, the task-tender source, three module examples, five schemas, deterministic vectors and a Foundry suite of 42 tests run against the vendored ERC-8447, ERC-8414 and ERC-8436 reference contracts.

## What it is

One verifiable record per seat — the **placement receipt** — and the minimum around it that makes the record checkable:

- A **mandate** is registered on-chain by the task's publisher (the ERC-8414 update authority) and bound to the task version. A self-declared mandate is refused; an independent organizer needs none to recruit for its own team; two calls on one task are the normal case.
- A **call** keeps the continuous identity of a recruitment: recruiter, mandate (`NONE` / `DELEGATED`), task reference (`chainId`, `target`, `id`, `version`, `taskHash`), target roster (swarm and sink).
- A **round** fixes one version of the rules — policy hash, terms hash, intake `BATCH` or `ROLLING`, selector by `ADDRESS` or `MODULE`, screen, bond, observer, windows, phase, role quotas — and ends with its own outcome (`FILLED / PARTIAL / UNFILLED / CANCELLED`). One live round per call.
- An **assent** is a candidate's signed acceptance of one round's terms (EIP-712 domain `STR`/`1`, or ERC-1271), with the Merkle `actionRoot` of the actions it authorizes, a bid, an optional group condition, an expiry, and a counter-signed ERC-8447 join digest.
- A **selection** is the recorded choice of the party the round named (`RECOMMENDED / WAITLISTED / CONDITIONAL / DELIVERABLE`); for `BATCH` intake it is computed over a frozen pool (`poolRoot`).
- **Delivery** re-checks everything — expiry, round state, the task's live version, hash and cancellation, quotas — and asks the sink to open the seat, which must read back `ACTIVE`. The receipt records kind (`SEATED` / `INCUMBENT`), method (`ADMIT` / `SUBSTITUTE` / `INCUMBENT`), seat epoch, phase, terms version, predecessor and successor.
- `authorizedFor(placementId, actionRef, proof)` answers `(authorized, termsVersion, charterCurrent)` for any action. Non-reaffirmation changes nothing (ERC-8447 §9.1); a new action needs a covering authorization; `reaffirm` bumps the terms version.
- A **response duty** is observed, not inferred: the round's observer reports and cures lapses; a standing lapse is the only precondition of `deliverSubstitute`, which replaces a seated member in one transaction. A member who left leaves a vacancy that only ordinary admission fills.
- The kernel holds no value and opens no seat. Bonds live in a bond module; seats are opened by a placement sink authorized per call, per phase and per role.

## Repository

```
ERCS/erc-8536.md                  the proposal (eipw 0 structural findings under the ERCs config)
assets/erc-8536/contracts/         STRTypes, STRErrors, RecruitmentRegistry + libraries/ (PlacementLib, STRStore, SignatureChecker),
                                  interfaces/ (IRecruitmentRegistry, IPlacementSink, IModules), adapters/ (SwarmPlacementAdapter,
                                  TaskTenderSource), modules/ (AscendingBidSelection, ListScreen, NativeBondModule), vendored/ (kernel subsets)
assets/erc-8536/schemas/           call-document, round-terms, application, placement-receipt, task-manifest-recruitment (x-recruitment)
assets/erc-8536/vectors/           interface-ids, assent-digest, action-root (tools/vectors.js, ethers v6)
test/                             Foundry suite (42 tests); test/fixtures/ vendors the ERC-8447 registry, the ERC-8414 kernel and the ERC-8436 registries
tools/vectors.js                  regenerates the vectors with an independent ABI coder
tools/sepolia/                    run.js (deployment and evidence run, direct or relayed), rehearse.sh, evidence.js, packs.js, relay helpers
deployments/                      sepolia-r3.json and sepolia-r3/ (revision 3: receipts, signed batches, case packs, final state); sepolia-r2.* (revision 2); sepolia.json and sepolia/ (revision 1)
scripts/make-filing-package.py    builds and lints the ethereum/ERCs submission package (ERCS/erc-N.md + assets/erc-N/)
docs/                             design memo, Magicians post draft, Sepolia evidence
```

## Build and test

```bash
forge build --sizes                             # solc 0.8.24, via-IR, optimizer runs = 1; lib/forge-std is vendored
forge test                                      # 42 tests
npm install && node tools/vectors.js            # regenerate assets/erc-8536/vectors (ethers 6.13.4)
python3 scripts/make-filing-package.py --allow-tbd   # dry run of the filing package and lints
tools/sepolia/rehearse.sh                       # the full evidence run on a local anvil chain
```

Runtime sizes under the pinned toolchain: `RecruitmentRegistry` 22,273 B; `PlacementLib` 10,320 B; `SwarmPlacementAdapter` 6,003 B; `TaskTenderSource` 1,011 B; `AscendingBidSelection` 1,860 B; `NativeBondModule` 2,897 B; `ListScreen` 841 B. The registry delegates selection and delivery to the external library; Foundry links it at deployment.

ERC-165 identifiers: `IRecruitmentRegistry` `0x3d678a22`, `IPlacementSink` `0x6840a6e6`, `IObligationSource` `0xd2c2a149`, `IScreeningModule` `0x02a549eb`, `ISelectionModule` `0x0ab56643`, `IBondModule` `0xfd390f1e`.

## Identifiers

| Kind | Form |
|---|---|
| call | `keccak256(abi.encode(chainId, registry, callNonce))` |
| round | `keccak256(abi.encode(callId, roundIndex))` |
| placement | `keccak256(abi.encode(roundId, account))` |
| action reference | `keccak256(<action label>)`, e.g. `review:internal`, `data:read-raw`, `publish:signoff` (conventions, not a registry) |
| action root | Merkle root over sorted-pair `keccak256` of leaves `keccak256(abi.encodePacked(actionRef))` |
| pool root | `keccak256(abi.encodePacked(placementIds))` in assent order at `closeIntake` |
| inputs root | the selection module's commitment to its ranking inputs, returned by `snapshot` at `closeIntake`; `AscendingBidSelection`: `keccak256(abi.encodePacked(bids))` in frozen-pool order |
| rank root | `keccak256(abi.encodePacked(order))` over the order the module returned, recorded by `selectByModule` |
| module rule reference | `keccak256(abi.encode(module, poolRoot, inputsRoot))` |
| assent digest | EIP-712, domain `STR` version `1`, type `Assent(roundId,account,roleId,termsHash,dataHash,actionRoot,bid,groupId,groupSize,expiresAt,revocable,charterHash,charterDeadline,charterSig,nonce,deadline)`; `charterSig` is `bytes`, encoded as its keccak256 |

## Sepolia

`deployments/sepolia-r3.json` and `docs/sepolia-evidence.md` record the revision-3 deployment, the four cases, segment R2 and segment R3 (150 steps: 99 transactions and 49 reads; one ballot of Case C reverted after the broadcasting machine went offline past the council's ballot window, and the evidence records the incident and the recovery) with every transaction hash, block, gas and the ratio to the local rehearsal; the signed batches, receipts, swarm packs and final state are under `deployments/sepolia-r3/`. Revision 3 contracts: `RecruitmentRegistry` `0x78c96BD77944a10a2E964AC7B9D977D0d6070d99` (linked to `PlacementLib` `0x4940E615d74758c921757b1622D09043924629Af`), `SwarmPlacementAdapter` `0x7Ef5687997Bdb7a52FC337C119C51064D7b8BFd2`, `TaskTenderSource` `0x7C154e5cD6d8a75F05f1CBEBC431B8Ee19b0EA87`, `AscendingBidSelection` `0x757D6DaaB993A187026033bd2cC711765cf71950`, `NativeBondModule` `0x6Ba5538944Eea6a63e0A50599163CAA00bAa1ff8`, council `SwarmDecisionAdapter` `0x7e153FCEDcCa31a4C4BBc66098007E8f24fd1Eb0`. Case A reads the frozen pool back and recomputes the module's inputs commitment and order from the chain alone; both match the round's record. The revision-2 run (registry `0x51592Eba5fdb535B50DaBd59Ff9FD957c9FF8292`) stays recorded in `deployments/sepolia-r2.json`, `deployments/sepolia-r2/` and `docs/sepolia-evidence-r2.md`, the revision-1 run (registry `0x4CE863b29b5ff467BE3A2008774c275d711A5604`) in `deployments/sepolia.json`, `deployments/sepolia/` and `docs/sepolia-evidence-r1.md`. Schemas are published under `https://finchtech.ai/schemas/str/`.

## Revisions

- **Revision 3 (v0.3.0, 2026-12-19).** Terms after delivery change only by offer and acceptance: the call's recruiter offers new terms and an action root against the receipt's current terms version (`offerTerms`), the account accepts exactly what is on offer against the same version (`reaffirm`), the new version replaces only the version it names and the offer is spent; a member can no longer write itself an action root (Section 8). A ranking module commits to its inputs when the pool freezes (`ISelectionModule.snapshot`, called once by `closeIntake`), ranks the frozen pool rather than the live one, and the registry records the inputs root and the hash of the order it applied (`rankRoot`); the module rule reference covers the inputs root (Section 7). `IRecruitmentRegistry` is now `0x3d678a22` and `ISelectionModule` `0x0ab56643`; the other four identifiers and the assent digest are unchanged. Nine tests bring the suite to 42, among them the three scenarios of the reaffirmation finding. The Sepolia run was repeated on the revised contracts, with a segment R3 that executes the two new refusals on chain.
- **Revision 2 (v0.2.0, 2026-12-08).** `NativeBondModule.deposit` takes the round and derives the placement id from it and the caller, so a deposit can only be made by the placement's own account, and `reclaim` clears the depositor record; the ERC now requires both of any bond module (Section 10). The EIP-712 `Assent` type covers every field of the assent input, `charterDeadline` and `charterSig` (as `bytes`, hashed) included, so a relayed `assentBySig` cannot carry substituted charter data (Sections 6 and 12); the assent-digest vector is recomputed and the six ERC-165 identifiers are unchanged. Two negative tests, `test_depositByThirdPartyRefused` and `test_assentBySigWithWrongCharterSigRefused`, bring the suite to 33. The Sepolia run was repeated on the revised contracts, with a segment that executes both refusals on chain.
- **Revision 1 (v0.1.0, 2026-12-05).** First filing; its Sepolia run is kept as `deployments/sepolia.json`, `deployments/sepolia/` and `docs/sepolia-evidence-r1.md`.

## Acknowledgements

Findings reported on the Ethereum Magicians thread (topic 30609) shaped two revisions:

- **Zealynx** — revision 2: a griefing path in the reference bond module, where a third party's preemptive deposit left a depositor record that survived `reclaim`, and assent signatures that did not cover the carried charter fields.
- **ted0x** — revision 3: `reaffirm` let a member replace its own terms and action root unilaterally, so `authorizedFor` could answer yes for actions nobody granted; the three scenarios ted0x wrote for it (a worker adding publication, a reviewer adding publication, a version with no base) are carried in `test/STRReaffirm.t.sol`, the first two now as refusals and the third as a version chain.
- **Revinand** — revision 3: a selection module ranking on live state made the order depend on when `selectByModule` was called and left nothing to recompute it against.

## License

CC0-1.0 — see `LICENSE.md`.
