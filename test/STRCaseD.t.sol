// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import "./STRBase.t.sol";

/// Case D — an incumbent takes on new work. A later round of the same call recruits for a work
/// package; a member who already holds the seat assents and is delivered as INCUMBENT: no seat is
/// opened, the receipt says so, and coverage does not double-count. Then the member leaves and comes
/// back through a new delivery: the old placements do not revive — the seat epoch moved on.
contract STRCaseD is STRBase {
    bytes32 swarmId;
    bytes32 callId;
    bytes32 pw1; bytes32 pw2; bytes32 prv;

    function setUp() public override {
        super.setUp();
        swarmId = formSwarm(researchSpec());
        vm.prank(coord);
        callId = str.openCall(callInput(swarmId, T.Mandate.NONE, bytes32(0)));
        authorizeSink(swarmId, callId, 0);
        vm.prank(coord);
        bytes32 round1 = str.openRound(callId, roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0));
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
    }

    function test_D_incumbentTakesNewWork_noSeatOpened() public {
        // a work-package round: the raw-data analysis, one worker wanted
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.termsHash = TERMS2; ri.policyHash = keccak256("policy: work package 2");
        ri.roles = new T.RoleQuota[](1); ri.roles[0] = quota(ROLE_WORKER, 1, 1);
        vm.prank(coord);
        bytes32 round2 = str.openRound(callId, ri);
        // w1 already holds a worker seat; its assent carries no charter signature (nothing to accept)
        T.AssentInput memory a = baseAssent(round2, ROLE_WORKER, root2(ACT_REVIEW, ACT_DATA), 0);
        a.termsHash = TERMS2;
        vm.prank(w1);
        bytes32 p = str.assent(a);
        selectOne(round2, p, T.Selection.DELIVERABLE, keccak256("list 2"));
        uint256 epochBefore = swarms.seatEpochOf(swarmId, w1);
        (uint32 activeBefore,) = swarms.roleCount(swarmId, ROLE_WORKER);
        str.deliver(p);
        T.Placement memory r = placement(p);
        assertEq(uint8(r.kind), uint8(T.DeliveryKind.INCUMBENT));
        assertEq(uint8(r.method), uint8(T.DeliveryMethod.INCUMBENT));
        assertEq(r.seatEpoch, epochBefore);
        (uint32 activeAfter,) = swarms.roleCount(swarmId, ROLE_WORKER);
        assertEq(activeAfter, activeBefore);                      // no seat was opened
        assertEq(swarms.seatEpochOf(swarmId, w1), epochBefore);
        // the new placement authorizes the new action; the old one still authorizes the old
        (bool ok,,) = str.authorizedFor(p, ACT_DATA, proofFor(ACT_REVIEW));
        assertTrue(ok);
        (ok,,) = str.authorizedFor(pw1, ACT_DATA, noProof());
        assertFalse(ok);
        (ok,,) = str.authorizedFor(pw1, ACT_REVIEW, noProof());
        assertTrue(ok);
        // coverage counts seats, not receipts: still two workers
        assertTrue(covered(callId));
        assertEq(str.deliveredOf(callId).length, 4);
        vm.prank(coord);
        str.closeRound(round2);
        assertEq(uint8(str.getRound(round2).outcome), uint8(T.RoundOutcome.FILLED));
    }

    function test_D_incumbentOfAnotherRoleIsRefused() public {
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.roles = new T.RoleQuota[](1); ri.roles[0] = quota(ROLE_REVIEWER, 1, 1);
        vm.prank(coord);
        bytes32 round2 = str.openRound(callId, ri);
        T.AssentInput memory a = baseAssent(round2, ROLE_REVIEWER, leaf(ACT_REVIEW), 0);
        vm.prank(w1); // a seated worker cannot be recorded as an incumbent reviewer
        bytes32 p = str.assent(a);
        selectOne(round2, p, T.Selection.DELIVERABLE, keccak256("list 2"));
        vm.expectRevert(SwarmPlacementAdapter.SPA_RoleMismatch.selector);
        str.deliver(p);
    }

    function test_D_leaveAndReenter_oldPlacementsDoNotRevive() public {
        // w1 leaves: every old receipt of w1 stops answering; the seat epoch moves on
        uint256 epoch0 = swarms.seatEpochOf(swarmId, w1);
        vm.prank(w1);
        swarms.leave(swarmId);
        assertFalse(str.seatHeld(pw1));
        (bool ok,,) = str.authorizedFor(pw1, ACT_REVIEW, noProof());
        assertFalse(ok);
        assertFalse(covered(callId));
        // a backfill round seats w1 again: a new receipt with the new epoch
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.roles = new T.RoleQuota[](1); ri.roles[0] = quota(ROLE_WORKER, 1, 1);
        vm.prank(coord);
        bytes32 round2 = str.openRound(callId, ri);
        bytes32 p = assentSigned(round2, w1, w1Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        selectOne(round2, p, T.Selection.DELIVERABLE, keccak256("list 2"));
        str.deliver(p);
        assertEq(uint8(placement(p).kind), uint8(T.DeliveryKind.SEATED));
        assertEq(placement(p).seatEpoch, epoch0 + 1);
        assertTrue(str.seatHeld(p));
        assertTrue(covered(callId));
        // the old receipt stays dead even though the same account holds the same role again
        assertFalse(str.seatHeld(pw1));
        (ok,,) = str.authorizedFor(pw1, ACT_REVIEW, noProof());
        assertFalse(ok);
        assertEq(placement(pw1).seatEpoch, epoch0);
    }
}
