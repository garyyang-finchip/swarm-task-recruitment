// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import "./STRCaseC.t.sol";

/// Reaffirmation is the member's act alone. Nothing ties the terms it records to terms the recruiter,
/// the round or the roster offered, so a receipt at termsVersion 2 shows what the member chose, not what
/// was agreed. Same setup as case C.
contract STRReaffirm is STRCaseC {
    bytes32 constant TERMS_NOBODY_OFFERED = keccak256("terms the member wrote itself");

    /// Before any amendment, with the charter it accepted at seating still current, the worker records
    /// terms nobody offered and an action set that adds publication. Both signals a controller is told to
    /// consult answer yes.
    function test_R1_workerAddsPublicationBeforeAnyAmendment() public {
        (bool ok, uint32 tv, bool current) = str.authorizedFor(pq, ACT_PUBLISH, proofFor(ACT_DATA));
        assertFalse(ok); assertEq(tv, 1); assertTrue(current);

        vm.prank(w1);
        str.reaffirm(pq, TERMS_NOBODY_OFFERED, root2(ACT_PUBLISH, ACT_DATA));

        (ok, tv, current) = str.authorizedFor(pq, ACT_PUBLISH, proofFor(ACT_DATA));
        assertTrue(ok); assertEq(tv, 2); assertTrue(current);
        // the swarm's commitment did not move, and the round still states the terms it offered
        assertEq(swarms.getSwarm(swarmId).charterHash, CHARTER1);
        assertEq(str.getRound(roundId).termsHash, TERMS1);
        assertEq(placement(pq).termsHash, TERMS_NOBODY_OFFERED);
    }

    /// The reviewer, recruited to review only, can do the same: its seat now authorizes publication under
    /// the charter it was seated with, and the recruiter has no call to refuse it.
    function test_R2_reviewerAddsPublicationToItsOwnSeat() public {
        vm.prank(rv);
        str.reaffirm(pr, TERMS_NOBODY_OFFERED, root2(ACT_PUBLISH, ACT_REVIEW));
        (bool ok, uint32 tv, bool current) = str.authorizedFor(pr, ACT_PUBLISH, proofFor(ACT_REVIEW));
        assertTrue(ok); assertEq(tv, 2); assertTrue(current); // nothing was amended, so the old charter is current
    }

    /// A reaffirmation needs no base: a second one replaces the first whatever happened in between, so a
    /// relying party that read termsVersion 2 cannot tell which terms a later version 3 replaced.
    function test_R3_reaffirmationHasNoBaseVersion() public {
        vm.startPrank(w1);
        str.reaffirm(pq, keccak256("a"), leaf(ACT_DATA));
        str.reaffirm(pq, keccak256("b"), root2(ACT_PUBLISH, ACT_DATA));
        vm.stopPrank();
        assertEq(placement(pq).termsVersion, 3);
        assertEq(placement(pq).termsHash, keccak256("b"));
    }
}
