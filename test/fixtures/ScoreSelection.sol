// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import {ISelectionModule} from "../../assets/erc-8536/contracts/interfaces/IModules.sol";
import {IRecruitmentRegistry} from "../../assets/erc-8536/contracts/interfaces/IRecruitmentRegistry.sol";

/// A mutable score per account, standing in for a live reputation or rating source.
contract ScoreBoard {
    mapping(address => uint256) public score;
    function set(address account, uint256 value) external { score[account] = value; }
}

/// Ranks by score, highest first, ties by pool order. The scores are copied for the round at the
/// freeze and the ranking reads only the copy, so the order can be recomputed at any later time.
contract SnapshotScoreSelection is ISelectionModule {
    IRecruitmentRegistry public immutable registry;
    ScoreBoard public immutable board;
    mapping(bytes32 => mapping(bytes32 => uint256)) public frozenScore;   // roundId => placementId => score
    mapping(bytes32 => bool) public taken;

    error NotRegistry();
    error SnapshotTaken();
    error NoSnapshot();

    constructor(IRecruitmentRegistry registry_, ScoreBoard board_) { registry = registry_; board = board_; }

    function snapshot(bytes32 roundId, bytes32[] calldata pool) external returns (bytes32 inputsRoot) {
        if (msg.sender != address(registry)) revert NotRegistry();
        if (taken[roundId]) revert SnapshotTaken();
        taken[roundId] = true;
        uint256[] memory s = new uint256[](pool.length);
        for (uint256 i = 0; i < pool.length; i++) {
            s[i] = board.score(registry.getPlacement(pool[i]).account);
            frozenScore[roundId][pool[i]] = s[i];
        }
        inputsRoot = keccak256(abi.encodePacked(s));
    }

    function rank(bytes32 roundId, bytes32[] calldata pool) external view returns (bytes32[] memory ordered) {
        if (!taken[roundId]) revert NoSnapshot();
        uint256 n = pool.length;
        ordered = new bytes32[](n);
        uint256[] memory s = new uint256[](n);
        for (uint256 i = 0; i < n; i++) {
            uint256 v = frozenScore[roundId][pool[i]];
            uint256 j = i;
            while (j > 0 && s[j - 1] < v) { ordered[j] = ordered[j - 1]; s[j] = s[j - 1]; j--; }
            ordered[j] = pool[i]; s[j] = v;
        }
    }

    function supportsInterface(bytes4 id) external pure returns (bool) {
        return id == type(ISelectionModule).interfaceId || id == 0x01ffc9a7;
    }
}

/// The same ranking read live: it takes no snapshot and so does not conform. Used to show that the
/// round's recorded rank root exposes the divergence once the live scores move.
contract LiveScoreSelection is ISelectionModule {
    IRecruitmentRegistry public immutable registry;
    ScoreBoard public immutable board;

    constructor(IRecruitmentRegistry registry_, ScoreBoard board_) { registry = registry_; board = board_; }

    function snapshot(bytes32, bytes32[] calldata) external pure returns (bytes32) { return bytes32(0); }

    function rank(bytes32, bytes32[] calldata pool) external view returns (bytes32[] memory ordered) {
        uint256 n = pool.length;
        ordered = new bytes32[](n);
        uint256[] memory s = new uint256[](n);
        for (uint256 i = 0; i < n; i++) {
            uint256 v = board.score(registry.getPlacement(pool[i]).account);
            uint256 j = i;
            while (j > 0 && s[j - 1] < v) { ordered[j] = ordered[j - 1]; s[j] = s[j - 1]; j--; }
            ordered[j] = pool[i]; s[j] = v;
        }
    }

    function supportsInterface(bytes4 id) external pure returns (bool) {
        return id == type(ISelectionModule).interfaceId || id == 0x01ffc9a7;
    }
}

/// Returns an order that is not a permutation of the frozen pool: one id replaced by `foreign`, or,
/// when `foreign` is zero, the first id repeated in place of the last.
contract BadOrderSelection is ISelectionModule {
    bytes32 public foreign;
    function setForeign(bytes32 id) external { foreign = id; }
    function snapshot(bytes32, bytes32[] calldata) external pure returns (bytes32) { return bytes32(0); }
    function rank(bytes32, bytes32[] calldata pool) external view returns (bytes32[] memory ordered) {
        ordered = pool;
        ordered[pool.length - 1] = foreign == bytes32(0) ? pool[0] : foreign;
    }
    function supportsInterface(bytes4 id) external pure returns (bool) {
        return id == type(ISelectionModule).interfaceId || id == 0x01ffc9a7;
    }
}
