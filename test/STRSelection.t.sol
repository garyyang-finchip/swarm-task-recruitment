// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import "./STRBase.t.sol";
import {ScoreBoard, SnapshotScoreSelection, LiveScoreSelection, BadOrderSelection} from "./fixtures/ScoreSelection.sol";

/// A ranking must be reproducible after the fact. The module ranks exactly the pool frozen at
/// closeIntake, on inputs it committed to at the freeze; the round records the pool root, the inputs
/// root and the rank root, so a verifier can recompute the order later and check it against the record.
contract STRSelection is STRBase {
    bytes32 swarmId;
    bytes32 callId;
    ScoreBoard board;

    function setUp() public override {
        super.setUp();
        swarmId = formSwarm(researchSpec());
        vm.prank(coord);
        callId = str.openCall(callInput(swarmId, T.Mandate.NONE, bytes32(0)));
        authorizeSink(swarmId, callId, 0);
        board = new ScoreBoard();
    }

    /// One worker seat, three worker candidates.
    function openRanked(address module) internal returns (bytes32 r, bytes32 p1, bytes32 p2, bytes32 p3) {
        T.RoundInput memory ri = roundInput(T.Intake.BATCH, T.SelectorKind.MODULE, module, 0);
        ri.roles = new T.RoleQuota[](1);
        ri.roles[0] = quota(ROLE_WORKER, 1, 1);
        vm.prank(coord);
        r = str.openRound(callId, ri);
        p1 = assentSigned(r, w1, w1Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        p2 = assentSigned(r, w2, w2Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
        p3 = assentSigned(r, w3, w3Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarmId);
    }

    function test_snapshotModuleRanksOnTheInputsFrozenWithThePool() public {
        SnapshotScoreSelection m = new SnapshotScoreSelection(str, board);
        (bytes32 r, bytes32 p1, bytes32 p2, bytes32 p3) = openRanked(address(m));
        board.set(w1, 10); board.set(w2, 30); board.set(w3, 20);
        vm.prank(coord);
        str.closeIntake(r);
        bytes32[] memory pool = str.poolOf(r);
        uint256[] memory frozen = new uint256[](3); frozen[0] = 10; frozen[1] = 30; frozen[2] = 20;
        assertEq(str.getRound(r).inputsRoot, keccak256(abi.encodePacked(frozen)));
        // nobody else can retake the snapshot
        vm.expectRevert(SnapshotScoreSelection.NotRegistry.selector);
        m.snapshot(r, pool);
        // the live scores move after the freeze; the selection follows the frozen ones
        board.set(w1, 99); board.set(w2, 0);
        str.selectByModule(r);
        assertEq(uint8(placement(p2).selection), uint8(T.Selection.DELIVERABLE));
        assertEq(uint8(placement(p3).selection), uint8(T.Selection.WAITLISTED));
        assertEq(uint8(placement(p1).selection), uint8(T.Selection.WAITLISTED));
        // a verifier recomputes the order much later, after more changes, and matches the record
        vm.warp(block.timestamp + 30 * DAY);
        board.set(w3, 1000);
        bytes32[] memory again = m.rank(r, str.poolOf(r));
        assertEq(keccak256(abi.encodePacked(again)), str.getRound(r).rankRoot);
        assertEq(again[0], p2); assertEq(again[1], p3); assertEq(again[2], p1);
        T.Round memory rd = str.getRound(r);
        assertEq(placement(p2).ruleRef, keccak256(abi.encode(address(m), rd.poolRoot, rd.inputsRoot)));
    }

    /// A module that reads live data cannot be recomputed later; the recorded rank root is what
    /// exposes it: the order it gives once the data moved no longer hashes to the record.
    function test_liveModuleDivergenceShowsAgainstTheRankRoot() public {
        LiveScoreSelection m = new LiveScoreSelection(str, board);
        (bytes32 r, , bytes32 p2, ) = openRanked(address(m));
        board.set(w1, 10); board.set(w2, 30); board.set(w3, 20);
        vm.prank(coord);
        str.closeIntake(r);
        str.selectByModule(r);
        assertEq(uint8(placement(p2).selection), uint8(T.Selection.DELIVERABLE));
        bytes32 recorded = str.getRound(r).rankRoot;
        assertEq(keccak256(abi.encodePacked(m.rank(r, str.poolOf(r)))), recorded);
        board.set(w1, 99);
        assertTrue(keccak256(abi.encodePacked(m.rank(r, str.poolOf(r)))) != recorded);
    }

    /// The module ranks the pool as frozen, not as it stands at selection: an assent that expires
    /// between the freeze and the selection stays in the ranked pool and is passed over by the quotas.
    function test_rankRunsOnTheFrozenPool_expiredAssentPassedOver() public {
        AscendingBidSelection ranked = new AscendingBidSelection(IRecruitmentRegistry(address(str)));
        T.RoundInput memory ri = roundInput(T.Intake.BATCH, T.SelectorKind.MODULE, address(ranked), 0);
        ri.roles = new T.RoleQuota[](1);
        ri.roles[0] = quota(ROLE_WORKER, 1, 1);
        vm.prank(coord);
        bytes32 r = str.openRound(callId, ri);
        // the lowest ask expires first
        T.AssentInput memory a = baseAssent(r, ROLE_WORKER, leaf(ACT_REVIEW), 1);
        a.charterHash = swarms.getSwarm(swarmId).charterHash;
        a.charterDeadline = block.timestamp + 30 * DAY;
        a.charterSig = signJoin(swarmId, w1, w1Key, ROLE_WORKER, a.charterHash, a.charterDeadline);
        a.expiresAt = uint64(block.timestamp) + 1 hours;
        vm.prank(w1);
        bytes32 p1 = str.assent(a);
        bytes32 p2 = assentSigned(r, w2, w2Key, ROLE_WORKER, leaf(ACT_REVIEW), 2, swarmId);
        vm.prank(coord);
        str.closeIntake(r);
        bytes32[] memory frozen = str.poolOf(r);
        assertEq(frozen.length, 2);
        vm.warp(block.timestamp + 2 hours);
        assertEq(str.poolOf(r).length, 2);                       // still the frozen pool
        str.selectByModule(r);
        assertEq(uint8(placement(p1).selection), uint8(T.Selection.NONE));       // passed over
        assertEq(uint8(placement(p2).selection), uint8(T.Selection.DELIVERABLE)); // the quota goes to the next
        assertEq(str.getRound(r).rankRoot, keccak256(abi.encodePacked(ranked.rank(r, frozen))));
    }

    function test_moduleOrderMustPermuteTheFrozenPool() public {
        BadOrderSelection m = new BadOrderSelection();
        (bytes32 r, , , ) = openRanked(address(m));
        vm.prank(coord);
        str.closeIntake(r);
        vm.expectRevert(STR_ModuleOrder.selector);               // the first id twice
        str.selectByModule(r);
        m.setForeign(keccak256("not in the pool"));
        vm.expectRevert(STR_ModuleOrder.selector);               // an id from outside the pool
        str.selectByModule(r);
    }
}
