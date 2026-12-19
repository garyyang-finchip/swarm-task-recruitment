# Design memo — ERC-8536 Swarm Task Recruitment (revision 3)

A record of the decisions behind the first package, in the order they were settled. The proposal text (`ERCS/erc-8536.md`) states the rules; this memo states why each rule took the form it did and what was rejected. Section numbers refer to the proposal.

## 1. The product is a receipt, not a market

The first draft of this work had a "recruitment status" per swarm and a procedure per recruitment style (open call, invitation, auction). The second review replaced both with one question that every counterparty, data service and auditor asks of a seat: *for which task version, under whose mandate, which account accepted which terms, who selected it under which rule, where is the seat, and which actions do the standing terms still cover today?* Everything the standard fixes is the minimum that makes the answer verifiable from the chain; everything that varies by task (screening, ranking, bonds, the content of a response duty) is a module or a document committed by hash.

Rejected: a status enum per swarm. It loses facts as soon as a round succeeds, a reviewer leaves and a backfill fails — three true statements that one enum cannot hold.

## 2. Three layers: call, round, placement

- A **call** keeps the continuous identity of a recruitment — who recruits, under which mandate, for which task version, into which roster. It is retired, never edited.
- A **round** fixes one version of the rules (policy hash, terms hash, intake, selector, screen, bond, observer, windows, phase, quotas) and ends with its own outcome (`FILLED / PARTIAL / UNFILLED / CANCELLED`). A call has at most one live round.
- A **placement** is one candidate's path through one round: assent, selection, delivery. The delivered placement is the receipt.

Coverage is computed from the roster as it stands, never stored: `coverageMet(callId)` reads the swarm's seats per role against the call's quotas.

## 3. Mandates are registrations by the publisher, bound to a task version

The first draft let a call declare itself "root". The advisor's ruling: a mandate that cannot be verified on-chain is a claim, and a claim is what the ERC exists to replace. The reference profile binds a mandate to the task's `updateAuthorityOf` (ERC-8414) and to the task version; the mandate expires with the version. A self-declared mandate is refused (`STR_NotPublisher`); a DELEGATED call without a held mandate is refused (`STR_MandateNotHeld`); a NONE call needs nothing, because an independent organizer recruits for its own team and reserves nothing on the task. Two calls on one task are the normal case (Sepolia evidence: `callA` DELEGATED and `callA2` NONE on token 56).

## 4. Delivery re-checks everything and is permissionless

Between selection and delivery the offer can expire, the task can be cancelled or republished, the round can close, the swarm can change phase. `deliver` checks all of it at the moment of delivery against records, not against the caller, and then requires the sink to read the seat back as `ACTIVE`. This is what lets the registry be a verifier rather than a party. Consequences the tests pin down: an expired offer cannot be rescued by `applyToJoin` on the swarm (the candidate stays `CANDIDATE`, no `PlacementDelivered`); a frozen task is recruitable (freeze is not a cancellation — an advisor correction to an earlier draft that retired calls on freeze); a cancelled task blocks new deliveries and lets a stranger retire the call.

## 5. The sink and per-call authorization

The adapter (`SwarmPlacementAdapter`) holds the swarm's `ADMIT` authority, but holding it is not permission to seat anyone into any swarm. The AMEND authority (or the initiator while FORMING) authorizes the sink **per call, per phase, per role** with `setCallAuthorization`; a rival's call bound to the same swarm is refused (`SPA_NotAuthorizedForCall`). The advisor's constraint that only `ADDRESS`-kind `ADMIT` may be transferred to the adapter is kept: a swarm whose admission is a role or a decision adapter is unaffected by this ERC.

## 6. Substitution and backfill are different paths

A member still seated can be replaced in its seat: ERC-8447's `substitute` plus `joinBySig` in one transaction, exempt from boundary and window checks, allowed in a `CLOSED` phase. A member who left leaves a vacancy that only admission rules can fill. `deliverSubstitute` therefore requires the predecessor to be seated (`SPA_PreviousNotSeated` otherwise) and a standing lapse to exist; a fresh round with `deliver` fills the vacancy (method `ADMIT`). Evidence: round 2 substitutes rv by rv2 (method `SUBSTITUTE`, `previous` = rv's receipt); round 3 backfills w3 after w2 left.

## 7. Response duty: observed, not inferred

ERC-8434's `lastSeen` and a credential's status are facts about an identity and a credential, not about whether a member answered the review request the task required. The round names the observer and the cure window; the observer records `reportLapse` and `cureLapse`; `lapseStanding` is true only after the window; the registry's only use of a standing lapse is to permit a substitution. A lapse by itself touches no seat.

## 8. Non-reaffirmation changes nothing

ERC-8447 §9.1 forbids suspending or exiting a member for not accepting an amendment. The kernel line added here: **a new action needs a covering authorization.** Every assent carries an `actionRoot` (Merkle root over action references); `authorizedFor(placementId, actionRef, proof)` answers `(authorized, termsVersion, charterCurrent)`; new terms after delivery are an agreement of both sides, and accepting them bumps `termsVersion` and refreshes `charterCurrent`. Case C on Sepolia: after the council's amendment, R's receipt answers `charterCurrent = false`, `publish:signoff` false, `review:internal` still true; the coordinator offers Q terms covering publication and Q accepts them at terms version 2.

### 8a. Terms after delivery need both sides (revision 3)

Revision 2 let the account call `reaffirm(placementId, termsHash, actionRoot)` alone, so a worker could add `publish:signoff` to its own receipt and `authorizedFor` would answer yes with nobody having granted it (ted0x, Magicians #4). At delivery both sides have agreed — the terms are the round's and the action root was selected with the assent — so a later change must be agreed too. Revision 3: the call's recruiter calls `offerTerms(placementId, baseVersion, termsHash, actionRoot)` while it still holds the mandate and the placement is delivered and current; the account calls `reaffirm` with the same four values; the registry checks both against the current `termsVersion`, writes version `base + 1` and deletes the offer. A zero `termsHash` withdraws an offer. The base version makes the history linear: an offer made against version 1 cannot be accepted after version 2 exists (`STR_StaleTermsVersion`), and `Reaffirmed` carries the base version and the replaced terms hash. Orders and payment for a paid seat stay outside: a recruiter contract can offer only the current terms of an order both parties signed.


## 9. The INCUMBENT receipt

A seated member taking on new work is a recruitment with a result and no admission. Recording it as a receipt of kind `INCUMBENT` (method `INCUMBENT`, same seat epoch) lets a client show "accepted in seat" without inventing an admission, and lets coverage count seats rather than receipts. Case D: c1's second receipt authorizes the new action set; worker seat counts are unchanged.

## 10. Group conditions are atomic and about new seats

"I join only if B is seated with me" is a condition on the transaction: `deliverGroup` delivers all `CONDITIONAL` placements of a group at once, and every member must be newly `SEATED`; a member seated earlier does not satisfy the condition (`STR_GroupNotNew`). The other reading — "seat me, I will wait for B" — is an unconditional assent with a pause in the terms.

## 11. The frozen pool exists only for BATCH intake

A ranking claims to cover all eligible applications, so it is computed over a set anyone can check: `poolRoot = keccak256(abi.encodePacked(poolIds))` at `closeIntake`; `AscendingBidSelection` ranks lowest bid first, ties by assent order, and `selectByModule` applies the quotas. ROLLING rounds freeze nobody's application.

### 11a. A ranking freezes its inputs with the pool (revision 3)

Revision 2 froze the ids but let the module rank on whatever it read at `selectByModule`, and it ranked the live pool, so an assent expiring between freeze and selection changed the input (Revinand, Magicians #5). Revision 3: `closeIntake` stores the frozen ids and, for a module round, calls `ISelectionModule.snapshot(roundId, pool)` once; the module fixes its inputs and returns `inputsRoot`. `selectByModule` ranks the frozen pool, refuses an order that is not a permutation of it (`STR_ModuleOrder`), records `rankRoot = keccak256(abi.encodePacked(order))`, passes over placements that expired or withdrew since the freeze without consuming quota, and sets `ruleRef = keccak256(abi.encode(module, poolRoot, inputsRoot))`. A verifier reads `poolOf` (the frozen ids), asks the module for its committed inputs, recomputes the order and compares it with `rankRoot`; a module that keeps reading live data is visible as a mismatch. Inputs a candidate can move (a balance, a purchasable reputation) should be fixed earlier than the freeze, for example as of the round's opening; the ERC says so in its security section.


## 12. Bonds and selection rules are outside the kernel

The registry holds no value. `IBondModule.lock/release/lockedOf` is called by the kernel, and the module is the authority on amounts, breach kinds and objection windows (`NativeBondModule` is the example). Selection by module must be recomputable; selection by address must be attributable to the party the round named.

Deposits are outside the interface, but how a module takes them matters to the kernel: placement ids are computable by anyone, so a module that keyed deposits by placement id and let any account open one would let a third party hold a placement's deposit record and make every later lock fail. Since revision 2 the ERC requires that only the placement's own account can deposit for it and that a reclaim leaves no record behind; `NativeBondModule.deposit(roundId)` derives the placement id from the round and the caller.

## 12a. A signed assent covers every field it carries

A relayed assent is a transaction anyone can submit first. Revision 1 signed the carried charter hash but not the charter deadline and signature stored beside it, so a front-runner could submit the same signature with substituted charter data, spend the account's nonce and leave an assent whose delivery could never complete. Since revision 2 the EIP-712 `Assent` type covers every field of `AssentInput`, `charterSig` as `bytes` (hashed, as EIP-712 prescribes for dynamic types); the rule the ERC states is the general one — a field the relayer can change must be a field the signer signed.

## 13. Toolchain and the Sepolia run

- solc 0.8.24, via-IR, optimizer runs 1; the registry delegates to `PlacementLib` to stay under EIP-170 (22,273 B runtime, library 10,320 B).
- Interface identifiers are verified with an independent ABI coder (`tools/vectors.js`), as are the EIP-712 assent digest and the action-root vectors.
- The evidence run (`tools/sepolia/run.js`) is the same step list as the rehearsal on a local node; on Sepolia it ran under the Glamsterdam fork, whose state-creation repricing (EIP-8037) multiplies deployment and fresh-storage gas by several times. Gas limits were set to twelve times the rehearsal usage; `docs/sepolia-evidence.md` records the ratio per transaction.
- The relay signs offline and broadcasts from a browser; windows are relative to each batch's plan time, so a slow relay cannot let an offer expire before it is recorded.

## 14. Open for the discussion thread

- Whether `IObligationSource` should expose a `publisherOf` distinct from the update authority for task standards that separate the two.
- Whether a `WAITLISTED` selection should carry an expiry of its own, independent of the assent's.
- A profile for screening modules that answer asynchronously (`DEFERRED` with a deadline), following the pattern ERC-8447 revision 2.3 fixed for eligibility modules.
