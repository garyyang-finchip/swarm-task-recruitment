// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import "forge-std/Test.sol";

import {STRTypes as T} from "../assets/erc-8536/contracts/STRTypes.sol";
import "../assets/erc-8536/contracts/STRErrors.sol";
import {RecruitmentRegistry} from "../assets/erc-8536/contracts/RecruitmentRegistry.sol";
import {IRecruitmentRegistry} from "../assets/erc-8536/contracts/interfaces/IRecruitmentRegistry.sol";
import {SwarmPlacementAdapter} from "../assets/erc-8536/contracts/adapters/SwarmPlacementAdapter.sol";
import {TaskTenderSource} from "../assets/erc-8536/contracts/adapters/TaskTenderSource.sol";
import {AscendingBidSelection} from "../assets/erc-8536/contracts/modules/AscendingBidSelection.sol";
import {ListScreen} from "../assets/erc-8536/contracts/modules/ListScreen.sol";
import {NativeBondModule} from "../assets/erc-8536/contracts/modules/NativeBondModule.sol";
import {ISwarmKernel as K} from "../assets/erc-8536/contracts/vendored/ISwarmKernel.sol";

import {SAITypes as SAI} from "./fixtures/swarm-ai/SAITypes.sol";
import {SwarmRegistry} from "./fixtures/swarm-ai/SwarmRegistry.sol";
import {ISwarmRegistry} from "./fixtures/swarm-ai/interfaces/ISwarmRegistry.sol";
import {TaskToken} from "./fixtures/task-token/TaskToken.sol";
import {ITaskTender} from "./fixtures/task-token/interfaces/ITaskTender.sol";
import {ITaskToken} from "./fixtures/task-token/interfaces/ITaskToken.sol";

/// Shared fixtures: the real swarm registry and the real task tender kernel (vendored), the STR
/// kernel with its placement adapter and task source, and a cast of keyed accounts.
abstract contract STRBase is Test {
    SwarmRegistry swarms;
    TaskToken task;
    RecruitmentRegistry str;
    SwarmPlacementAdapter sink;
    TaskTenderSource source;

    address publisher = makeAddr("publisher");   // task owner and update authority
    address judge = makeAddr("judge");           // task acceptance authority
    address coord;  uint256 coordKey;            // recruiter and swarm initiator
    address rival = makeAddr("rival");           // an independent organizer
    address w1; uint256 w1Key;
    address w2; uint256 w2Key;
    address w3; uint256 w3Key;
    address rv; uint256 rvKey;                   // reviewer
    address rv2; uint256 rv2Key;
    address c1; uint256 c1Key;                   // verifiers (council)
    address c2; uint256 c2Key;
    address c3; uint256 c3Key;
    address stranger = makeAddr("stranger");

    bytes32 constant ROLE_WORKER = keccak256("sai.role.worker");
    bytes32 constant ROLE_REVIEWER = keccak256("sai.role.reviewer");
    bytes32 constant ROLE_VERIFIER = keccak256("sai.role.verifier");
    bytes32 constant P_SHARED = keccak256("sai.payoff.shared");
    bytes32 constant T_PARTITIONED = keccak256("sai.topology.partitioned");
    bytes32 constant T_REDUNDANT = keccak256("sai.topology.redundant");
    bytes32 constant C_LEADER = keccak256("sai.coordination.leader");
    bytes32 constant C_COLLECTIVE = keccak256("sai.coordination.collective");
    bytes32 constant ORIGIN_TASK = keccak256("sai.origin.task");

    bytes32 constant CHARTER1 = keccak256("charter v1");
    bytes32 constant CHARTER2 = keccak256("charter v2");
    bytes32 constant COMMIT1 = keccak256("commitment v1");
    bytes32 constant COMMIT2 = keccak256("commitment v2");
    bytes32 constant OBJECTIVE1 = keccak256("objective v1");
    bytes32 constant POLICY1 = keccak256("policy v1");
    bytes32 constant TERMS1 = keccak256("terms v1");
    bytes32 constant TERMS2 = keccak256("terms v2 (public report, named authors)");
    bytes32 constant REQ1 = keccak256("requirement v1");
    bytes32 constant ACT_REVIEW = keccak256("review:internal");
    bytes32 constant ACT_PUBLISH = keccak256("publish:signoff");
    bytes32 constant ACT_DATA = keccak256("data:read-raw");

    uint64 constant DAY = 86400;
    uint64 constant HOUR = 3600;

    uint256 tokenId;
    T.TaskRef taskRef;

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        (coord, coordKey) = makeAddrAndKey("coord");
        (w1, w1Key) = makeAddrAndKey("w1");
        (w2, w2Key) = makeAddrAndKey("w2");
        (w3, w3Key) = makeAddrAndKey("w3");
        (rv, rvKey) = makeAddrAndKey("rv");
        (rv2, rv2Key) = makeAddrAndKey("rv2");
        (c1, c1Key) = makeAddrAndKey("c1");
        (c2, c2Key) = makeAddrAndKey("c2");
        (c3, c3Key) = makeAddrAndKey("c3");

        swarms = new SwarmRegistry(new bytes32[](0), new address[](0));
        task = new TaskToken("Task Tender", "TASK");
        str = new RecruitmentRegistry();
        sink = new SwarmPlacementAdapter(address(str), K(address(swarms)));
        source = new TaskTenderSource();

        tokenId = mintTender(0.01 ether);
        taskRef = refOf(tokenId);
    }

    // ------------------------------------------------------------------ task

    function mintTender(uint256 reward) internal returns (uint256 id) {
        ITaskTender.TenderTerms memory terms = ITaskTender.TenderTerms({
            asset: address(0), rewardPerCompletion: reward, maxCompletions: 1, submitBy: 0,
            settleBy: uint64(block.timestamp + 60 * DAY), epochLength: 0, maxCompletionsPerEpoch: 0, judgmentWindow: 7 * DAY
        });
        vm.deal(publisher, 10 ether);
        vm.startPrank(publisher);
        id = task.mintTask(publisher, publisher, judge, keccak256("td v1"), keccak256("task v1"), "ipfs://task-v1", terms);
        task.fundTask{value: reward}(id, reward);
        vm.stopPrank();
    }

    function refOf(uint256 id) internal view returns (T.TaskRef memory r) {
        ITaskToken.TaskBinding memory b = task.taskOf(id);
        r = T.TaskRef({chainId: block.chainid, target: address(task), id: id, version: b.version, taskHash: b.taskHash});
    }

    // ------------------------------------------------------------------ swarm spec builders

    function allAddress(address a) internal view returns (SAI.Authority[] memory auths) {
        auths = new SAI.Authority[](SAI.DECISION_POINTS);
        for (uint256 i = 0; i < SAI.DECISION_POINTS; i++) {
            auths[i] = SAI.Authority({kind: SAI.AuthorityKind.ADDRESS, target: a, roleId: bytes32(0)});
        }
        auths[uint256(SAI.DecisionPoint.ADMIT)] = SAI.Authority({kind: SAI.AuthorityKind.ADDRESS, target: address(sink), roleId: bytes32(0)});
    }

    function role(bytes32 id, uint32 min, uint32 max) internal pure returns (SAI.RoleSpec memory) {
        return SAI.RoleSpec({roleId: id, min: min, max: max, eligibility: address(0), selfJoin: false});
    }

    function phase(SAI.Boundary boundary, SAI.Admission admission, bytes32 coordination) internal pure returns (SAI.PhaseSpec memory) {
        return SAI.PhaseSpec({
            name: bytes32("phase"), payoff: P_SHARED, topology: T_PARTITIONED, coordination: coordination,
            boundary: boundary, admission: admission, inputWindow: 0, descriptorHash: bytes32(0)
        });
    }

    /// Two workers and one independent reviewer; every decision point held by coord but ADMIT,
    /// which the placement adapter holds. Activation when the roster thresholds hold.
    function researchSpec() internal view returns (SAI.SwarmSpec memory spec) {
        spec.roles = new SAI.RoleSpec[](2);
        spec.roles[0] = role(ROLE_WORKER, 2, 0);
        spec.roles[1] = role(ROLE_REVIEWER, 1, 1);
        spec.phases = new SAI.PhaseSpec[](1);
        spec.phases[0] = phase(SAI.Boundary.GATED, SAI.Admission.RECRUIT, C_LEADER);
        spec.authorities = allAddress(coord);
        spec.activation = SAI.Activation.ROSTER_MET;
        spec.contributions = SAI.Contributions.MEMBERS;
        spec.minMembers = 3;
        spec.maxMembers = 0;
        spec.recruitmentWindow = 7 * DAY;
        spec.maxDuration = 60 * DAY;
        spec.inactivityTimeout = 0;
        spec.ineligibleGrace = DAY;
        spec.settlementWindow = DAY;
        spec.amendmentExitWindow = 2 * DAY;
    }

    function objective() internal view returns (SAI.ObjectiveInput memory o) {
        o.objectiveHash = OBJECTIVE1;
        o.kind = SAI.ObjectiveKind.TERMINAL;
        o.acceptanceAuthority = judge;
        o.obligation = SAI.ExternalRef({chainId: block.chainid, target: address(task), id: tokenId});
        o.milestoneCount = 0;
    }

    function formSwarm(SAI.SwarmSpec memory spec) internal returns (bytes32 id) {
        vm.prank(coord);
        id = swarms.form(spec, CHARTER1, COMMIT1, "ipfs://charter-v1", bytes32(0),
                         SAI.Origin({kind: ORIGIN_TASK, ref: bytes32(tokenId)}), objective());
    }

    // ------------------------------------------------------------------ STR builders

    function quota(bytes32 roleId, uint32 min, uint32 max) internal pure returns (T.RoleQuota memory) {
        return T.RoleQuota({roleId: roleId, min: min, max: max});
    }

    function researchRequirement() internal pure returns (T.RoleQuota[] memory q) {
        q = new T.RoleQuota[](2);
        q[0] = quota(ROLE_WORKER, 2, 0);
        q[1] = quota(ROLE_REVIEWER, 1, 1);
    }

    function callInput(bytes32 swarmId, T.Mandate mandate, bytes32 mandateId) internal view returns (T.CallInput memory ci) {
        ci.task = taskRef; ci.source = address(source); ci.mandate = mandate; ci.mandateId = mandateId;
        ci.sink = address(sink); ci.swarmId = swarmId; ci.requirementHash = REQ1;
        ci.requirement = researchRequirement(); ci.uri = "ipfs://call";
    }

    function roundInput(T.Intake intake, T.SelectorKind kind, address selector, uint32 phase_) internal view returns (T.RoundInput memory ri) {
        ri.policyHash = POLICY1; ri.termsHash = TERMS1; ri.intake = intake; ri.selectorKind = kind; ri.selector = selector;
        ri.screen = address(0); ri.bond = address(0); ri.observer = address(0);
        ri.assentUntil = uint64(block.timestamp) + 3 * DAY; ri.deliverUntil = uint64(block.timestamp) + 10 * DAY;
        ri.cureWindow = DAY; ri.phase = phase_;
        ri.roles = researchRequirement();
    }

    function authorizeSink(bytes32 swarmId, bytes32 callId, uint32 phase_) internal {
        bytes32[] memory roles = new bytes32[](3);
        roles[0] = ROLE_WORKER; roles[1] = ROLE_REVIEWER; roles[2] = ROLE_VERIFIER;
        vm.prank(coord);
        sink.setCallAuthorization(swarmId, callId, phase_, roles, true);
    }

    /// An assent with the account's signed charter acceptance carried along (atomic delivery).
    function assentSigned(bytes32 roundId, address who, uint256 key, bytes32 roleId, bytes32 actionRoot, uint256 bid, bytes32 swarmId)
        internal returns (bytes32 placementId)
    {
        T.AssentInput memory a = baseAssent(roundId, roleId, actionRoot, bid);
        a.charterHash = swarms.getSwarm(swarmId).charterHash;
        a.charterDeadline = block.timestamp + 30 * DAY;
        a.charterSig = signJoin(swarmId, who, key, roleId, a.charterHash, a.charterDeadline);
        vm.prank(who);
        placementId = str.assent(a);
    }

    /// An assent whose member side is given on the swarm itself (applyToJoin) rather than carried.
    function assentApplied(bytes32 roundId, address who, bytes32 roleId, bytes32 actionRoot, uint256 bid, bytes32 swarmId)
        internal returns (bytes32 placementId)
    {
        bytes32 charter = swarms.getSwarm(swarmId).charterHash;
        vm.prank(who);
        swarms.applyToJoin(swarmId, roleId, charter);
        T.AssentInput memory a = baseAssent(roundId, roleId, actionRoot, bid);
        vm.prank(who);
        placementId = str.assent(a);
    }

    function baseAssent(bytes32 roundId, bytes32 roleId, bytes32 actionRoot, uint256 bid) internal view returns (T.AssentInput memory a) {
        a.roundId = roundId; a.roleId = roleId; a.termsHash = TERMS1; a.dataHash = keccak256(abi.encode("application", roleId, bid));
        a.actionRoot = actionRoot; a.bid = bid; a.groupId = bytes32(0); a.groupSize = 0;
        a.expiresAt = uint64(block.timestamp) + 5 * DAY; a.revocable = true;
    }

    function signJoin(bytes32 swarmId, address who, uint256 key, bytes32 roleId, bytes32 charterHash, uint256 deadline)
        internal view returns (bytes memory)
    {
        bytes32 digest = swarms.joinDigest(swarmId, who, roleId, charterHash, deadline);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    function selectOne(bytes32 roundId, bytes32 placementId, T.Selection s, bytes32 ruleRef) internal {
        bytes32[] memory ids = new bytes32[](1); ids[0] = placementId;
        T.Selection[] memory sel = new T.Selection[](1); sel[0] = s;
        vm.prank(coord);
        str.select(roundId, ids, sel, ruleRef);
    }

    // ------------------------------------------------------------------ Merkle action roots (sorted pairs)

    function leaf(bytes32 ref) internal pure returns (bytes32) { return keccak256(abi.encodePacked(ref)); }

    function pair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a <= b ? keccak256(abi.encodePacked(a, b)) : keccak256(abi.encodePacked(b, a));
    }

    function root2(bytes32 a, bytes32 b) internal pure returns (bytes32) { return pair(leaf(a), leaf(b)); }

    function proofFor(bytes32 other) internal pure returns (bytes32[] memory p) { p = new bytes32[](1); p[0] = leaf(other); }

    function noProof() internal pure returns (bytes32[] memory p) { p = new bytes32[](0); }

    // ------------------------------------------------------------------ reads

    function status(bytes32 swarmId, address a) internal view returns (SAI.MemberStatus s) { (s,) = swarms.memberStatus(swarmId, a); }

    function placement(bytes32 id) internal view returns (T.Placement memory) { return str.getPlacement(id); }

    function covered(bytes32 callId) internal view returns (bool m) { (m,) = str.coverageMet(callId); }
}
