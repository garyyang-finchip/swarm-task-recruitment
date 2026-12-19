// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import "./STRCaseC.t.sol";

/// Terms after delivery change only by an offer from the call's recruiter, accepted by the placement's
/// account against the terms version it replaces. Same setup as case C: Q (worker) authorized internal
/// review and raw-data reads, R (reviewer) internal review only; nothing has been amended yet.
contract STRReaffirm is STRCaseCSetup {
    bytes32 constant TERMS_NOBODY_OFFERED = keccak256("terms the member wrote itself");

    event Reaffirmed(bytes32 indexed placementId, uint32 baseVersion, bytes32 previousTermsHash, bytes32 termsHash,
                     bytes32 actionRoot, uint32 termsVersion);

    /// A worker cannot add publication to its own seat: with no offer the reaffirmation is refused and
    /// the receipt still answers no for publication.
    function test_workerCannotWriteItselfNewTerms() public {
        vm.prank(w1);
        vm.expectRevert(STR_NoTermsOffer.selector);
        str.reaffirm(pq, 1, TERMS_NOBODY_OFFERED, root2(ACT_PUBLISH, ACT_DATA));
        (bool ok, uint32 tv, bool current) = str.authorizedFor(pq, ACT_PUBLISH, proofFor(ACT_DATA));
        assertFalse(ok); assertEq(tv, 1); assertTrue(current);
        assertEq(placement(pq).termsHash, TERMS1);
    }

    /// Nor can a reviewer recruited to review only.
    function test_reviewerCannotGrantItselfPublication() public {
        vm.prank(rv);
        vm.expectRevert(STR_NoTermsOffer.selector);
        str.reaffirm(pr, 1, TERMS_NOBODY_OFFERED, root2(ACT_PUBLISH, ACT_REVIEW));
        (bool ok,,) = str.authorizedFor(pr, ACT_PUBLISH, proofFor(ACT_REVIEW));
        assertFalse(ok);
    }

    /// Only the call's recruiter offers, and only against the current terms version; the account must
    /// accept exactly what is on offer, so an offer replaced in between is not accepted by mistake.
    function test_onlyTheRecruiterOffers_acceptanceMustMatchTheOffer() public {
        vm.prank(w1);
        vm.expectRevert(STR_NotRecruiter.selector);
        str.offerTerms(pq, 1, TERMS2, root2(ACT_PUBLISH, ACT_DATA));
        vm.prank(stranger);
        vm.expectRevert(STR_NotRecruiter.selector);
        str.offerTerms(pq, 1, TERMS2, root2(ACT_PUBLISH, ACT_DATA));
        vm.prank(coord);
        vm.expectRevert(STR_StaleTermsVersion.selector);
        str.offerTerms(pq, 2, TERMS2, root2(ACT_PUBLISH, ACT_DATA));

        vm.prank(coord);
        str.offerTerms(pq, 1, TERMS2, root2(ACT_PUBLISH, ACT_DATA));
        T.TermsOffer memory o = str.termsOfferOf(pq);
        assertEq(o.baseVersion, 1); assertEq(o.termsHash, TERMS2); assertEq(o.actionRoot, root2(ACT_PUBLISH, ACT_DATA));
        // the recruiter replaces its offer before the account acts on it
        vm.prank(coord);
        str.offerTerms(pq, 1, TERMS2, leaf(ACT_PUBLISH));
        vm.prank(w1);
        vm.expectRevert(STR_NoTermsOffer.selector);
        str.reaffirm(pq, 1, TERMS2, root2(ACT_PUBLISH, ACT_DATA));
        // the account accepts what is actually on offer
        vm.prank(w1);
        str.reaffirm(pq, 1, TERMS2, leaf(ACT_PUBLISH));
        (bool ok, uint32 tv,) = str.authorizedFor(pq, ACT_PUBLISH, noProof());
        assertTrue(ok); assertEq(tv, 2);
        (ok,,) = str.authorizedFor(pq, ACT_DATA, noProof());
        assertFalse(ok);                                          // the new action set replaced the old one
        // the offer is spent
        assertEq(str.termsOfferOf(pq).termsHash, bytes32(0));
        vm.prank(w1);
        vm.expectRevert(STR_NoTermsOffer.selector);
        str.reaffirm(pq, 2, TERMS2, leaf(ACT_PUBLISH));
    }

    /// Every version names the one it replaced: an offer or an acceptance against an old version is
    /// refused, and the Reaffirmed event carries the base version and the terms it replaced.
    function test_eachVersionNamesTheVersionItReplaced() public {
        vm.prank(coord);
        str.offerTerms(pq, 1, keccak256("a"), leaf(ACT_DATA));
        vm.prank(w1);
        vm.expectEmit(true, false, false, true, address(str));
        emit Reaffirmed(pq, 1, TERMS1, keccak256("a"), leaf(ACT_DATA), 2);
        str.reaffirm(pq, 1, keccak256("a"), leaf(ACT_DATA));

        vm.prank(coord);
        vm.expectRevert(STR_StaleTermsVersion.selector);
        str.offerTerms(pq, 1, keccak256("b"), root2(ACT_PUBLISH, ACT_DATA));
        vm.prank(coord);
        str.offerTerms(pq, 2, keccak256("b"), root2(ACT_PUBLISH, ACT_DATA));
        vm.prank(w1);
        vm.expectRevert(STR_StaleTermsVersion.selector);
        str.reaffirm(pq, 1, keccak256("b"), root2(ACT_PUBLISH, ACT_DATA));
        vm.prank(w1);
        vm.expectEmit(true, false, false, true, address(str));
        emit Reaffirmed(pq, 2, keccak256("a"), keccak256("b"), root2(ACT_PUBLISH, ACT_DATA), 3);
        str.reaffirm(pq, 2, keccak256("b"), root2(ACT_PUBLISH, ACT_DATA));
        assertEq(placement(pq).termsVersion, 3);
        assertEq(placement(pq).termsHash, keccak256("b"));
    }

    /// A withdrawn offer cannot be accepted.
    function test_withdrawnOfferCannotBeAccepted() public {
        vm.prank(coord);
        str.offerTerms(pr, 1, TERMS2, leaf(ACT_REVIEW));
        vm.prank(coord);
        str.offerTerms(pr, 1, bytes32(0), bytes32(0));
        vm.prank(rv);
        vm.expectRevert(STR_NoTermsOffer.selector);
        str.reaffirm(pr, 1, TERMS2, leaf(ACT_REVIEW));
    }
}
