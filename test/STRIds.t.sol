// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import {IRecruitmentRegistry} from "../assets/erc-8536/contracts/interfaces/IRecruitmentRegistry.sol";
import {IPlacementSink} from "../assets/erc-8536/contracts/interfaces/IPlacementSink.sol";
import {IObligationSource, IScreeningModule, ISelectionModule, IBondModule} from "../assets/erc-8536/contracts/interfaces/IModules.sol";

/// Interface identifiers as the ERC text states them (ERC-165, Section 13).
contract STRIds is Test {
    function test_interfaceIdsMatchTheSpecification() public pure {
        assertEq(type(IRecruitmentRegistry).interfaceId, bytes4(0x79300075), "IRecruitmentRegistry");
        assertEq(type(IPlacementSink).interfaceId, bytes4(0x6840a6e6), "IPlacementSink");
        assertEq(type(IObligationSource).interfaceId, bytes4(0xd2c2a149), "IObligationSource");
        assertEq(type(IScreeningModule).interfaceId, bytes4(0x02a549eb), "IScreeningModule");
        assertEq(type(ISelectionModule).interfaceId, bytes4(0x3372a1f4), "ISelectionModule");
        assertEq(type(IBondModule).interfaceId, bytes4(0xfd390f1e), "IBondModule");
    }
}
