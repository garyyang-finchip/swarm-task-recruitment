// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import "./STRBase.t.sol";

/// Kernel rules outside the four cases: round shapes and outcomes, screening with DEFERRED,
/// waitlists under quotas, withdrawal, signed assents, the bond module, and the adapter's
/// per-call authorization.
contract STRKernel is STRBase {
    bytes32 swarmId;
    bytes32 callId;

    function setUp() public override {
        super.setUp();
        swarmId = formSwarm(researchSpec());
        vm.prank(coord);
        callId = str.openCall(callInput(swarmId, T.Mandate.NONE, bytes32(0)));
        authorizeSink(swarmId, callId, 0);
    }

    function test_roundShapeChecks() public {
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.MODULE, address(1), 0);
        vm.prank(coord);
        vm.expectRevert(STR_SelectorShape.selector);
        str.openRound(callId, ri);
        ri = roundInput(T.Intake.BATCH, T.SelectorKind.ADDRESS, coord, 0);
        ri.deliverUntil = ri.assentUntil - 1;
        vm.prank(coord);
        vm.expectRevert(STR_WindowShape.selector);
        str.openRound(callId, ri);
        ri = roundInput(T.Intake.BATCH, T.SelectorKind.ADDRESS, coord, 0);
        vm.prank(stranger);
        vm.expectRevert(STR_NotRecruiter.selector);
        str.openRound(callId, ri);
        vm.prank(coord);
        bytes32 r1 = str.openRound(callId, ri);
        vm.prank(coord);
        vm.expectRevert(STR_RoundLive.selector);     // one live round per call
        str.openRound(callId, ri);
        vm.prank(coord);
        str.closeRound(r1);
        assertEq(uint8(str.getRound(r1).outcome), uint8(T.RoundOutcome.CANCELLED));
        vm.prank(coord);
        str.openRound(callId, ri);
    }

    function test_batchWaitlistUnderQuota_andOutcomes() public {
        AscendingBidSelection ranked = new AscendingBidSelection(IRecruitmentRegistry(address(str)));
        T.RoundInput memory ri = roundInput(T.Intake.BATCH, T.SelectorKind.MODULE, address(ranked), 0);
        ri.roles = new T.RoleQuota[](1); ri.roles[0] = quota(ROLE_WORKER, 2, 2);
        vm.prank(coord);
        bytes32 r = str.openRound(callId, ri);
        bytes32 a = assentSigned(r, w1, w1Key, ROLE_WORKER, leaf(ACT_REVIEW), 7, swarmId);
        bytes32 b = assentSigned(r, w2, w2Key, ROLE_WORKER, leaf(ACT_REVIEW), 2, swarmId);
        bytes32 c = assentSigned(r, w3, w3Key, ROLE_WORKER, leaf(ACT_REVIEW), 5, swarmId);
        // no selection before the pool is frozen; nobody but the recruiter closes intake early
        vm.expectRevert(STR_PoolNotFrozen.selector);
        str.selectByModule(r);
        vm.prank(stranger);
        vm.expectRevert(STR_BeforeDeadline.selector);
        str.closeIntake(r);
        // a withdrawn assent leaves the pool and the root reflects it
        vm.prank(w3);
        str.withdraw(c);
        vm.prank(coord);
        str.closeIntake(r);
        bytes32[] memory pool = str.poolOf(r);
        assertEq(pool.length, 2);
        // no assents after the freeze
        T.AssentInput memory late = baseAssent(r, ROLE_WORKER, leaf(ACT_REVIEW), 1);
        vm.prank(rv2);
        vm.expectRevert(STR_WrongRoundState.selector);
        str.assent(late);
        str.selectByModule(r);
        assertEq(uint8(placement(b).selection), uint8(T.Selection.DELIVERABLE));
        assertEq(uint8(placement(a).selection), uint8(T.Selection.DELIVERABLE));
        str.deliver(b);
        // deliverUntil passes: anyone closes; one of two minimum seats -> PARTIAL
        vm.warp(block.timestamp + 10 * DAY + 1);
        vm.expectRevert(STR_OfferExpired.selector);
        str.deliver(a);
        vm.prank(stranger);
        str.closeRound(r);
        assertEq(uint8(str.getRound(r).outcome), uint8(T.RoundOutcome.PARTIAL));
        str.expire(a);
        assertEq(uint8(placement(a).state), uint8(T.PlacementState.EXPIRED));
    }

    function test_quotaWaitlist_andUnfilled() public {
        AscendingBidSelection ranked = new AscendingBidSelection(IRecruitmentRegistry(address(str)));
        T.RoundInput memory ri = roundInput(T.Intake.BATCH, T.SelectorKind.MODULE, address(ranked), 0);
        ri.roles = new T.RoleQuota[](1); ri.roles[0] = quota(ROLE_WORKER, 1, 1);
        vm.prank(coord);
        bytes32 r = str.openRound(callId, ri);
        bytes32 a = assentSigned(r, w1, w1Key, ROLE_WORKER, leaf(ACT_REVIEW), 7, swarmId);
        bytes32 b = assentSigned(r, w2, w2Key, ROLE_WORKER, leaf(ACT_REVIEW), 2, swarmId);
        vm.prank(coord);
        str.closeIntake(r);
        str.selectByModule(r);
        assertEq(uint8(placement(b).selection), uint8(T.Selection.DELIVERABLE));
        assertEq(uint8(placement(a).selection), uint8(T.Selection.WAITLISTED));
        vm.expectRevert(STR_NotDeliverable.selector);
        str.deliver(a);
        vm.warp(block.timestamp + 10 * DAY + 1);
        vm.prank(stranger);
        str.closeRound(r);
        assertEq(uint8(str.getRound(r).outcome), uint8(T.RoundOutcome.UNFILLED));
    }

    function test_screenDeferredThenPass_failRefused() public {
        ListScreen screen = new ListScreen(judge);
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.screen = address(screen);
        vm.prank(coord);
        bytes32 r = str.openRound(callId, ri);
        // unknown account: DEFERRED, outside the pool, not selectable
        bytes32 p = assentSigned(r, w1, w1Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        assertEq(uint8(placement(p).screen), uint8(T.Screen.DEFERRED));
        assertEq(str.poolOf(r).length, 0);
        bytes32[] memory ids = new bytes32[](1); ids[0] = p;
        T.Selection[] memory sel = new T.Selection[](1); sel[0] = T.Selection.DELIVERABLE;
        vm.prank(coord);
        vm.expectRevert(STR_NotScreened.selector);
        str.select(r, ids, sel, keccak256("list"));
        // the reviewer decides; anyone re-screens
        vm.prank(judge);
        screen.setVerdict(w1, T.Screen.PASS, keccak256("credential verified"));
        vm.prank(stranger);
        str.rescreen(p);
        assertEq(uint8(placement(p).screen), uint8(T.Screen.PASS));
        assertEq(str.poolOf(r).length, 1);
        // a FAIL verdict refuses the assent outright
        vm.prank(judge);
        screen.setVerdict(w2, T.Screen.FAIL, keccak256("sanctioned"));
        T.AssentInput memory a = baseAssent(r, ROLE_WORKER, leaf(ACT_REVIEW), 0);
        vm.prank(w2);
        vm.expectRevert(STR_ScreenFailed.selector);
        str.assent(a);
    }

    function test_withdrawRules_andOneAssentPerRound() public {
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        vm.prank(coord);
        bytes32 r = str.openRound(callId, ri);
        T.AssentInput memory a = baseAssent(r, ROLE_WORKER, leaf(ACT_REVIEW), 0);
        a.revocable = false;
        vm.prank(w1);
        bytes32 p = str.assent(a);
        vm.prank(w1);
        vm.expectRevert(STR_AlreadyAssented.selector);
        str.assent(a);
        vm.prank(w1);
        vm.expectRevert(STR_NotRevocable.selector);
        str.withdraw(p);
        vm.prank(stranger);
        vm.expectRevert(STR_NotAccount.selector);
        str.withdraw(p);
        vm.warp(block.timestamp + 5 * DAY + 1);   // past the assent's own expiry an irrevocable assent can be withdrawn
        vm.prank(w1);
        str.withdraw(p);
        assertEq(uint8(placement(p).state), uint8(T.PlacementState.WITHDRAWN));
    }

    function test_signedAssent_replayAndExpiry() public {
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        vm.prank(coord);
        bytes32 r = str.openRound(callId, ri);
        T.AssentInput memory a = baseAssent(r, ROLE_WORKER, leaf(ACT_REVIEW), 0);
        uint256 deadline = vm.getBlockTimestamp() + HOUR; // not block.timestamp: via-IR may rematerialize it after warp
        bytes32 digest = str.assentDigest(a, w1, deadline);
        (uint8 v, bytes32 rs, bytes32 ss) = vm.sign(w1Key, digest);
        bytes memory sig = abi.encodePacked(rs, ss, v);
        vm.prank(stranger);   // anyone relays
        bytes32 p = str.assentBySig(a, w1, deadline, sig);
        assertEq(placement(p).account, w1);
        assertEq(str.nonces(w1), 1);
        // replay fails on the nonce, a wrong signer fails, an expired signature fails
        vm.expectRevert(STR_BadSignature.selector);
        str.assentBySig(a, w1, deadline, sig);
        (v, rs, ss) = vm.sign(w2Key, str.assentDigest(a, w1, deadline));
        vm.expectRevert(STR_BadSignature.selector);
        str.assentBySig(a, w1, deadline, abi.encodePacked(rs, ss, v));
        vm.warp(deadline + 1);
        vm.expectRevert(STR_SignatureExpired.selector);
        str.assentBySig(a, w1, deadline, sig);
    }

    /// A relayer cannot swap the carried charter acceptance under a signed assent: the assent digest
    /// binds `charterDeadline` and `charterSig`, so a substituted value fails the signature check
    /// and does not consume the account's nonce; the account's own relay still goes through.
    function test_assentBySigWithWrongCharterSigRefused() public {
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        vm.prank(coord);
        bytes32 r = str.openRound(callId, ri);
        T.AssentInput memory a = baseAssent(r, ROLE_WORKER, leaf(ACT_REVIEW), 0);
        a.charterHash = swarms.getSwarm(swarmId).charterHash;
        a.charterDeadline = vm.getBlockTimestamp() + 30 * DAY;
        a.charterSig = signJoin(swarmId, w1, w1Key, ROLE_WORKER, a.charterHash, a.charterDeadline);
        uint256 deadline = vm.getBlockTimestamp() + HOUR;
        (uint8 v, bytes32 rs, bytes32 ss) = vm.sign(w1Key, str.assentDigest(a, w1, deadline));
        bytes memory sig = abi.encodePacked(rs, ss, v);
        // a front-runner keeps the account's signature but substitutes the charter signature
        T.AssentInput memory forged = abi.decode(abi.encode(a), (T.AssentInput));   // a copy, not an alias
        forged.charterSig = abi.encodePacked(keccak256("garbage r"), keccak256("garbage s"), uint8(27));
        vm.prank(stranger);
        vm.expectRevert(STR_BadSignature.selector);
        str.assentBySig(forged, w1, deadline, sig);
        // ... or the charter deadline
        forged = abi.decode(abi.encode(a), (T.AssentInput));
        forged.charterDeadline = a.charterDeadline + 1;
        vm.prank(stranger);
        vm.expectRevert(STR_BadSignature.selector);
        str.assentBySig(forged, w1, deadline, sig);
        assertEq(str.nonces(w1), 0);
        // the genuine relay is still open and carries the account's own charter signature
        vm.prank(stranger);
        bytes32 p = str.assentBySig(a, w1, deadline, sig);
        assertEq(str.nonces(w1), 1);
        (bytes32 ch, uint256 cd, bytes memory cs) = str.charterSigOf(p);
        assertEq(ch, a.charterHash);
        assertEq(cd, a.charterDeadline);
        assertEq(keccak256(cs), keccak256(a.charterSig));
        selectOne(r, p, T.Selection.DELIVERABLE, keccak256("list"));
        str.deliver(p);
        assertEq(uint8(status(swarmId, w1)), uint8(SAI.MemberStatus.ACTIVE));
    }

    /// No other account can deposit for a placement: the module derives the placement id from the
    /// round and the caller. A stranger's deposit lands on the stranger's own placement id and
    /// leaves the candidate's untouched; a reclaim clears the deposit record entirely, so a later
    /// deposit by the candidate is accepted and the delivery locks it.
    function test_depositByThirdPartyRefused() public {
        NativeBondModule bond = new NativeBondModule(address(str), judge, publisher, 0.1 ether, DAY, new bytes32[](0));
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.bond = address(bond);
        vm.prank(coord);
        bytes32 r = str.openRound(callId, ri);
        bytes32 pw1 = str.placementIdOf(r, w1);
        // the pre-emption of revision 1: a 1-wei deposit by someone else, then reclaimed
        vm.deal(stranger, 1 ether);
        vm.prank(stranger);
        bytes32 ps = bond.deposit{value: 1}(r);
        assertEq(ps, str.placementIdOf(r, stranger));
        assertTrue(ps != pw1);
        assertEq(bond.depositorOf(pw1), address(0));
        assertEq(bond.depositOf(pw1), 0);
        vm.prank(stranger);
        bond.reclaim(ps);
        assertEq(bond.depositorOf(ps), address(0));
        assertEq(bond.depositOf(ps), 0);
        // the stranger cannot reclaim what the candidate deposits
        vm.deal(w1, 1 ether);
        vm.prank(w1);
        bond.deposit{value: 0.1 ether}(r);
        vm.prank(stranger);
        vm.expectRevert(NativeBondModule.NBM_NotDepositor.selector);
        bond.reclaim(pw1);
        // the candidate's own reclaim clears its record too, and a fresh deposit is accepted
        vm.prank(w1);
        bond.reclaim(pw1);
        assertEq(bond.depositorOf(pw1), address(0));
        vm.prank(w1);
        assertEq(bond.deposit{value: 0.1 ether}(r), pw1);
        bytes32 p = assentSigned(r, w1, w1Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        assertEq(p, pw1);
        selectOne(r, p, T.Selection.DELIVERABLE, keccak256("list"));
        str.deliver(p);
        assertEq(bond.lockedOf(p), 0.1 ether);
        assertEq(uint8(status(swarmId, w1)), uint8(SAI.MemberStatus.ACTIVE));
    }

    function test_bondModule_lockReleaseSlash() public {
        bytes32[] memory kinds = new bytes32[](1); kinds[0] = keccak256("breach: disclosed confidential data");
        NativeBondModule bond = new NativeBondModule(address(str), judge, publisher, 0.1 ether, DAY, kinds);
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.bond = address(bond); ri.observer = judge; ri.cureWindow = DAY;
        vm.prank(coord);
        bytes32 r = str.openRound(callId, ri);
        bytes32 p = assentSigned(r, w1, w1Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        selectOne(r, p, T.Selection.DELIVERABLE, keccak256("list"));
        // no deposit: delivery is refused by the module, nothing is seated
        vm.expectRevert(NativeBondModule.NBM_Insufficient.selector);
        str.deliver(p);
        assertEq(uint8(status(swarmId, w1)), uint8(SAI.MemberStatus.NONE));
        vm.deal(w1, 1 ether);
        vm.prank(w1);
        bond.deposit{value: 0.1 ether}(r);
        str.deliver(p);
        assertEq(bond.lockedOf(p), 0.1 ether);
        vm.prank(w1);
        vm.expectRevert(NativeBondModule.NBM_Locked.selector);
        bond.reclaim(p);
        // an unknown breach kind is refused; a listed one waits out the objection window
        vm.prank(judge);
        vm.expectRevert(NativeBondModule.NBM_UnknownBreach.selector);
        bond.proposeSlash(p, keccak256("breach: poor quality"), keccak256("evidence"));
        vm.prank(judge);
        bond.proposeSlash(p, kinds[0], keccak256("evidence"));
        vm.expectRevert(NativeBondModule.NBM_ObjectionOpen.selector);
        bond.executeSlash(p);
        vm.warp(block.timestamp + DAY);
        uint256 before = publisher.balance;
        bond.executeSlash(p);
        assertEq(publisher.balance, before + 0.1 ether);
        assertEq(bond.lockedOf(p), 0);
        // the seat itself is the swarm's business: slashing did not touch it
        assertEq(uint8(status(swarmId, w1)), uint8(SAI.MemberStatus.ACTIVE));
    }

    function test_bondReleasedOnRetire() public {
        NativeBondModule bond = new NativeBondModule(address(str), judge, publisher, 0.1 ether, DAY, new bytes32[](0));
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.bond = address(bond);
        vm.prank(coord);
        bytes32 r = str.openRound(callId, ri);
        bytes32 p = assentSigned(r, w1, w1Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        selectOne(r, p, T.Selection.DELIVERABLE, keccak256("list"));
        vm.deal(w1, 1 ether);
        vm.prank(w1);
        bond.deposit{value: 0.1 ether}(r);
        str.deliver(p);
        vm.prank(coord);
        str.retireCall(callId);
        assertEq(bond.lockedOf(p), 0);
        vm.prank(w1);
        bond.reclaim(p);
        assertEq(w1.balance, 1 ether);
    }

    function test_adapterAuthorizationIsPerCall() public {
        // a rival opens a public call naming the same swarm as its sink: no seat without the swarm's authorization
        vm.prank(rival);
        bytes32 other = str.openCall(callInput(swarmId, T.Mandate.NONE, bytes32(0)));
        vm.prank(rival);
        bytes32 r = str.openRound(other, roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, rival, 0));
        bytes32 p = assentSigned(r, w1, w1Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        bytes32[] memory ids = new bytes32[](1); ids[0] = p;
        T.Selection[] memory sel = new T.Selection[](1); sel[0] = T.Selection.DELIVERABLE;
        vm.prank(rival);
        str.select(r, ids, sel, keccak256("rival list"));
        vm.expectRevert(SwarmPlacementAdapter.SPA_NotAuthorizedForCall.selector);
        str.deliver(p);
        // only the swarm's authority can authorize, and only for named roles and phases
        bytes32[] memory roles = new bytes32[](1); roles[0] = ROLE_WORKER;
        vm.prank(rival);
        vm.expectRevert(SwarmPlacementAdapter.SPA_NotSwarmAuthority.selector);
        sink.setCallAuthorization(swarmId, other, 0, roles, true);
        vm.prank(coord);
        sink.setCallAuthorization(swarmId, other, 0, roles, true);
        str.deliver(p);
        assertEq(uint8(status(swarmId, w1)), uint8(SAI.MemberStatus.ACTIVE));
        // the adapter accepts placings only from its kernel
        vm.expectRevert(SwarmPlacementAdapter.SPA_NotKernel.selector);
        sink.place(IPlacementSinkPlacing.make(other, p, swarmId, w2, ROLE_WORKER));
    }

    function test_interfaceIds() public view {
        assertTrue(str.supportsInterface(type(IRecruitmentRegistry).interfaceId));
        assertTrue(str.supportsInterface(0x01ffc9a7));
        assertFalse(str.supportsInterface(0xffffffff));
        assertEq(str.CLOCK_MODE(), "mode=timestamp");
    }
}

import {IPlacementSink} from "../assets/erc-8536/contracts/interfaces/IPlacementSink.sol";

library IPlacementSinkPlacing {
    function make(bytes32 callId, bytes32 placementId, bytes32 swarmId, address account, bytes32 roleId)
        internal pure returns (IPlacementSink.Placing memory p)
    {
        p.callId = callId; p.placementId = placementId; p.swarmId = swarmId; p.account = account; p.roleId = roleId;
    }
}
