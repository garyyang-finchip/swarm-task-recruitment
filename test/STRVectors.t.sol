// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import {STRTypes as T} from "../assets/erc-8536/contracts/STRTypes.sol";
import {RecruitmentRegistry} from "../assets/erc-8536/contracts/RecruitmentRegistry.sol";

/// Cross-implementation vectors (tools/vectors.js, ethers): the EIP-712 assent digest and the
/// sorted-pair action root, read from assets/erc-8536/vectors.
contract STRVectors is Test {
    function test_assentDigestMatchesEthers() public {
        string memory j = vm.readFile("assets/erc-8536/vectors/assent-digest.json");
        address registryAt = vm.parseJsonAddress(j, ".domain.verifyingContract");
        uint256 chainId = vm.parseJsonUint(j, ".domain.chainId");
        vm.chainId(chainId);
        RecruitmentRegistry impl = new RecruitmentRegistry();
        vm.etch(registryAt, address(impl).code);
        RecruitmentRegistry reg = RecruitmentRegistry(registryAt);
        T.AssentInput memory a;
        a.roundId = vm.parseJsonBytes32(j, ".value.roundId");
        a.roleId = vm.parseJsonBytes32(j, ".value.roleId");
        a.termsHash = vm.parseJsonBytes32(j, ".value.termsHash");
        a.dataHash = vm.parseJsonBytes32(j, ".value.dataHash");
        a.actionRoot = vm.parseJsonBytes32(j, ".value.actionRoot");
        a.bid = vm.parseJsonUint(j, ".value.bid");
        a.groupId = vm.parseJsonBytes32(j, ".value.groupId");
        a.groupSize = uint16(vm.parseJsonUint(j, ".value.groupSize"));
        a.expiresAt = uint64(vm.parseJsonUint(j, ".value.expiresAt"));
        a.revocable = vm.parseJsonBool(j, ".value.revocable");
        a.charterHash = vm.parseJsonBytes32(j, ".value.charterHash");
        a.charterDeadline = vm.parseJsonUint(j, ".value.charterDeadline");
        a.charterSig = vm.parseJsonBytes(j, ".value.charterSig");
        address account = vm.parseJsonAddress(j, ".value.account");
        uint256 deadline = vm.parseJsonUint(j, ".value.deadline");
        assertEq(reg.assentDigest(a, account, deadline), vm.parseJsonBytes32(j, ".digest"));
    }

    function test_actionRootMatchesEthers() public view {
        string memory j = vm.readFile("assets/erc-8536/vectors/action-root.json");
        bytes32[] memory refs = vm.parseJsonBytes32Array(j, ".actionRefs");
        bytes32[] memory leaves = vm.parseJsonBytes32Array(j, ".leaves");
        for (uint256 i = 0; i < refs.length; i++) assertEq(keccak256(abi.encodePacked(refs[i])), leaves[i]);
        bytes32 n01 = _pair(leaves[0], leaves[1]);
        assertEq(n01, vm.parseJsonBytes32(j, ".root2"));
        assertEq(_pair(n01, leaves[2]), vm.parseJsonBytes32(j, ".root3"));
        // verify ref 0 against root3 with its proof, the way authorizedFor does
        bytes32[] memory proof = vm.parseJsonBytes32Array(j, ".proofFor0In3");
        bytes32 node = leaves[0];
        for (uint256 i = 0; i < proof.length; i++) node = _pair(node, proof[i]);
        assertEq(node, vm.parseJsonBytes32(j, ".root3"));
    }

    function _pair(bytes32 a, bytes32 b) private pure returns (bytes32) {
        return a <= b ? keccak256(abi.encodePacked(a, b)) : keccak256(abi.encodePacked(b, a));
    }
}
