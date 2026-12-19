// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import "./STRBase.t.sol";

/// Case A — the native path: task tender -> recruitment -> swarm. A frozen task version with a
/// composition requirement in its package; a mandated call and an independent rival call on the
/// same task; assents with and without a carried charter signature; a RANKED frozen-pool selection;
/// three deliveries; coverage, roster and activation as three separate facts; and the negatives:
/// an expired offer that a direct charter acceptance cannot rescue, a group condition that an
/// already-seated member cannot satisfy, and a self-declared "publisher" that cannot open a
/// delegated call.
contract STRCaseA is STRBase {
    bytes32 swarmId;
    bytes32 mandateId;
    AscendingBidSelection ranked;

    function setUp() public override {
        super.setUp();
        ranked = new AscendingBidSelection(IRecruitmentRegistry(address(str)));
        // A1 — the publisher freezes the task version the recruitment is bound to; freezing fixes the
        // content, the tender stays fundable, submittable and settleable
        vm.prank(publisher);
        task.freezeTask(tokenId);
        taskRef = refOf(tokenId);
        assertTrue(task.isTaskFrozen(tokenId));
        // A2 — the publisher names coord as recruiter for this task version
        vm.prank(publisher);
        mandateId = str.registerMandate(taskRef, address(source), coord, keccak256("scope: 2 workers + 1 reviewer"), 0);
        swarmId = formSwarm(researchSpec());
    }

    // ------------------------------------------------------------------ A2 mandate and two calls

    function test_A2_twoCallsOnOneTask_mandateDistinguishesThem() public {
        vm.prank(coord);
        bytes32 delegated = str.openCall(callInput(swarmId, T.Mandate.DELEGATED, mandateId));
        vm.prank(rival);
        bytes32 independent = str.openCall(callInput(swarmId, T.Mandate.NONE, bytes32(0)));
        assertEq(uint8(str.getCall(delegated).mandate), uint8(T.Mandate.DELEGATED));
        assertEq(str.getCall(delegated).mandateId, mandateId);
        assertEq(uint8(str.getCall(independent).mandate), uint8(T.Mandate.NONE));
        // the rival cannot claim the mandate
        vm.prank(rival);
        vm.expectRevert(STR_MandateNotHeld.selector);
        str.openCall(callInput(swarmId, T.Mandate.DELEGATED, mandateId));
        // a NONE call carrying a mandate id is refused
        T.CallInput memory ci = callInput(swarmId, T.Mandate.NONE, mandateId);
        vm.prank(rival);
        vm.expectRevert(STR_MandateTaskMismatch.selector);
        str.openCall(ci);
    }

    function test_A2neg_selfDeclaredRootCannotRegisterOrUseAMandate() public {
        // anyone can compute the id; only the task's publisher can register it
        bytes32 fake = str.mandateIdOf(taskRef, address(source), stranger, keccak256("my own scope"));
        vm.prank(stranger);
        vm.expectRevert(STR_NotPublisher.selector);
        str.registerMandate(taskRef, address(source), stranger, keccak256("my own scope"), 0);
        vm.prank(stranger);
        vm.expectRevert(STR_UnknownMandate.selector);
        str.openCall(callInput(swarmId, T.Mandate.DELEGATED, fake));
        // a mandate is bound to the task version: a reference to another version does not match it
        T.TaskRef memory other = taskRef; other.version = 2;
        T.CallInput memory ci = callInput(swarmId, T.Mandate.DELEGATED, mandateId); ci.task = other;
        vm.prank(coord);
        vm.expectRevert(STR_TaskMismatch.selector);
        str.openCall(ci);
        // revoked mandates do not open calls
        vm.prank(publisher);
        str.revokeMandate(mandateId);
        vm.prank(coord);
        vm.expectRevert(STR_MandateNotHeld.selector);
        str.openCall(callInput(swarmId, T.Mandate.DELEGATED, mandateId));
    }

    // ------------------------------------------------------------------ A3–A6 the full path

    bytes32 cA; bytes32 rA;
    bytes32 pw1; bytes32 pw2; bytes32 pw3; bytes32 pc1; bytes32 prv;

    function test_A_rankedBatch_threeDeliveries_coverageRosterActivation() public {
        _a3_openAndAssent();
        _a4_freezeAndRank();
        _a5_deliver();
        _a6_threeFacts();
        _a7_receiptsAndTender();
    }

    function _a3_openAndAssent() internal {
        vm.prank(coord);
        cA = str.openCall(callInput(swarmId, T.Mandate.DELEGATED, mandateId));
        authorizeSink(swarmId, cA, 0);
        vm.prank(coord);
        rA = str.openRound(cA, roundInput(T.Intake.BATCH, T.SelectorKind.MODULE, address(ranked), 0));
        // A3 — four workers compete (asks 5, 3, 4, 3); the reviewer applies on the swarm first
        pw1 = assentSigned(rA, w1, w1Key, ROLE_WORKER, root2(ACT_REVIEW, ACT_DATA), 5, swarmId);
        pw2 = assentSigned(rA, w2, w2Key, ROLE_WORKER, root2(ACT_REVIEW, ACT_DATA), 3, swarmId);
        pw3 = assentSigned(rA, w3, w3Key, ROLE_WORKER, root2(ACT_REVIEW, ACT_DATA), 4, swarmId);
        pc1 = assentSigned(rA, c1, c1Key, ROLE_WORKER, root2(ACT_REVIEW, ACT_DATA), 3, swarmId);
        prv = assentApplied(rA, rv, ROLE_REVIEWER, leaf(ACT_REVIEW), 0, swarmId);
        assertEq(uint8(status(swarmId, rv)), uint8(SAI.MemberStatus.CANDIDATE)); // member side only
        assertEq(uint8(status(swarmId, w1)), uint8(SAI.MemberStatus.NONE));
    }

    function _a4_freezeAndRank() internal {
        // A4 — the pool freezes; the rule is recomputable from the root
        vm.warp(block.timestamp + 3 * DAY + 1);
        str.closeIntake(rA);
        bytes32[] memory pool = str.poolOf(rA);
        assertEq(pool.length, 5);
        assertEq(str.getRound(rA).poolRoot, keccak256(abi.encodePacked(pool)));
        bytes32[] memory order = ranked.rank(rA, pool);
        // asks 0 (reviewer), 3, 3, 4, 5 — equal asks keep assent order
        assertEq(order[0], prv); assertEq(order[1], pw2); assertEq(order[2], pc1); assertEq(order[3], pw3); assertEq(order[4], pw1);
        str.selectByModule(rA);
        assertEq(uint8(placement(pw2).selection), uint8(T.Selection.DELIVERABLE));
        assertEq(uint8(placement(pc1).selection), uint8(T.Selection.DELIVERABLE));
        assertEq(uint8(placement(pw3).selection), uint8(T.Selection.DELIVERABLE)); // worker max 0 = unbounded
        assertEq(uint8(placement(pw1).selection), uint8(T.Selection.DELIVERABLE));
        assertEq(uint8(placement(prv).selection), uint8(T.Selection.DELIVERABLE));
        // what a verifier needs later is on record: the frozen pool, the module's input commitment and the order applied
        T.Round memory r = str.getRound(rA);
        assertEq(r.inputsRoot, ranked.snapshot(rA, pool));
        assertEq(r.rankRoot, keccak256(abi.encodePacked(order)));
        assertEq(placement(pw2).ruleRef, keccak256(abi.encode(address(ranked), r.poolRoot, r.inputsRoot)));
    }

    function _a5_deliver() internal {
        // A5 — deliveries: each one is a seat the swarm registry itself reports ACTIVE
        assertFalse(covered(cA));
        str.deliver(pw2);
        str.deliver(pc1);
        assertEq(uint8(status(swarmId, w2)), uint8(SAI.MemberStatus.ACTIVE));
        assertEq(uint8(status(swarmId, c1)), uint8(SAI.MemberStatus.ACTIVE));
        assertEq(uint8(placement(pw2).kind), uint8(T.DeliveryKind.SEATED));
        assertEq(uint8(placement(pw2).method), uint8(T.DeliveryMethod.ADMIT));
        assertEq(placement(pw2).seatEpoch, swarms.seatEpochOf(swarmId, w2));
        // coverage is not met while the reviewer seat is empty, and neither is the roster threshold
        (bool met, bytes32[] memory missing) = str.coverageMet(cA);
        assertFalse(met); assertEq(missing.length, 1); assertEq(missing[0], ROLE_REVIEWER);
        assertFalse(swarms.rosterMet(swarmId));
        str.deliver(prv); // completes the reviewer's two-sided admission (member side was applyToJoin)
        assertEq(uint8(status(swarmId, rv)), uint8(SAI.MemberStatus.ACTIVE));
    }

    function _a6_threeFacts() internal {
        // A6 — three independent facts
        assertTrue(covered(cA));                     // the call's composition condition
        assertTrue(swarms.rosterMet(swarmId));           // the swarm's own roster thresholds
        assertEq(uint8(swarms.getSwarm(swarmId).state), uint8(SAI.LifecycleState.FORMING));
        swarms.activate(swarmId);                        // ROSTER_MET: anyone; STR never activates
        assertEq(uint8(swarms.getSwarm(swarmId).state), uint8(SAI.LifecycleState.ACTIVE));
    }

    function _a7_receiptsAndTender() internal {
        // the receipt answers the action question
        (bool ok, uint32 tv, bool cur) = str.authorizedFor(pw2, ACT_DATA, proofFor(ACT_REVIEW));
        assertTrue(ok); assertEq(tv, 1); assertTrue(cur);
        (ok,,) = str.authorizedFor(pw2, ACT_PUBLISH, noProof());
        assertFalse(ok);
        (ok,,) = str.authorizedFor(prv, ACT_REVIEW, noProof());
        assertTrue(ok);
        // the round records its own result; an undelivered worker simply expires later
        vm.prank(coord);
        str.closeRound(rA);
        assertEq(uint8(str.getRound(rA).outcome), uint8(T.RoundOutcome.FILLED));
        str.expire(pw1);
        assertEq(uint8(placement(pw1).state), uint8(T.PlacementState.EXPIRED));
        // the tender is untouched: a fulfillment still settles under the tender's own authority
        vm.prank(w2);
        uint256 sub = task.submitFulfillment(tokenId, keccak256("result"), "ipfs://result");
        uint256 before = w2.balance;
        vm.prank(judge);
        task.acceptFulfillment(tokenId, sub);
        assertEq(w2.balance - before + task.creditOf(tokenId, w2), 0.01 ether);
    }

    // ------------------------------------------------------------------ A-neg expired offer

    function test_Aneg_expiredOffer_directCharterAcceptanceDoesNotSeat() public {
        vm.prank(coord);
        bytes32 callId = str.openCall(callInput(swarmId, T.Mandate.DELEGATED, mandateId));
        authorizeSink(swarmId, callId, 0);
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        vm.prank(coord);
        bytes32 roundId = str.openRound(callId, ri);
        // the candidate applies on the swarm and assents with a short-lived assent
        vm.prank(w1);
        swarms.applyToJoin(swarmId, ROLE_WORKER, CHARTER1);
        T.AssentInput memory a = baseAssent(roundId, ROLE_WORKER, leaf(ACT_REVIEW), 0);
        a.expiresAt = uint64(block.timestamp) + HOUR;
        vm.prank(w1);
        bytes32 p = str.assent(a);
        selectOne(roundId, p, T.Selection.DELIVERABLE, keccak256("coord's list"));
        vm.warp(block.timestamp + HOUR + 1);
        // the offer is over: delivery refuses
        vm.expectRevert(STR_OfferExpired.selector);
        str.deliver(p);
        // the candidate confirms the charter directly on the swarm: it stays a candidate, because the
        // recruitment side (admit) never happened and the adapter is the only ADMIT holder
        vm.prank(w1);
        swarms.acceptCharter(swarmId, CHARTER1);
        assertEq(uint8(status(swarmId, w1)), uint8(SAI.MemberStatus.CANDIDATE));
        assertEq(uint8(placement(p).state), uint8(T.PlacementState.SELECTED));
        assertEq(placement(p).deliveredAt, 0);
        str.expire(p);
        assertEq(uint8(placement(p).state), uint8(T.PlacementState.EXPIRED));
        assertEq(str.deliveredOf(callId).length, 0);
    }

    // ------------------------------------------------------------------ A-neg group conditions

    function test_Aneg_groupCondition_alreadySeatedMemberCannotSatisfyIt() public {
        vm.prank(coord);
        bytes32 callId = str.openCall(callInput(swarmId, T.Mandate.DELEGATED, mandateId));
        authorizeSink(swarmId, callId, 0);
        vm.prank(coord);
        bytes32 roundId = str.openRound(callId, roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0));
        bytes32 group = keccak256("A only with B");

        // B assents unconditionally and is seated on its own
        bytes32 pb = assentSigned(roundId, rv, rvKey, ROLE_REVIEWER, leaf(ACT_REVIEW), 0, swarmId);
        selectOne(roundId, pb, T.Selection.DELIVERABLE, keccak256("list 1"));
        str.deliver(pb);
        assertEq(uint8(status(swarmId, rv)), uint8(SAI.MemberStatus.ACTIVE));

        // A assents only together with one more newly seated member of its group
        T.AssentInput memory a = baseAssent(roundId, ROLE_WORKER, leaf(ACT_REVIEW), 0);
        a.groupId = group; a.groupSize = 2;
        a.charterHash = CHARTER1; a.charterDeadline = block.timestamp + DAY;
        a.charterSig = signJoin(swarmId, w1, w1Key, ROLE_WORKER, CHARTER1, a.charterDeadline);
        vm.prank(w1);
        bytes32 pa = str.assent(a);
        // a conditional assent cannot be marked plainly deliverable, nor delivered alone
        bytes32[] memory ids = new bytes32[](1); ids[0] = pa;
        T.Selection[] memory sel = new T.Selection[](1); sel[0] = T.Selection.DELIVERABLE;
        vm.prank(coord);
        vm.expectRevert(STR_ConditionalOnly.selector);
        str.select(roundId, ids, sel, keccak256("list 2"));
        selectOne(roundId, pa, T.Selection.CONDITIONAL, keccak256("list 2"));
        vm.expectRevert(STR_ConditionalOnly.selector);
        str.deliver(pa);
        // B's existing seat does not satisfy A's condition: a group of [A, B] is refused because B is not
        // conditional and not newly seated; a group of [A] alone is too small
        bytes32[] memory g = new bytes32[](2); g[0] = pa; g[1] = pb;
        vm.expectRevert(STR_GroupUnmet.selector);
        str.deliverGroup(g);
        // a second conditional member of the same group makes the condition satisfiable
        T.AssentInput memory b2 = baseAssent(roundId, ROLE_WORKER, leaf(ACT_REVIEW), 0);
        b2.groupId = group; b2.groupSize = 2;
        b2.charterHash = CHARTER1; b2.charterDeadline = block.timestamp + DAY;
        b2.charterSig = signJoin(swarmId, w2, w2Key, ROLE_WORKER, CHARTER1, b2.charterDeadline);
        vm.prank(w2);
        bytes32 pb2 = str.assent(b2);
        selectOne(roundId, pb2, T.Selection.CONDITIONAL, keccak256("list 3"));
        g[1] = pb2;
        str.deliverGroup(g);
        assertEq(uint8(status(swarmId, w1)), uint8(SAI.MemberStatus.ACTIVE));
        assertEq(uint8(status(swarmId, w2)), uint8(SAI.MemberStatus.ACTIVE));
        assertEq(uint8(placement(pa).kind), uint8(T.DeliveryKind.SEATED));
        assertTrue(covered(callId));
    }

    function test_Aneg_groupDeliveryIsAtomic() public {
        vm.prank(coord);
        bytes32 callId = str.openCall(callInput(swarmId, T.Mandate.DELEGATED, mandateId));
        authorizeSink(swarmId, callId, 0);
        vm.prank(coord);
        bytes32 roundId = str.openRound(callId, roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0));
        bytes32 group = keccak256("pair");
        T.AssentInput memory a = baseAssent(roundId, ROLE_WORKER, leaf(ACT_REVIEW), 0);
        a.groupId = group; a.groupSize = 2;
        a.charterHash = CHARTER1; a.charterDeadline = block.timestamp + DAY;
        a.charterSig = signJoin(swarmId, w1, w1Key, ROLE_WORKER, CHARTER1, a.charterDeadline);
        vm.prank(w1);
        bytes32 pa = str.assent(a);
        // the second member carries a signature for the wrong role: its seat cannot complete
        T.AssentInput memory b = baseAssent(roundId, ROLE_WORKER, leaf(ACT_REVIEW), 0);
        b.groupId = group; b.groupSize = 2;
        b.charterHash = CHARTER1; b.charterDeadline = block.timestamp + DAY;
        b.charterSig = signJoin(swarmId, w2, w2Key, ROLE_REVIEWER, CHARTER1, b.charterDeadline);
        vm.prank(w2);
        bytes32 pb = str.assent(b);
        selectOne(roundId, pa, T.Selection.CONDITIONAL, keccak256("list"));
        selectOne(roundId, pb, T.Selection.CONDITIONAL, keccak256("list"));
        bytes32[] memory g = new bytes32[](2); g[0] = pa; g[1] = pb;
        vm.expectRevert(); // the swarm registry rejects the bad signature; the whole group rolls back
        str.deliverGroup(g);
        assertEq(uint8(status(swarmId, w1)), uint8(SAI.MemberStatus.NONE));
        assertEq(uint8(placement(pa).state), uint8(T.PlacementState.SELECTED));
    }

    // ------------------------------------------------------------------ A-neg cancellation and version

    function test_Aneg_cancelledTaskBlocksNewDeliveriesAndLetsAnyoneRetire() public {
        uint256 id2 = mintTender(0.001 ether);
        taskRef = refOf(id2);
        vm.prank(coord);
        bytes32 callId = str.openCall(callInput(swarmId, T.Mandate.NONE, bytes32(0)));
        authorizeSink(swarmId, callId, 0);
        vm.prank(coord);
        bytes32 roundId = str.openRound(callId, roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0));
        bytes32 p = assentSigned(roundId, w1, w1Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        selectOne(roundId, p, T.Selection.DELIVERABLE, keccak256("list"));
        vm.prank(stranger);
        vm.expectRevert(STR_NoRetireCause.selector);
        str.retireCall(callId);
        vm.prank(publisher);
        task.cancelTask(id2);
        vm.expectRevert(STR_TaskCancelled.selector);
        str.deliver(p);
        vm.prank(stranger);
        str.retireCall(callId);
        assertTrue(str.getCall(callId).retiredAt != 0);
        assertEq(uint8(str.getRound(roundId).state), uint8(T.RoundState.CLOSED));
    }
}
