# ERC-8536: Swarm Task Recruitment (STR)

> Calls, rounds, assents, selections and placement receipts that bind a task version to the seats of a swarm — the recruitment layer between a task standard (ERC-8414) and a swarm standard (ERC-8447).

**Status:** reference v0.2.0 (2026-12-08), revision 2 of the draft (see *Revisions* below). Filed as ethereum/ERCs#2305 from branch `add-erc-swarm-task-recruitment`; number **ERC-8536** assigned by the editors on 2026-12-05. Discussion: Ethereum Magicians topic 30609 (`ERC-8536: Swarm Task Recruitment`). Revision 2 deployed on Sepolia on 2026-12-08 with all four end-to-end cases and the two revision-2 refusals executed against the **live** ERC-8447 swarm registry (`0x2C1065a0a892619c1c4288abaf319326C303a1bc`), the live ERC-8436 registry and the live ERC-8414 task token (`docs/sepolia-evidence.md`; recruitment registry `0x51592Eba5fdb535B50DaBd59Ff9FD957c9FF8292`). The package: the full ERC text, the reference registry and its library, the swarm-registry sink adapter, the task-tender source, three module examples, five schemas, deterministic vectors and a Foundry suite of 33 tests run against the vendored ERC-8447, ERC-8414 and ERC-8436 reference contracts.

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
test/                             Foundry suite (33 tests); test/fixtures/ vendors the ERC-8447 registry, the ERC-8414 kernel and the ERC-8436 registries
tools/vectors.js                  regenerates the vectors with an independent ABI coder
tools/sepolia/                    run.js (deployment and evidence run, direct or relayed), rehearse.sh, evidence.js, packs.js, relay helpers
deployments/                      sepolia-r2.json and sepolia-r2/ (revision 2: receipts, signed batches, case packs, final state); sepolia.json and sepolia/ (revision 1)
scripts/make-filing-package.py    builds and lints the ethereum/ERCs submission package (ERCS/erc-N.md + assets/erc-N/)
docs/                             design memo, Magicians post draft, Sepolia evidence
```

## Build and test

```bash
forge build --sizes                             # solc 0.8.24, via-IR, optimizer runs = 1; lib/forge-std is vendored
forge test                                      # 33 tests
npm install && node tools/vectors.js            # regenerate assets/erc-8536/vectors (ethers 6.13.4)
python3 scripts/make-filing-package.py --allow-tbd   # dry run of the filing package and lints
tools/sepolia/rehearse.sh                       # the full evidence run on a local anvil chain
```

Runtime sizes under the pinned toolchain: `RecruitmentRegistry` 21,952 B; `PlacementLib` 8,545 B; `SwarmPlacementAdapter` 6,003 B; `TaskTenderSource` 1,011 B; `AscendingBidSelection` 1,503 B. The registry delegates selection and delivery to the external library; Foundry links it at deployment.

ERC-165 identifiers: `IRecruitmentRegistry` `0x79300075`, `IPlacementSink` `0x6840a6e6`, `IObligationSource` `0xd2c2a149`, `IScreeningModule` `0x02a549eb`, `ISelectionModule` `0x3372a1f4`, `IBondModule` `0xfd390f1e`.

## Identifiers

| Kind | Form |
|---|---|
| call | `keccak256(abi.encode(chainId, registry, callNonce))` |
| round | `keccak256(abi.encode(callId, roundIndex))` |
| placement | `keccak256(abi.encode(roundId, account))` |
| action reference | `keccak256(<action label>)`, e.g. `review:internal`, `data:read-raw`, `publish:signoff` (conventions, not a registry) |
| action root | Merkle root over sorted-pair `keccak256` of leaves `keccak256(abi.encodePacked(actionRef))` |
| pool root | `keccak256(abi.encodePacked(placementIds))` in assent order at `closeIntake` |
| assent digest | EIP-712, domain `STR` version `1`, type `Assent(roundId,account,roleId,termsHash,dataHash,actionRoot,bid,groupId,groupSize,expiresAt,revocable,charterHash,charterDeadline,charterSig,nonce,deadline)`; `charterSig` is `bytes`, encoded as its keccak256 |

## Sepolia

`deployments/sepolia-r2.json` and `docs/sepolia-evidence.md` record the revision-2 deployment, the four cases and segment R2 (135 steps: 92 transactions, 5 of them refusals the step list expected, 41 reads and 2 timed waits) with every transaction hash, block, gas and the ratio to the local rehearsal under the Glamsterdam state-creation repricing; the signed batches, receipts, swarm packs and final state are under `deployments/sepolia-r2/`. Revision 2 contracts: `RecruitmentRegistry` `0x51592Eba5fdb535B50DaBd59Ff9FD957c9FF8292` (linked to `PlacementLib` `0xDb7cf7d72dBAAf37051bd0Bd77f3c0429101ddDa`), `SwarmPlacementAdapter` `0x73ba056ED973FE086380b45ce6CdbA8f3Cc65aD0`, `TaskTenderSource` `0x0468884F369cD2392ee924af569e383907DcA2E3`, `AscendingBidSelection` `0x3b206701014A942248C7FB698FdA698F9fcb0E8e`, `NativeBondModule` `0x3C30c87D03487241CcC12384Af5f4E471fFa1477`. The revision-1 run (registry `0x4CE863b29b5ff467BE3A2008774c275d711A5604`) stays recorded in `deployments/sepolia.json`, `deployments/sepolia/` and `docs/sepolia-evidence-r1.md`. Schemas are published under `https://finchtech.ai/schemas/str/`.

## Revisions

- **Revision 2 (v0.2.0, 2026-12-08).** `NativeBondModule.deposit` takes the round and derives the placement id from it and the caller, so a deposit can only be made by the placement's own account, and `reclaim` clears the depositor record; the ERC now requires both of any bond module (Section 10). The EIP-712 `Assent` type covers every field of the assent input, `charterDeadline` and `charterSig` (as `bytes`, hashed) included, so a relayed `assentBySig` cannot carry substituted charter data (Sections 6 and 12); the assent-digest vector is recomputed and the six ERC-165 identifiers are unchanged. Two negative tests, `test_depositByThirdPartyRefused` and `test_assentBySigWithWrongCharterSigRefused`, bring the suite to 33. The Sepolia run was repeated on the revised contracts, with a segment that executes both refusals on chain.
- **Revision 1 (v0.1.0, 2026-12-05).** First filing; its Sepolia run is kept as `deployments/sepolia.json`, `deployments/sepolia/` and `docs/sepolia-evidence-r1.md`.

## Acknowledgements

The two fixes of revision 2 answer findings reported by Zealynx on the Ethereum Magicians thread (topic 30609): a griefing path in the reference bond module, where a third party's pre-emptive deposit left a depositor record that survived `reclaim`, and assent signatures that did not cover the carried charter fields.

## License

CC0-1.0 — see `LICENSE.md`.
