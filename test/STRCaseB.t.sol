// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import "./STRBase.t.sol";

/// Case B — supervision and the two kinds of replacement. A response duty is agreed in the round;
/// a lapse is reported and either cured or left standing; a standing lapse lets a substitute take
/// the seat of a member who is still seated (one transaction: substitute + the newcomer's signed
/// acceptance, then the registry is read back); a member who has left leaves a real vacancy that
/// cannot be "substituted" and is filled by ordinary admission in a backfill round — which a
/// CLOSED phase refuses while substitution in that phase still works.
contract STRCaseB is STRBase {
    bytes32 swarmId;
    bytes32 callId;
    bytes32 round1;
    bytes32 pw1; bytes32 pw2; bytes32 prv;

    function setUp() public override {
        super.setUp();
        // two phases: phase 0 recruits (GATED), phase 1 is CLOSED and inherits the roster
        SAI.SwarmSpec memory spec = researchSpec();
        spec.phases = new SAI.PhaseSpec[](2);
        spec.phases[0] = phase(SAI.Boundary.GATED, SAI.Admission.RECRUIT, C_LEADER);
        spec.phases[1] = phase(SAI.Boundary.CLOSED, SAI.Admission.INHERIT, C_LEADER);
        swarmId = formSwarm(spec);
        vm.prank(coord);
        callId = str.openCall(callInput(swarmId, T.Mandate.NONE, bytes32(0)));
        authorizeSink(swarmId, callId, 0);
        authorizeSink(swarmId, callId, 1);
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.observer = judge;      // B1 — the response duty's observer is agreed in the round
        ri.cureWindow = 2 * DAY;
        vm.prank(coord);
        round1 = str.openRound(callId, ri);
        pw1 = assentSigned(round1, w1, w1Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        pw2 = assentSigned(round1, w2, w2Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        prv = assentSigned(round1, rv, rvKey, ROLE_REVIEWER, leaf(ACT_REVIEW), 0, swarmId);
        selectOne(round1, pw1, T.Selection.DELIVERABLE, keccak256("list"));
        selectOne(round1, pw2, T.Selection.DELIVERABLE, keccak256("list"));
        selectOne(round1, prv, T.Selection.DELIVERABLE, keccak256("list"));
        str.deliver(pw1); str.deliver(pw2); str.deliver(prv);
        swarms.activate(swarmId);
        vm.prank(coord);
        str.closeRound(round1);
        assertEq(uint8(str.getRound(round1).outcome), uint8(T.RoundOutcome.FILLED));
        assertTrue(covered(callId));
    }

    // ------------------------------------------------------------------ B2 lapse and cure

    function test_B2_lapseReportedAndCuredWithinTheWindow() public {
        vm.prank(stranger);
        vm.expectRevert(STR_NotObserver.selector);
        str.reportLapse(prv, keccak256("duty: answer review requests within 48h"), keccak256("evidence 1"));
        vm.prank(judge);
        str.reportLapse(prv, keccak256("duty: answer review requests within 48h"), keccak256("evidence 1"));
        assertFalse(str.lapseStanding(prv));          // the cure window is running
        vm.prank(judge);
        vm.expectRevert(STR_LapseOpen.selector);
        str.reportLapse(prv, keccak256("duty"), keccak256("evidence 2"));
        vm.warp(block.timestamp + DAY);
        vm.prank(judge);
        str.cureLapse(prv, keccak256("the reviewer answered"));
        assertFalse(str.lapseStanding(prv));
        assertEq(placement(prv).lapsedAt, 0);
        // seat and authorization untouched throughout
        assertTrue(str.seatHeld(prv));
    }

    function test_B2_lapseStandsAfterTheWindow_andCannotBeCuredLate() public {
        vm.prank(judge);
        str.reportLapse(prv, keccak256("duty"), keccak256("evidence"));
        vm.warp(block.timestamp + 2 * DAY + 1);
        assertTrue(str.lapseStanding(prv));
        vm.prank(judge);
        vm.expectRevert(STR_CureWindowOver.selector);
        str.cureLapse(prv, keccak256("too late"));
        // a standing lapse does not by itself touch the seat: the registry still reports it held
        assertTrue(str.seatHeld(prv));
        assertEq(uint8(status(swarmId, rv)), uint8(SAI.MemberStatus.ACTIVE));
    }

    // ------------------------------------------------------------------ B3a substitution of a seated member

    function test_B3a_substituteSeatedMember_atomicWithNewcomerAcceptance() public {
        vm.prank(judge);
        str.reportLapse(prv, keccak256("duty"), keccak256("evidence"));
        vm.warp(block.timestamp + 2 * DAY + 1);
        // backfill round for the reviewer role
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.roles = new T.RoleQuota[](1); ri.roles[0] = quota(ROLE_REVIEWER, 1, 1);
        vm.prank(coord);
        bytes32 round2 = str.openRound(callId, ri);
        bytes32 prv2 = assentSigned(round2, rv2, rv2Key, ROLE_REVIEWER, leaf(ACT_REVIEW), 0, swarmId);
        selectOne(round2, prv2, T.Selection.DELIVERABLE, keccak256("list 2"));
        // plain delivery is refused: the reviewer seat is full (role max 1 in the swarm)
        vm.expectRevert();
        str.deliver(prv2);
        // substitution: previous exits REPLACED, the newcomer is admitted and accepts in the same call
        uint256 oldEpoch = swarms.seatEpochOf(swarmId, rv);
        str.deliverSubstitute(prv2, prv);
        assertEq(uint8(status(swarmId, rv)), uint8(SAI.MemberStatus.EXITED));
        (, SAI.ExitReason why) = swarms.memberStatus(swarmId, rv);
        assertEq(uint8(why), uint8(SAI.ExitReason.REPLACED));
        assertEq(swarms.seatEpochOf(swarmId, rv), oldEpoch + 1);
        assertEq(uint8(status(swarmId, rv2)), uint8(SAI.MemberStatus.ACTIVE));
        T.Placement memory np = placement(prv2);
        assertEq(uint8(np.kind), uint8(T.DeliveryKind.SEATED));
        assertEq(uint8(np.method), uint8(T.DeliveryMethod.SUBSTITUTE));
        assertEq(np.previous, prv);
        assertEq(placement(prv).supersededBy, prv2);
        // the old receipt no longer authorizes anything; the new one does; coverage holds again
        (bool ok,,) = str.authorizedFor(prv, ACT_REVIEW, noProof());
        assertFalse(ok);
        (ok,,) = str.authorizedFor(prv2, ACT_REVIEW, noProof());
        assertTrue(ok);
        assertTrue(covered(callId));
        vm.prank(coord);
        str.closeRound(round2);
        assertEq(uint8(str.getRound(round2).outcome), uint8(T.RoundOutcome.FILLED));
    }

    function test_B3a_noSubstitutionWithoutAStandingLapse() public {
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.roles = new T.RoleQuota[](1); ri.roles[0] = quota(ROLE_REVIEWER, 1, 1);
        vm.prank(coord);
        bytes32 round2 = str.openRound(callId, ri);
        bytes32 prv2 = assentSigned(round2, rv2, rv2Key, ROLE_REVIEWER, leaf(ACT_REVIEW), 0, swarmId);
        selectOne(round2, prv2, T.Selection.DELIVERABLE, keccak256("list 2"));
        vm.expectRevert(STR_NoLapse.selector);
        str.deliverSubstitute(prv2, prv);
        // nor across roles
        vm.expectRevert(STR_NotPredecessor.selector);
        str.deliverSubstitute(prv2, pw1);
    }

    // ------------------------------------------------------------------ B3b/B3c a member who left

    function test_B3b_leftMemberCannotBeSubstituted_B3c_vacancyIsFilledByAdmission() public {
        vm.prank(judge);
        str.reportLapse(prv, keccak256("duty"), keccak256("evidence"));
        vm.warp(block.timestamp + 2 * DAY + 1);
        // the reviewer leaves before anyone acts on the lapse: a real vacancy
        vm.prank(rv);
        swarms.leave(swarmId);
        assertFalse(covered(callId));
        assertFalse(str.seatHeld(prv));
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.roles = new T.RoleQuota[](1); ri.roles[0] = quota(ROLE_REVIEWER, 1, 1);
        vm.prank(coord);
        bytes32 round2 = str.openRound(callId, ri);
        bytes32 prv2 = assentSigned(round2, rv2, rv2Key, ROLE_REVIEWER, leaf(ACT_REVIEW), 0, swarmId);
        selectOne(round2, prv2, T.Selection.DELIVERABLE, keccak256("list 2"));
        // B3b — substitution of someone who already left is refused by the sink (the registry has no seat to replace)
        vm.expectRevert(SwarmPlacementAdapter.SPA_PreviousNotSeated.selector);
        str.deliverSubstitute(prv2, prv);
        // B3c — ordinary admission fills the vacancy while the phase admits
        str.deliver(prv2);
        assertEq(uint8(placement(prv2).method), uint8(T.DeliveryMethod.ADMIT));
        assertEq(uint8(status(swarmId, rv2)), uint8(SAI.MemberStatus.ACTIVE));
        assertTrue(covered(callId));
        // the old receipt stays what it was: delivered once, no longer held, never superseded
        assertEq(uint8(placement(prv).state), uint8(T.PlacementState.DELIVERED));
        assertEq(placement(prv).supersededBy, bytes32(0));
    }

    function test_B3c_closedPhaseRefusesAdmission_butSubstitutionStillWorks() public {
        // advance to the CLOSED phase, carrying everyone
        vm.prank(coord);
        swarms.advance(swarmId, new address[](0), new bytes32[](0));
        assertEq(swarms.getSwarm(swarmId).phase, 1);
        // w2 leaves: a vacancy in a CLOSED phase
        vm.prank(w2);
        swarms.leave(swarmId);
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 1);
        ri.roles = new T.RoleQuota[](1); ri.roles[0] = quota(ROLE_WORKER, 1, 1);
        ri.observer = judge;
        vm.prank(coord);
        bytes32 round2 = str.openRound(callId, ri);
        bytes32 pw3 = assentSigned(round2, w3, w3Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        selectOne(round2, pw3, T.Selection.DELIVERABLE, keccak256("list 2"));
        vm.expectRevert(); // SAI_BoundaryClosed from the registry: no admission in a CLOSED phase
        str.deliver(pw3);
        assertEq(uint8(status(swarmId, w3)), uint8(SAI.MemberStatus.NONE));
        // but w1, still seated and lapsed, can be replaced in the same phase
        vm.prank(judge);
        str.reportLapse(pw1, keccak256("duty"), keccak256("evidence"));
        vm.warp(block.timestamp + 2 * DAY + 1);
        str.deliverSubstitute(pw3, pw1);
        assertEq(uint8(status(swarmId, w3)), uint8(SAI.MemberStatus.ACTIVE));
        assertEq(uint8(status(swarmId, w1)), uint8(SAI.MemberStatus.EXITED));
        assertEq(placement(pw3).phase, 1);
    }
}
