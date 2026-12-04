# Swarm Task Recruitment (STR)

> Calls, rounds, assents, selections and placement receipts that bind a task version to the seats of a swarm — the recruitment layer between a task standard (ERC-8414) and a swarm standard (ERC-8447).

**Status:** reference v0.1.0 (2026-12-05), revision 1 of the draft. Filed to ethereum/ERCs under the placeholder number 9999 from branch `add-erc-swarm-task-recruitment` (the pull request and the assigned number are recorded here once known); discussion at Ethereum Magicians topic 30609 (`[Draft ERC] Swarm Task Recruitment`). Deployed on Sepolia on 2026-12-04 with all four end-to-end cases executed against the **live** ERC-8447 swarm registry (`0x2C1065a0a892619c1c4288abaf319326C303a1bc`), the live ERC-8436 registry and the live ERC-8414 task token (`docs/sepolia-evidence.md`; recruitment registry `0x4CE863b29b5ff467BE3A2008774c275d711A5604`). The package: the full ERC text, the reference registry and its library, the swarm-registry sink adapter, the task-tender source, three module examples, five schemas, deterministic vectors and a Foundry suite of 31 tests run against the vendored ERC-8447, ERC-8414 and ERC-8436 reference contracts.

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
ERCS/erc-9999.md                  the proposal (placeholder number; eipw 0 structural findings under the ERCs config)
assets/erc-9999/contracts/         STRTypes, STRErrors, RecruitmentRegistry + libraries/ (PlacementLib, STRStore, SignatureChecker),
                                  interfaces/ (IRecruitmentRegistry, IPlacementSink, IModules), adapters/ (SwarmPlacementAdapter,
                                  TaskTenderSource), modules/ (AscendingBidSelection, ListScreen, NativeBondModule), vendored/ (kernel subsets)
assets/erc-9999/schemas/           call-document, round-terms, application, placement-receipt, task-manifest-recruitment (x-recruitment)
assets/erc-9999/vectors/           interface-ids, assent-digest, action-root (tools/vectors.js, ethers v6)
test/                             Foundry suite (31 tests); test/fixtures/ vendors the ERC-8447 registry, the ERC-8414 kernel and the ERC-8436 registries
tools/vectors.js                  regenerates the vectors with an independent ABI coder
tools/sepolia/                    run.js (deployment and evidence run, direct or relayed), rehearse.sh, evidence.js, packs.js
deployments/                      sepolia.json and sepolia/ (receipts, signed batches, case packs, final state)
scripts/make-filing-package.py    builds and lints the ethereum/ERCs submission package (ERCS/erc-N.md + assets/erc-N/)
docs/                             design memo, Magicians post draft, Sepolia evidence
```

## Build and test

```bash
forge build --sizes                             # solc 0.8.24, via-IR, optimizer runs = 1; lib/forge-std is vendored
forge test                                      # 31 tests
npm install && node tools/vectors.js            # regenerate assets/erc-9999/vectors (ethers 6.13.4)
python3 scripts/make-filing-package.py --allow-tbd   # dry run of the filing package and lints
tools/sepolia/rehearse.sh                       # the full evidence run on a local anvil chain
```

Runtime sizes under the pinned toolchain: `RecruitmentRegistry` 21,861 B; `PlacementLib` 8,545 B; `SwarmPlacementAdapter` 6,180 B; `TaskTenderSource` 1,011 B; `AscendingBidSelection` 1,503 B. The registry delegates selection and delivery to the external library; Foundry links it at deployment.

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
| assent digest | EIP-712, domain `STR` version `1`, type `Assent(roundId,account,roleId,termsHash,dataHash,actionRoot,bid,groupId,groupSize,expiresAt,revocable,charterHash,nonce,deadline)` |

## Sepolia

`deployments/sepolia.json` and `docs/sepolia-evidence.md` record the deployment and the four cases (116 steps: 81 transactions, 4 of them refusals the step list expected, 33 reads and 2 timed waits) with every transaction hash, block, gas and the ratio to the local rehearsal under the Glamsterdam state-creation repricing. Schemas are published under `https://finchtech.ai/schemas/str/`.

## License

CC0-1.0 — see `LICENSE.md`.
