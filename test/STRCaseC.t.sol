// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import "./STRBase.t.sol";
import {SwarmDecisionAdapter} from "./fixtures/swarm-ai/adapters/SwarmDecisionAdapter.sol";
import {ACDFPolicyRegistry} from "./fixtures/acdf/ACDFPolicyRegistry.sol";
import {ACDFRegistry} from "./fixtures/acdf/ACDFRegistry.sol";
import {IACDFPolicyRegistry as FixturePolicies} from "./fixtures/acdf/interfaces/IACDFPolicyRegistry.sol";
import {IACDFRegistry} from "./fixtures/swarm-ai/adapters/interfaces/IACDFRegistry.sol";
import {ACDFTypes as A} from "./fixtures/swarm-ai/adapters/interfaces/ACDFTypes.sol";

/// The setting of case C: a swarm with a council of three verifiers as its AMEND authority, one call, and
/// five delivered placements (three verifiers, the worker Q, the reviewer R). Shared with STRReaffirm.
abstract contract STRCaseCSetup is STRBase {
    ACDFPolicyRegistry policies;
    ACDFRegistry acdf;
    SwarmDecisionAdapter council;
    IACDFRegistry dec;
    bytes32 swarmId;
    bytes32 callId;
    bytes32 roundId;
    bytes32 pq; bytes32 pr;

    function setUp() public override {
        super.setUp();
        policies = new ACDFPolicyRegistry();
        acdf = new ACDFRegistry(FixturePolicies(address(policies)));
        dec = IACDFRegistry(address(acdf));
        council = new SwarmDecisionAdapter(ISwarmRegistry(address(swarms)), IACDFRegistry(address(acdf)), ROLE_VERIFIER, 2, 3, DAY, 1 hours);

        SAI.SwarmSpec memory spec = researchSpec();
        spec.roles = new SAI.RoleSpec[](3);
        spec.roles[0] = role(ROLE_VERIFIER, 3, 3);
        spec.roles[1] = role(ROLE_WORKER, 1, 0);
        spec.roles[2] = role(ROLE_REVIEWER, 1, 1);
        spec.phases[0] = phase(SAI.Boundary.GATED, SAI.Admission.RECRUIT, C_COLLECTIVE);
        spec.authorities[uint256(SAI.DecisionPoint.AMEND)] = SAI.Authority({kind: SAI.AuthorityKind.ADDRESS, target: address(council), roleId: bytes32(0)});
        spec.minMembers = 5;
        swarmId = formSwarm(spec);

        T.CallInput memory ci = callInput(swarmId, T.Mandate.NONE, bytes32(0));
        ci.requirement = new T.RoleQuota[](3);
        ci.requirement[0] = quota(ROLE_VERIFIER, 3, 3); ci.requirement[1] = quota(ROLE_WORKER, 1, 0); ci.requirement[2] = quota(ROLE_REVIEWER, 1, 1);
        vm.prank(coord);
        callId = str.openCall(ci);
        authorizeSink(swarmId, callId, 0);
        T.RoundInput memory ri = roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0);
        ri.roles = ci.requirement;
        vm.prank(coord);
        roundId = str.openRound(callId, ri);

        bytes32 p1 = assentSigned(roundId, c1, c1Key, ROLE_VERIFIER, leaf(ACT_REVIEW), 0, swarmId);
        bytes32 p2 = assentSigned(roundId, c2, c2Key, ROLE_VERIFIER, leaf(ACT_REVIEW), 0, swarmId);
        bytes32 p3 = assentSigned(roundId, c3, c3Key, ROLE_VERIFIER, leaf(ACT_REVIEW), 0, swarmId);
        // Q (worker) authorizes internal review and raw-data reads; R (reviewer) authorizes internal review only
        pq = assentSigned(roundId, w1, w1Key, ROLE_WORKER, root2(ACT_REVIEW, ACT_DATA), 0, swarmId);
        pr = assentSigned(roundId, rv, rvKey, ROLE_REVIEWER, leaf(ACT_REVIEW), 0, swarmId);
        bytes32[] memory ids = new bytes32[](5); ids[0] = p1; ids[1] = p2; ids[2] = p3; ids[3] = pq; ids[4] = pr;
        T.Selection[] memory sel = new T.Selection[](5);
        for (uint256 i = 0; i < 5; i++) sel[i] = T.Selection.DELIVERABLE;
        vm.prank(coord);
        str.select(roundId, ids, sel, keccak256("coord's list"));
        for (uint256 i = 0; i < 5; i++) str.deliver(ids[i]);
        swarms.activate(swarmId);
        assertTrue(covered(callId));
    }

    function roster() internal view returns (address[] memory r) { r = new address[](3); r[0] = c1; r[1] = c2; r[2] = c3; }
}

/// Case C — the objective changes and one member does not follow. A council of three verifiers
/// (the swarm's AMEND authority through the collective-decision adapter) decides to turn the
/// internal study into a public, co-signed report: a material amendment. The reviewer R does not
/// accept the new commitment; the worker Q accepts new terms the coordinator offers. Three facts
/// hold at once: the decision is on record (Final, Binding, Decided Yes, consumer = the adapter),
/// R keeps its seat and its receipt, and R has no authorization for the new action. Also: a task version that comes
/// back to the old content does not revive an old assent, and a settled submission is unaffected.
contract STRCaseC is STRCaseCSetup {
    function test_C_decisionAmendsMaterially_RKeepsSeatWithoutNewAuthorization_QReaffirms() public {
        // C1 — the council decides: amend to charter v2 with a changed commitment (co-signed public report)
        bytes memory call = abi.encodeCall(ISwarmRegistry.amend, (swarmId, CHARTER2, "ipfs://charter-v2", bytes32(0), COMMIT2, false));
        bytes32 issueId = council.open(swarmId, SAI.DecisionPoint.AMEND, call, roster());
        vm.prank(c1); acdf.castBallot(issueId, 1, 0, true);
        vm.prank(c2); acdf.castBallot(issueId, 1, 0, true);
        acdf.settleRound(issueId);
        A.Result memory r = dec.getResult(issueId);
        A.Issue memory issue = dec.getIssue(issueId);
        assertEq(uint8(r.state), uint8(A.ProcedureState.Final));
        assertEq(uint8(r.outcomeType), uint8(A.OutcomeType.Decided));
        assertTrue(r.outcomeYes);
        assertEq(uint8(issue.effectClass), uint8(A.EffectClass.Binding));
        assertEq(uint8(r.effectClass), uint8(A.EffectClass.Binding));
        assertEq(issue.consumer, address(council));
        assertEq(issue.subject.dataHash, keccak256(abi.encode(SAI.DecisionPoint.AMEND, call, uint32(1), uint32(0))));
        uint32 before = swarms.getSwarm(swarmId).commitmentVersion;
        vm.prank(stranger);
        council.execute(issueId);   // the AMEND authority (the adapter) performs the recorded call
        SAI.Swarm memory s = swarms.getSwarm(swarmId);
        assertEq(s.charterHash, CHARTER2);
        assertEq(s.commitmentVersion, before + 1);    // material by construction: the commitment hash changed
        assertTrue(s.exitWindowUntil > block.timestamp);

        // C2 — R does not accept the new commitment: seat, contribution record and receipt stay as they were
        assertEq(uint8(status(swarmId, rv)), uint8(SAI.MemberStatus.ACTIVE));
        (,, uint32 rvCommit) = swarms.acceptedCharterOf(swarmId, rv);
        assertEq(rvCommit, before);
        assertTrue(str.seatHeld(pr));
        assertEq(uint8(placement(pr).state), uint8(T.PlacementState.DELIVERED));

        // C3 — the publishing endpoint asks: may R sign off the public report? No: not in R's action root,
        // and R's sink-side acceptance is not current either
        (bool ok, uint32 tv, bool current) = str.authorizedFor(pr, ACT_PUBLISH, noProof());
        assertFalse(ok); assertEq(tv, 1); assertFalse(current);
        // what R did authorize still stands
        (ok,, current) = str.authorizedFor(pr, ACT_REVIEW, noProof());
        assertTrue(ok); assertFalse(current);

        // C4 — Q accepts the new charter on the swarm; the coordinator offers Q new terms covering
        // publication against Q's terms version 1, and Q accepts exactly that offer
        vm.prank(w1);
        swarms.acceptCharter(swarmId, CHARTER2);
        vm.prank(coord);
        str.offerTerms(pq, 1, TERMS2, root2(ACT_PUBLISH, ACT_DATA));
        vm.prank(w1);
        str.reaffirm(pq, 1, TERMS2, root2(ACT_PUBLISH, ACT_DATA));
        (ok, tv, current) = str.authorizedFor(pq, ACT_PUBLISH, proofFor(ACT_DATA));
        assertTrue(ok); assertEq(tv, 2); assertTrue(current);
        // Q's authorization is a precondition, not the publisher's own permission: an endpoint still
        // decides on its own resource rights (modelled here by the endpoint consulting both answers)
        (bool okR,,) = str.authorizedFor(pr, ACT_PUBLISH, noProof());
        assertFalse(okR);
        // the reaffirmation did not touch the receipt's seat facts
        assertEq(placement(pq).seatEpoch, swarms.seatEpochOf(swarmId, w1));
        assertEq(uint8(placement(pq).kind), uint8(T.DeliveryKind.SEATED));
        // nobody may reaffirm for someone else
        vm.prank(w1);
        vm.expectRevert(STR_NotAccount.selector);
        str.reaffirm(pr, 1, TERMS2, root2(ACT_PUBLISH, ACT_REVIEW));

        // R may leave inside the exit window without consequence under the swarm's own rule; the receipt
        // then reports the seat as no longer held, and coverage drops
        vm.prank(rv);
        swarms.leave(swarmId);
        assertFalse(str.seatHeld(pr));
        assertFalse(covered(callId));
    }

    // ------------------------------------------------------------------ C-neg task version round trip

    function test_Cneg_versionRestoredToOldContentDoesNotReviveAnOldAssent_settledWorkUnaffected() public {
        // a second task, recruited at v1 with a pending deliverable assent
        uint256 id2 = mintTender(0.002 ether);
        taskRef = refOf(id2);
        bytes32 swarm2 = formSwarm(researchSpec());
        vm.prank(coord);
        bytes32 call2 = str.openCall(callInput(swarm2, T.Mandate.NONE, bytes32(0)));
        authorizeSink(swarm2, call2, 0);
        vm.prank(coord);
        bytes32 round2 = str.openRound(call2, roundInput(T.Intake.ROLLING, T.SelectorKind.ADDRESS, coord, 0));
        bytes32 pa = assentSigned(round2, w2, w2Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarm2);
        bytes32 pb = assentSigned(round2, w3, w3Key, ROLE_WORKER, leaf(ACT_REVIEW), 0, swarm2);
        selectOne(round2, pa, T.Selection.DELIVERABLE, keccak256("list"));
        selectOne(round2, pb, T.Selection.DELIVERABLE, keccak256("list"));
        str.deliver(pa);   // one worker seated under v1
        // a fulfillment is submitted against v1 before anything changes
        vm.prank(w2);
        uint256 sub = task.submitFulfillment(id2, keccak256("result v1"), "ipfs://result");
        // v2: the publisher changes the business text; v3: restores it (same content hash as v1)
        bytes32 v1Hash = task.taskOf(id2).taskHash;
        vm.startPrank(publisher);
        task.updateTask(id2, keccak256("td v2"), keccak256("task v2"));
        assertEq(task.taskOf(id2).version, 2);
        vm.expectRevert(STR_TaskMismatch.selector);
        str.openCall(callInput(swarm2, T.Mandate.NONE, bytes32(0)));   // the old reference no longer opens anything
        task.updateTask(id2, keccak256("td v1"), v1Hash);
        vm.stopPrank();
        assertEq(task.taskOf(id2).version, 3);
        assertEq(task.taskOf(id2).taskHash, v1Hash);
        // the pending assent was bound to version 1: content equality does not revive it
        vm.expectRevert(STR_TaskMismatch.selector);
        str.deliver(pb);
        // the delivered seat is a fact of the swarm registry and stays; the receipt stays; the call does not retire by itself
        assertTrue(str.seatHeld(pa));
        vm.prank(stranger);
        vm.expectRevert(STR_NoRetireCause.selector);
        str.retireCall(call2);
        // the settlement path of the earlier submission is the tender's own business and is untouched
        vm.prank(judge);
        task.acceptFulfillment(id2, sub);
        assertEq(uint8(task.submissionOf(id2, sub).status), uint8(ITaskTender.SubmissionStatus.Accepted));
        assertEq(task.submissionOf(id2, sub).taskVersion, 1);
        // a new recruitment binds the new version explicitly
        taskRef = refOf(id2);
        assertEq(taskRef.version, 3);
        vm.prank(coord);
        str.retireCall(call2);
        vm.prank(coord);
        bytes32 call3 = str.openCall(callInput(swarm2, T.Mandate.NONE, bytes32(0)));
        assertEq(str.getCall(call3).task.version, 3);
    }
}
