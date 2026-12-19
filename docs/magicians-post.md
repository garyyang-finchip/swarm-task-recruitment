# Ethereum Magicians post — draft

Category: ERCs. Title at posting: **[Draft ERC] Swarm Task Recruitment — calls, rounds, assents and placement receipts that bind a task version to the seats of a swarm**; retitled **ERC-8536: Swarm Task Recruitment** after the number assignment.

Posted 2026-12-05 as Ethereum Magicians topic 30609 (`https://ethereum-magicians.org/t/erc-8536-swarm-task-recruitment/30609`), which is the ERC's `discussions-to`. The text below is the first post as of revision 3 (2026-12-19), with the pull request link and the draft-text link to the renamed file; only the section *Reference implementation and evidence* changed from revision 1.

---

## Summary

A task-tender standard says what is demanded, how it is judged and how it pays. A swarm standard says who is in a group, what the group is for, which seats exist and who may change that. Between the two lies a market both leave open on purpose: ERC-8414 keeps bidding, awards and team splits out of its interface; ERC-8447 reserves matchmaking, bonds and penalties, and internal market primitives as extension points. Today that market is improvised per platform, and the facts it produces are not verifiable from the chain.

This proposal fixes the minimum that makes one fact verifiable for any seat: *for which task version, under whose mandate, which account accepted which terms, who selected it under which rule, where the seat is, and which actions the standing terms still cover after the task, the roster or the terms have changed.* That fact is the **placement receipt**; the records around it — mandate, call, round, assent, selection, delivery — exist to make it checkable. Screening, ranking, bonds and the content of a response duty vary by task and are modules and documents committed by hash.

Draft text: https://github.com/garyyang-finchip/swarm-task-recruitment/blob/main/ERCS/erc-8536.md
Reference implementation, schemas, vectors, tests and the Sepolia record: https://github.com/garyyang-finchip/swarm-task-recruitment
ethereum/ERCs pull request: https://github.com/ethereum/ERCs/pull/2305

## What the ERC fixes

- **Three layers.** A **call** keeps the continuous identity of a recruitment (recruiter, mandate, task reference with version and content hash, target roster). A **round** fixes one version of the rules — policy and terms hashes, intake `BATCH` or `ROLLING`, selector by address or by module, screen, bond, observer, windows, phase, role quotas — and ends with its own outcome (`FILLED / PARTIAL / UNFILLED / CANCELLED`). A **placement** is one candidate's path through one round: assent, selection, delivery. Coverage is computed from the roster as it stands, never stored.
- **A mandate is a registration, not a claim.** In the reference profile the task's update authority (ERC-8414) registers who may recruit in the task's name, bound to the task version; a self-declared mandate is refused, a DELEGATED call without a held mandate is refused, and an independent organizer needs no mandate to recruit for its own team. Two calls on one task are the normal case.
- **Delivery re-checks everything and is permissionless.** Expiry, round state, the task's live version, hash and cancellation, quotas — all checked at delivery against records, not against the caller; then the sink must read the seat back as `ACTIVE`. An expired offer cannot be rescued by acting on the swarm directly. A frozen task is recruitable; a cancelled task blocks deliveries and lets anyone retire the call.
- **The receipt answers per action.** Every assent carries a Merkle `actionRoot`; `authorizedFor(placementId, actionRef, proof)` returns `(authorized, termsVersion, charterCurrent)`. Non-reaffirmation changes nothing (ERC-8447 §9.1 inherited); the kernel line added here is that *a new action needs a covering authorization*. A reviewer who declines to sign a public report keeps the seat and has no authorization to sign; a colleague who `reaffirm`s has one at the next terms version.
- **Substitution and backfill are different paths.** A standing lapse — reported and curable only by the observer the round named, standing only after the cure window — is the sole precondition of `deliverSubstitute`, which replaces a seated member in one transaction (ERC-8447 `substitute` + `joinBySig`, allowed in a `CLOSED` phase). A member who left leaves a vacancy, filled only by ordinary admission in a fresh round.
- **Incumbents are a delivery kind.** A seated member taking on new work gets a receipt of kind `INCUMBENT`: same seat epoch, no admission, new action set; coverage counts seats, not receipts.
- **Group conditions are atomic.** `CONDITIONAL` placements of a group are delivered together or not at all, and every member must be newly seated.
- **The frozen pool exists only for batch intake.** `poolRoot` over the assent list at `closeIntake`; a selection module ranks it deterministically (the example ranks lowest bid first, ties by assent order); rolling rounds freeze nobody's application.
- **The kernel holds no value and opens no seat.** Bonds live in a bond module with its own breach kinds and objection window; seats are opened by a placement sink — in the reference profile an adapter holding the swarm's `ADMIT` authority, authorized **per call, per phase, per role** by the swarm's `AMEND` authority.

`requires: 165, 712, 1271, 6372, 8414, 8447`. ERC-8436 (collective decisions), ERC-8419 (agent credentials) and ERC-8434 (agent identity) are used in profiles and tests, not required.

## Reference implementation and evidence

Revision 3 (reference v0.3.0): terms after delivery change only by offer and acceptance — the call's recruiter offers new terms against the receipt's current terms version, the account accepts exactly that offer, and each version names the one it replaced; a selection module commits to its ranking inputs when the pool freezes, ranks the frozen pool, and the registry records the inputs root and the hash of the order applied (see the reply to #4 and #5). Revision 2 (reference v0.2.0): only the placement's own account can deposit for a placement and a reclaim clears the deposit record, and the EIP-712 `Assent` type covers every field of the assent input, the carried charter deadline and signature included.

Non-upgradeable registry (22,273 B runtime) with one external logic library, a swarm-registry sink adapter, a task-tender source, a selection module, a screening module and a native bond module. 42 Foundry tests covering the four end-to-end cases — native path with batch selection and expiry, supervision and replacement, objective change through an ERC-8436 council, incumbent — run against the vendored ERC-8447 registry, ERC-8414 kernel and ERC-8436 registries, with kernel tests that include the revision-2 and revision-3 refusals. Interface identifiers, the EIP-712 assent digest and the action-root vectors are re-derived with an independent coder.

Revision 3 deployed on Sepolia on 2026-12-19 against the **live** ERC-8447 registry (`0x2C1065a0a892619c1c4288abaf319326C303a1bc`), the live ERC-8436 registry and the live ERC-8414 task token; all four cases executed with the expected refusals, Case C now with the coordinator's offer and Q's acceptance, and Case A's selection recomputed from the frozen pool alone (inputs root and rank root both match the round's record). Segment R2 repeats the revision-2 refusals; segment R3 executes the two revision-3 refusals: a reaffirmation nobody offered (`STR_NoTermsOffer`) and an offer against a replaced terms version (`STR_StaleTermsVersion`). Recruitment registry: `0x78c96BD77944a10a2E964AC7B9D977D0d6070d99`; sink adapter: `0x7Ef5687997Bdb7a52FC337C119C51064D7b8BFd2`; selection module: `0x757D6DaaB993A187026033bd2cC711765cf71950`; bond module: `0x6Ba5538944Eea6a63e0A50599163CAA00bAa1ff8`. The record with every transaction, read and gas ratio under the Glamsterdam fork: `docs/sepolia-evidence.md` (revision 2: `docs/sepolia-evidence-r2.md`; revision 1: `docs/sepolia-evidence-r1.md`).

## Questions for the thread

1. **Mandate source.** The reference profile binds mandates to ERC-8414's `updateAuthorityOf`. Task standards that separate the publisher from the update authority would need `IObligationSource.publisherOf` to answer differently; is a separate hook warranted, or is "whoever may republish may mandate" the right rule?
2. **Receipt granularity.** `authorizedFor` answers per action reference with a Merkle proof over the assent's action set. Would reviewers prefer the action set to be enumerable on-chain (a list rather than a root), at the cost of storage, for indexers that want to show "what may this seat do" without the proof?
3. **Waitlist expiry.** A `WAITLISTED` selection inherits the assent's expiry. Should a round be able to set a shorter standby window of its own?
4. **Asynchronous screening.** `DEFERRED` screening is re-screened by anyone until it settles. Is the pattern ERC-8447 revision 2.3 fixed for eligibility modules (revert only within windows fixed in advance; decided evidence never turns back into a revert) the right one to adopt here as well?
