# Sepolia evidence run — Swarm Task Recruitment reference implementation (revision 3)

Chain: Sepolia (chain id 11155111). Deployer: [`0x7aef15A03b0dFE6992418Becd45C4DF693e10a37`](https://sepolia.etherscan.io/address/0x7aef15A03b0dFE6992418Becd45C4DF693e10a37). Blocks 12366107–12367141, 99 transactions and 49 reads, 188,561,030 gas in total. 91 transactions succeeded (status 1), 7 were refused by the contracts as the step required (status 0, marked "refused" below, with the revert selector read back by replaying the call at the block), and one transaction reverted for a reason outside the contracts under test (marked "incident" below and described under *Relay incident*); apart from the recovery steps described there, nothing was retried, replaced or skipped.

The run deploys the reference contracts of revision 3 (`assets/erc-8536/contracts`) and executes the four end-to-end cases of the test suite (`test/STRCaseA.t.sol` … `test/STRCaseD.t.sol`), then segment R2: the two refusals revision 2 introduced (`test_depositByThirdPartyRefused`, `test_assentBySigWithWrongCharterSigRefused` in `test/STRKernel.t.sol`) on a bonded round of the Case A call, and segment R3: the two refusals revision 3 introduced (a reaffirmation nobody offered, `test_workerCannotWriteItselfNewTerms`, and an offer against a replaced terms version, `test_onlyTheRecruiterOffers_acceptanceMustMatchTheOffer` in `test/STRReaffirm.t.sol`), against the **live** ERC-8447 swarm registry, the **live** ERC-8436 registry and the **live** ERC-8414 task token on Sepolia, with the same step list that `tools/sepolia/run.js` runs against a local node (`tools/sepolia/rehearse.sh`). Machine-readable record: `deployments/sepolia-r3.json`; per-batch receipts: `deployments/sepolia-r3/receipts-*.json`; the signed transactions as broadcast: `deployments/sepolia-r3/batch-*.json`. The revision-2 run (registry `0x51592Eba5fdb535B50DaBd59Ff9FD957c9FF8292`) is kept as `deployments/sepolia-r2.json`, `deployments/sepolia-r2/` and `docs/sepolia-evidence-r2.md`. The revision-1 run (registry `0x4CE863b29b5ff467BE3A2008774c275d711A5604`) is kept as `deployments/sepolia.json`, `deployments/sepolia/` and `docs/sepolia-evidence-r1.md`.

Sepolia runs the Glamsterdam fork (since 2026-10-06), whose state-creation repricing (EIP-8037) makes every deployment and every fresh storage write several times more expensive than on a pre-Glamsterdam node. The "ratio" column compares each transaction's gas with the same step on the local rehearsal chain (Cancun pricing); the gas limits were set to twelve times the rehearsal usage for that reason.

## Contracts

| Contract | Address | Deployment | Gas |
|---|---|---|---|
| PlacementLib | [`0x4940E615d74758c921757b1622D09043924629Af`](https://sepolia.etherscan.io/address/0x4940E615d74758c921757b1622D09043924629Af) | [`0x6a25eb70…a3cddf`](https://sepolia.etherscan.io/tx/0x6a25eb705508437ac426178bd56b04f24c5941ae6f7af43868f088bba3a3cddf) (block 12366114) | 16,167,003 |
| RecruitmentRegistry | [`0x78c96BD77944a10a2E964AC7B9D977D0d6070d99`](https://sepolia.etherscan.io/address/0x78c96BD77944a10a2E964AC7B9D977D0d6070d99) | [`0xc921ea63…e021d4`](https://sepolia.etherscan.io/tx/0xc921ea63702647416bcba40e7bdb025bcfa446888b7bdc5cc1418bfc3fe021d4) (block 12366115) | 34,652,160 |
| SwarmPlacementAdapter | [`0x7Ef5687997Bdb7a52FC337C119C51064D7b8BFd2`](https://sepolia.etherscan.io/address/0x7Ef5687997Bdb7a52FC337C119C51064D7b8BFd2) | [`0xcc3e7e02…3a6b5b`](https://sepolia.etherscan.io/tx/0xcc3e7e02ae05ce8002c6eb1aa835d4f7a25b2665d312034b23aad84cd63a6b5b) (block 12366116) | 9,491,045 |
| TaskTenderSource | [`0x7C154e5cD6d8a75F05f1CBEBC431B8Ee19b0EA87`](https://sepolia.etherscan.io/address/0x7C154e5cD6d8a75F05f1CBEBC431B8Ee19b0EA87) | [`0x927bc9c8…3d53e9`](https://sepolia.etherscan.io/tx/0x927bc9c8dcad1089bfc771a1ae435ba8f8ee2a05569e81b5a4d094c2273d53e9) (block 12366117) | 1,771,187 |
| AscendingBidSelection | [`0x757D6DaaB993A187026033bd2cC711765cf71950`](https://sepolia.etherscan.io/address/0x757D6DaaB993A187026033bd2cC711765cf71950) | [`0xdad3b20b…9bee6e`](https://sepolia.etherscan.io/tx/0xdad3b20bc224589586b8ac8d411fcbcd16426ae94c18d4d318b5de27be9bee6e) (block 12366118) | 3,085,318 |
| SwarmDecisionAdapter (council, 2 of 3) | [`0x7e153FCEDcCa31a4C4BBc66098007E8f24fd1Eb0`](https://sepolia.etherscan.io/address/0x7e153FCEDcCa31a4C4BBc66098007E8f24fd1Eb0) | [`0xbd351c11…db4b6f`](https://sepolia.etherscan.io/tx/0xbd351c113365933db382775f1238b3e8109013e2050832cee06c6e4675db4b6f) (block 12366119) | 19,268,085 |
| NativeBondModule | [`0x6Ba5538944Eea6a63e0A50599163CAA00bAa1ff8`](https://sepolia.etherscan.io/address/0x6Ba5538944Eea6a63e0A50599163CAA00bAa1ff8) | [`0x836899e9…d8c5b7`](https://sepolia.etherscan.io/tx/0x836899e94a23b9288d0815cd49a6fc23a86ad096ac645b1c30c57da821d8c5b7) (block 12367122) | 4,804,042 |

Compiler: solc 0.8.24+commit.e11b9ed9, optimizer enabled (runs 1), via-IR, EVM version cancun, metadata hash ipfs — the settings of `foundry.toml`. `RecruitmentRegistry` is linked against `PlacementLib`. `SwarmPlacementAdapter` takes the recruitment registry and the ERC-8447 registry; `TaskTenderSource` is stateless; `AscendingBidSelection` takes the recruitment registry; the decision adapter (the ERC-8447 reference council, 2 of 3) is the AMEND authority of the Case C swarm. `NativeBondModule` takes the recruitment registry, the breach authority and the beneficiary (both the deployer), a requirement of 0.001 ETH, a one-hour objection window and one enumerated breach kind.

Live dependencies: ERC-8447 `SwarmRegistry` [`0x2C1065a0a892619c1c4288abaf319326C303a1bc`](https://sepolia.etherscan.io/address/0x2C1065a0a892619c1c4288abaf319326C303a1bc), ERC-8436 `ACDFRegistry` [`0x3bE57E74f2E7c280073b6B16A1Db3F562758dB01`](https://sepolia.etherscan.io/address/0x3bE57E74f2E7c280073b6B16A1Db3F562758dB01), ERC-8414 `TaskToken` [`0xA62059A498E40C4Ae4aF926E2B00C1Ff122bDdb7`](https://sepolia.etherscan.io/address/0xA62059A498E40C4Ae4aF926E2B00C1Ff122bDdb7) (the task is token `56`, task hash `0x7f88af9c5949dac2096630a39e7b04d1bd6f285ac1ee2041f0cdde82cc06685e`).

## Accounts

| Role in the run | Address |
|---|---|
| deployer, task publisher (`deployer`) | [`0x7aef15A03b0dFE6992418Becd45C4DF693e10a37`](https://sepolia.etherscan.io/address/0x7aef15A03b0dFE6992418Becd45C4DF693e10a37) |
| coordinator (initiator of both swarms, call holder) (`coord`) | [`0x9775b9739302A7591bfa57DBC047706624afc780`](https://sepolia.etherscan.io/address/0x9775b9739302A7591bfa57DBC047706624afc780) |
| rival (self-declared mandate, refused) (`rival`) | [`0xf9eC1152c500B890e295721E43EF8e3D96E6548D`](https://sepolia.etherscan.io/address/0xf9eC1152c500B890e295721E43EF8e3D96E6548D) |
| worker 1 (expiring offer; Q in Case C) (`w1`) | [`0xdC9b65672d5d0F3c417084b60b260c6856fa4E80`](https://sepolia.etherscan.io/address/0xdC9b65672d5d0F3c417084b60b260c6856fa4E80) |
| worker 2 (leaves; substitution target) (`w2`) | [`0x7a475a6c0f6C55951E0Ce65d9f60AD8824a8B323`](https://sepolia.etherscan.io/address/0x7a475a6c0f6C55951E0Ce65d9f60AD8824a8B323) |
| worker 3 (backfill; refused substitute) (`w3`) | [`0xD9431DFC3B3f023d73b677E73e7250256932ADDf`](https://sepolia.etherscan.io/address/0xD9431DFC3B3f023d73b677E73e7250256932ADDf) |
| council member 1 (INCUMBENT in Case D; verifier in Case C) (`c1`) | [`0xe5646f14eaF33Bd36407032b0030da8115445b58`](https://sepolia.etherscan.io/address/0xe5646f14eaF33Bd36407032b0030da8115445b58) |
| council member 2 / verifier (`c2`) | [`0x0f8a68452EFA0397700bffC437873f16aC903812`](https://sepolia.etherscan.io/address/0x0f8a68452EFA0397700bffC437873f16aC903812) |
| council member 3 / verifier (`c3`) | [`0xa9bC51190CB9BfE2C7Ff107463CD12BB4172b8D9`](https://sepolia.etherscan.io/address/0xa9bC51190CB9BfE2C7Ff107463CD12BB4172b8D9) |
| reviewer (lapses; R in Case C; refused self-grant in segment R3) (`rv`) | [`0x78896013c2a55B8E00d2b482749Be51Ef7850a82`](https://sepolia.etherscan.io/address/0x78896013c2a55B8E00d2b482749Be51Ef7850a82) |
| reviewer 2 (substitute) (`rv2`) | [`0x11a2194EA8219C666602599F57Fb28ACd33130b2`](https://sepolia.etherscan.io/address/0x11a2194EA8219C666602599F57Fb28ACd33130b2) |
| bonded candidate (segment R2) (`b1`) | [`0x52CAB65c752fc849060493D0Ae7c1315eaCC9f47`](https://sepolia.etherscan.io/address/0x52CAB65c752fc849060493D0Ae7c1315eaCC9f47) |

## Identifiers

| Item | Value |
|---|---|
| Case A swarm | `0x7d507c897d93d0ce3300ac87e5ee557fafd9f9a3da62e97b66dac17e204dfda2` |
| Case A call | `0xf0cf4e5f3bf8045ed6623e2e0c5c1f9bce7378cf42bc97cbc6691e5060886e69` |
| Case A second call (same task, legitimate) | `0xf1800519c54855279eb338cb8ef0b337a0a0816e4e4a754b77ebfce5dde3abdc` |
| Case A round 1 (BATCH, ascending bid) | `0x3518eac964b86f59eb08362d076f9866cc86adc5843a24711027ad804b7b98e6` — pool root `0x11431e28e65c0b154d645c8316fbdd330eff0abdd1975162380ed17c8d54ba3e` |
| Case A round 2 (substitution of the reviewer) | `0xe1808cc45d2dd0d586786dfa6ef87e1867869eecb0f27b00944f60eb00ec1afc` |
| Case A round 3 (backfill after worker 2 left) | `0x4793bf8248c143d19531900b7e0cef8e77d3377a757a2d9c819025627a868fa1` |
| Case A round 4 (work package, terms v2; INCUMBENT receipt) | `0x774db5542a01c52d12d853f473b340dc333f7f6c0032f589c78d4d1c82946c8f` |
| Case C swarm (AMEND = council) | `0x4f173752371ec46319e87cdd6a2d462f6e8e762a4694ac12bf8928a027c32275` |
| Case C call | `0x938245b9a3c9da9418945c9c14422f26f9f582b6fa5e12144d43a8398697698d` |
| Case C round 1 | `0xf69168d3eb28a3a0806093aa1563881505d639caf1affe94f84b5e819a34aa16` |
| Case C amendment issue (ERC-8436) | `0xb7664751abdacf502fb776c5ab7d5650d39333add93190c4de1423460e1d48a2` |
| Case A round 5 (bonded worker round, segment R2) | `0xcfaac0485b0f2f425d39029c6a17a3b106cab25783358f1a2b25b77629ddde23` — b1's placement `0xb05bd39ae74935d4803616c8fbabe30af306e01dccaa38d2ec901af73b5ef457` |

Placement ids (round, account): w1 `0x17737582020e0c6b85f53636c0ecfe7b59ce7eee2ea503e7751066040b6b885f`, w2 `0x8cef78b17c398393fcc3888f7069d0ad8ed6c0179a1af450f97f610d55584ef4`, w3 `0x9227ede4c3be44053e73247e1c3bf5e0c800cf7a9bb3bfa9926ff7fb368ca30b`, c1 `0x6cb7e52b6ee067e5fb97a7537e3f420fab38161a17e2493319c4a62e92b5cc1d`, rv `0xa0846fbd638d0076121d9e96e6eb90f46a975838d0308c10e49de2c13d1a66eb`, rv2 `0xcae7e51c7d6cde3f5d9cf254c689a19a911cdf3066fbeb392ddb82963b90621e`, w3 (round 3) `0x9c49b926fe834aa946d3139f748d3ad03f9be053e3ad225bc2ab42270c40015d`, c1 (round 4) `0xc9b49c0550f40636051ce349f597ab54df16f9bc4f95697d40b44c5bb5adc353`; Case C: c1 `0x54a2739c1684815d03c4abb6e9548d6e686e249b73270ecb471e990466e2e642`, c2 `0x352bff3bbbd3023f1cceba97da2b2028d0e87aac5d6f5214bb2d9d9a84bce4fc`, c3 `0xa9d5304149115f4736eb78667b5d6beca20c4dd81275f0b599fd6b1337e01ddf`, Q `0x1e118d48879247af0733d4d6f5914e0ebb52f30883503195a00e0723344342ef`, R `0x576b20d04faf13b046602ece6e410fcdb188feafd315d8d36c1f1f812ec5310b`.

## Reads

Each read is an `eth_call` made by the relay at the latest block right after the batch that precedes it, decoded by `tools/sepolia/run.js`.

| Read | Result |
|---|---|
| A: frozen pool | `["0x17737582020e0c6b85f53636c0ecfe7b59ce7eee2ea503e7751066040b6b885f","0x8cef78b17c398393fcc3888f7069d0ad8ed6c0179a1af450f97f610d55584ef4","0x9227ede4c3be44053e73247e1c3bf5e0c800cf7a9bb3bfa9926ff7fb368ca30b","0x6cb7e52b6ee067e5fb97a7537e3f420fab38161a17e2493319c4a62e92b5cc1d","0xa0846fbd638d0076121d9e96e6eb90f46a975838d0308c10e49de2c13d1a66eb"]` |
| A: round 1 selection record | `{"poolRoot":"0x11431e28e65c0b154d645c8316fbdd330eff0abdd1975162380ed17c8d54ba3e","inputsRoot":"0x2b521ac1488348a9da4f8a04387054f10aeacc0e903b5270589ac0c8d6c8857d","rankRoot":"0xe37b6da21760095f8ad40a34f83253e42ea70bae9eb9ac000b437794668968a5"}` |
| A: module inputs recomputed from the frozen pool | `{"inputsRoot":"0x2b521ac1488348a9da4f8a04387054f10aeacc0e903b5270589ac0c8d6c8857d","matchesRecord":true}` |
| A: ranking recomputed from the frozen pool | `{"order":["0xa0846fbd638d0076121d9e96e6eb90f46a975838d0308c10e49de2c13d1a66eb","0x8cef78b17c398393fcc3888f7069d0ad8ed6c0179a1af450f97f610d55584ef4","0x6cb7e52b6ee067e5fb97a7537e3f420fab38161a17e2493319c4a62e92b5cc1d","0x9227ede4c3be44053e73247e1c3bf5e0c800cf7a9bb3bfa9926ff7fb368ca30b","0x17737582020e0c6b85f53636c0ecfe7b59ce7eee2ea503e7751066040b6b885f"],"rankRoot":"0xe37b6da21760095f8ad40a34f83253e42ea70bae9eb9ac000b437794668968a5","matchesRecord":true}` |
| A: coverage before reviewer | `{"met":false,"missing":["0x4d6df248c346f8e44caed1ae0425fc572afe51cc97c22054d85a5a492e3be35b"]}` |
| A: rosterMet before reviewer | `false` |
| A: coverage after reviewer | `{"met":true,"missing":[]}` |
| A: rosterMet after reviewer | `true` |
| A: swarm state | `{"state":2,"phase":0,"commitmentVersion":1}` |
| A: authorizedFor(w2, data:read-raw) | `{"authorized":true,"termsVersion":1,"charterCurrent":true}` |
| A: authorizedFor(w2, publish:signoff) | `{"authorized":false,"termsVersion":1,"charterCurrent":true}` |
| A: round 1 | `{"state":4,"outcome":1,"delivered":3,"assents":5}` |
| A-neg: w1 member status (CANDIDATE, not ACTIVE) | `{"status":1,"exitReason":0}` |
| A-neg: w1 placement (no delivery) | `{"state":2,"selection":4,"deliveredAt":0}` |
| B: lapseStanding rv (cure window running) | `false` |
| B: lapseStanding rv (standing) | `true` |
| B3a: rv member status (EXITED, REPLACED) | `{"status":4,"exitReason":5}` |
| B3a: rv2 member status (ACTIVE) | `{"status":2,"exitReason":0}` |
| B3a: rv2 receipt | `{"kind":1,"method":2,"seatEpoch":"0","previous":"0xa0846fbd638d0076121d9e96e6eb90f46a975838d0308c10e49de2c13d1a66eb"}` |
| B3a: authorizedFor(rv, review) now false | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| B3b: coverage after w2 left | `{"met":false,"missing":["0x0e3a19745aa9b7079f93a3673c0bba2e976f355a1a9469cbe536fcb9df620fc1"]}` |
| B3c: coverage restored | `{"met":true,"missing":[]}` |
| B3c: w3 receipt | `{"kind":1,"method":1,"seatEpoch":"0"}` |
| D: worker seats before | `{"active":2,"suspended":0}` |
| D: worker seats after (unchanged) | `{"active":2,"suspended":0}` |
| D: c1 receipt | `{"kind":2,"method":3,"seatEpoch":"0"}` |
| D: authorizedFor(c1 new receipt, data:read-raw) | `{"authorized":true,"termsVersion":1,"charterCurrent":true}` |
| C: coverage | `{"met":true,"missing":[]}` |
| C1: lapsed issue result (no decision, status quo) | `{"state":4,"outcomeType":2,"outcomeYes":false}` |
| C1: decision result | `{"state":4,"outcomeType":1,"outcomeYes":true,"effectClass":1,"consumer":"0x7e153FCEDcCa31a4C4BBc66098007E8f24fd1Eb0"}` |
| C1: swarm C after amendment | `{"state":2,"charterHash":"0xc3149cf8dafebe94c502b9d59902a0e97edaa7b04b8c6787b940973235ac1869","charterVersion":2,"commitmentVersion":2,"exitWindowUntil":1797825156}` |
| C2: R member status (still ACTIVE) | `{"status":2,"exitReason":0}` |
| C2: R accepted commitment version (old) | `{"charterHash":"0xc2c68488218e297a39e2a82be2b25feec711eab5867d1b94de5212c8bbf4b291","charterVersion":1,"commitmentVersion":1}` |
| C3: authorizedFor(R, publish:signoff) false | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| C3: authorizedFor(R, review:internal) true, charter not current | `{"authorized":true,"termsVersion":1,"charterCurrent":false}` |
| C4: authorizedFor(Q, publish:signoff) true, v2, charter current | `{"authorized":true,"termsVersion":2,"charterCurrent":true}` |
| C4: authorizedFor(R, publish:signoff) still false | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| C: round 1 | `{"state":4,"outcome":1,"delivered":5}` |
| R2: deposit record of b1's placement (empty) | `"0x0000000000000000000000000000000000000000"` |
| R2: deposit record of the rival's own placement | `"0xf9eC1152c500B890e295721E43EF8e3D96E6548D"` |
| R2: deposit record of the rival's placement after reclaim (cleared) | `"0x0000000000000000000000000000000000000000"` |
| R2: b1 assent nonce after the refused relay (unchanged) | `0` |
| R2: b1 assent nonce after the genuine relay | `1` |
| R2: bond locked for b1 | `"1000000000000000"` |
| R2: b1 member status (ACTIVE) | `{"status":2,"exitReason":0}` |
| R2: b1 receipt | `{"state":3,"kind":1,"method":1,"seatEpoch":"0"}` |
| R3: authorizedFor(R, publish:signoff) still false | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| R3: Q receipt terms (version 2) | `{"termsVersion":2,"termsHash":"0x59de6688be08cfe33642d30e844e46ad64675ea18be2da62b3552837df464dfa","actionRoot":"0x8a45580699d647458d40d409d1c0e09e9b09504d15cbe4278569b81096e7e2b4"}` |
| R3: open terms offer for Q (none) | `{"baseVersion":0,"termsHash":"0x0000000000000000000000000000000000000000000000000000000000000000"}` |

## Steps

Transactions, reads (in the order the relay made them) and waits, numbered as in `tools/sepolia/run.js`.

| # | Step | From | Tx | Block | Gas | Ratio | Result |
|---|---|---|---|---|---|---|---|
| 0 | fund coord | `deployer` | [`0xfb3ed5a4…1f4b98`](https://sepolia.etherscan.io/tx/0xfb3ed5a4b8d55ad54c667faabfd260d81de34e62e49e233f7b8196bd231f4b98) | 12366107 | 21,000 | 1.00× | ok |
| 1 | fund rival | `deployer` | [`0xbc7bc509…cd4ed5`](https://sepolia.etherscan.io/tx/0xbc7bc509ff6764d5c8be5159f50627e1116f996b0bce66fac8dec8abb5cd4ed5) | 12366108 | 21,000 | 1.00× | ok |
| 2 | fund w1 | `deployer` | [`0x34196b28…bb7bdf`](https://sepolia.etherscan.io/tx/0x34196b28697da16a9373eda315fb11dd58eb29b80862c7b39bb7cdc541bb7bdf) | 12366109 | 21,000 | 1.00× | ok |
| 3 | fund w2 | `deployer` | [`0x45ce3ad7…f69243`](https://sepolia.etherscan.io/tx/0x45ce3ad7323cb6000f423e03cceeb1589fe880a3d95b49c5d8e63dbd65f69243) | 12366110 | 21,000 | 1.00× | ok |
| 4 | fund c1 | `deployer` | [`0x3a68d3cc…a23600`](https://sepolia.etherscan.io/tx/0x3a68d3ccf9b760b833065f9c24d2b50bf09d41c8e5b9881ede16681bd7a23600) | 12366111 | 21,000 | 1.00× | ok |
| 5 | fund c2 | `deployer` | [`0x5224cf5e…003b56`](https://sepolia.etherscan.io/tx/0x5224cf5e17391edda745f14462d0f401b38a009625a80ccb6129122361003b56) | 12366112 | 21,000 | 1.00× | ok |
| 6 | fund rv | `deployer` | [`0x2c1a09f5…f738b2`](https://sepolia.etherscan.io/tx/0x2c1a09f58556b173fbd29ae55d390ff4984d91c4e12f58c8ce42ddd547f738b2) | 12366113 | 204,600 | 9.74× | ok |
| 7 | PlacementLib | `deployer` | [`0x6a25eb70…a3cddf`](https://sepolia.etherscan.io/tx/0x6a25eb705508437ac426178bd56b04f24c5941ae6f7af43868f088bba3a3cddf) | 12366114 | 16,167,003 | 7.07× | deployed [`0x4940E615d74758c921757b1622D09043924629Af`](https://sepolia.etherscan.io/address/0x4940E615d74758c921757b1622D09043924629Af) |
| 8 | RecruitmentRegistry | `deployer` | [`0xc921ea63…e021d4`](https://sepolia.etherscan.io/tx/0xc921ea63702647416bcba40e7bdb025bcfa446888b7bdc5cc1418bfc3fe021d4) | 12366115 | 34,652,160 | 7.11× | deployed [`0x78c96BD77944a10a2E964AC7B9D977D0d6070d99`](https://sepolia.etherscan.io/address/0x78c96BD77944a10a2E964AC7B9D977D0d6070d99) |
| 9 | SwarmPlacementAdapter | `deployer` | [`0xcc3e7e02…3a6b5b`](https://sepolia.etherscan.io/tx/0xcc3e7e02ae05ce8002c6eb1aa835d4f7a25b2665d312034b23aad84cd63a6b5b) | 12366116 | 9,491,045 | 7.02× | deployed [`0x7Ef5687997Bdb7a52FC337C119C51064D7b8BFd2`](https://sepolia.etherscan.io/address/0x7Ef5687997Bdb7a52FC337C119C51064D7b8BFd2) |
| 10 | TaskTenderSource | `deployer` | [`0x927bc9c8…3d53e9`](https://sepolia.etherscan.io/tx/0x927bc9c8dcad1089bfc771a1ae435ba8f8ee2a05569e81b5a4d094c2273d53e9) | 12366117 | 1,771,187 | 6.51× | deployed [`0x7C154e5cD6d8a75F05f1CBEBC431B8Ee19b0EA87`](https://sepolia.etherscan.io/address/0x7C154e5cD6d8a75F05f1CBEBC431B8Ee19b0EA87) |
| 11 | AscendingBidSelection | `deployer` | [`0xdad3b20b…9bee6e`](https://sepolia.etherscan.io/tx/0xdad3b20bc224589586b8ac8d411fcbcd16426ae94c18d4d318b5de27be9bee6e) | 12366118 | 3,085,318 | 6.75× | deployed [`0x757D6DaaB993A187026033bd2cC711765cf71950`](https://sepolia.etherscan.io/address/0x757D6DaaB993A187026033bd2cC711765cf71950) |
| 12 | SwarmDecisionAdapter | `deployer` | [`0xbd351c11…db4b6f`](https://sepolia.etherscan.io/tx/0xbd351c113365933db382775f1238b3e8109013e2050832cee06c6e4675db4b6f) | 12366119 | 19,268,085 | 7.06× | deployed [`0x7e153FCEDcCa31a4C4BBc66098007E8f24fd1Eb0`](https://sepolia.etherscan.io/address/0x7e153FCEDcCa31a4C4BBc66098007E8f24fd1Eb0) |
| 13 | task: mint | `deployer` | [`0x8348ad78…8efc41`](https://sepolia.etherscan.io/tx/0x8348ad7821310170cda58eaebb6024695710926015246536de5f4bd71c8efc41) | 12366120 | 3,310,743 | 6.37× | ok |
| 14 | task: fund | `deployer` | [`0xdeef1b2b…72a7de`](https://sepolia.etherscan.io/tx/0xdeef1b2b349582c8015be1b4067a1af381eb638dc67a04c2692335a80972a7de) | 12366124 | 381,329 | 3.33× | ok |
| 15 | task: freeze | `deployer` | [`0x3a46b329…0e809f`](https://sepolia.etherscan.io/tx/0x3a46b32996be50f0544e008a4126370801b09689dc7f50212e6f2122aa0e809f) | 12366125 | 131,851 | 2.64× | ok |
| 16 | mandate: register coord | `deployer` | [`0x24a8b09c…849309`](https://sepolia.etherscan.io/tx/0x24a8b09c858c347d5180b9b2c45b18defec424045b3808d02a4f90b066849309) | 12366126 | 1,041,392 | 4.09× | ok |
| 17 | mandate: rival self-declares (refused) | `rival` | [`0x400ffb04…528b34`](https://sepolia.etherscan.io/tx/0x400ffb0476d496204c2566de23b47c3106e7ed9cf01cdbd10739344257528b34) | 12366127 | 33,688 | 0.93× | refused: `STR_NotPublisher` |
| 18 | A: form | `coord` | [`0x9100a6d5…58e983`](https://sepolia.etherscan.io/tx/0x9100a6d5d954f3fcd46c8e9d9aa178679c20196b0977c2fed180c9ecd258e983) | 12366128 | 7,727,621 | 4.62× | ok |
| 19 | A: openCall (DELEGATED) | `coord` | [`0x802c9b9a…9ec3b8`](https://sepolia.etherscan.io/tx/0x802c9b9a3556f16c0414b95a26207dfe20b109417098bd50b64011d1c09ec3b8) | 12366135 | 2,164,620 | 4.34× | ok |
| 20 | A: rival openCall (NONE, same task) | `rival` | [`0x3e121d45…2b180a`](https://sepolia.etherscan.io/tx/0x3e121d45024a3afea41844d9664d5d6d211ed6532e66fdad5d7739d51f2b180a) | 12366136 | 1,940,275 | 4.38× | ok |
| 21 | A: rival openCall (DELEGATED, refused) | `rival` | [`0x1ba59414…86ada2`](https://sepolia.etherscan.io/tx/0x1ba59414ea68a5fa2f81a443bae1ce751bb4bfaafd29d41001258fc40d86ada2) | 12366137 | 62,360 | 1.13× | refused: `STR_MandateNotHeld` |
| 22 | A: authorize sink for callA | `coord` | [`0x96b6ac5d…029398`](https://sepolia.etherscan.io/tx/0x96b6ac5d5f0e014b2ef65ab22778efc1f7abcce568d83f9af938ff015e029398) | 12366138 | 303,507 | 2.45× | ok |
| 23 | A: openRound 1 (BATCH, ranked module) | `coord` | [`0xb0890e69…73562e`](https://sepolia.etherscan.io/tx/0xb0890e697e3e53ead06d6e719d6c6b2a265dde9cb7e6247085638309d073562e) | 12366139 | 1,704,731 | 4.44× | ok |
| 24 | A: assent w1 (ask 5, expires in 12 min) | `deployer` | [`0x9a063d65…cbf1db`](https://sepolia.etherscan.io/tx/0x9a063d653169eb5c136b373371338d6b651d68255b43d03808270c6bf9cbf1db) | 12366140 | 2,149,394 | 4.44× | ok |
| 25 | A: assent w2 (ask 3) | `deployer` | [`0xf5dcd0da…826a4d`](https://sepolia.etherscan.io/tx/0xf5dcd0da0036c8edf1e30e77dcb1ed9688615a0289d578c19f2e427396826a4d) | 12366141 | 1,953,542 | 4.34× | ok |
| 26 | A: assent w3 (ask 4) | `deployer` | [`0x854652f4…e7a87b`](https://sepolia.etherscan.io/tx/0x854652f485c2257bb9391c9004cf375b70cbc135bcc9f7c2ff294b8ea9e7a87b) | 12366142 | 1,953,540 | 4.34× | ok |
| 27 | A: assent c1 (ask 3) | `deployer` | [`0xd3b663da…f1df0e`](https://sepolia.etherscan.io/tx/0xd3b663da2a2dbc4af9263b30f47d3eecc859a6f64bcc8914ea4a001b57f1df0e) | 12366143 | 1,953,528 | 4.34× | ok |
| 28 | A: assent rv (reviewer) | `deployer` | [`0x4fee495a…7ff0c3`](https://sepolia.etherscan.io/tx/0x4fee495a07417fe5a9a532947ebef84f7a1543daa29616752fa7f8c1027ff0c3) | 12366144 | 1,845,584 | 4.29× | ok |
| 29 | A: closeIntake (recruiter, early) | `coord` | [`0x13140442…c92f81`](https://sepolia.etherscan.io/tx/0x13140442daa51c55c38cbef13af873d7ba4b0b7f9b09a5e1fc3886bbcbc92f81) | 12366145 | 1,159,102 | 2.55× | ok |
| 30 | A: selectByModule | `deployer` | [`0x6ab7081a…9102b0`](https://sepolia.etherscan.io/tx/0x6ab7081a7aa41c98fdd1a94fe93d5deaf9321a24d307ece19efd33c84d9102b0) | 12366146 | 1,070,403 | 2.28× | ok |
| 31 | A: frozen pool | | read | 12366146 | | | `["0x17737582020e0c6b85f53636c0ecfe7b59ce7eee2ea503e7751066040b6b885f","0x8cef78b17c398393fcc3888f7069d0ad8ed6c0179a1af450f97f610d55584ef4","0x9227ede4c3be44053e73247e1c3bf5e0c800cf7a9bb3bfa9926ff7fb368ca30b","0x6cb7e52b6ee067e5fb97a7537e3f420fab38161a17e2493319c4a62e92b5cc1d","0xa0846fbd638d0076121d9e96e6eb90f46a975838d0308c10e49de2c13d1a66eb"]` |
| 32 | A: round 1 selection record | | read | 12366146 | | | `{"poolRoot":"0x11431e28e65c0b154d645c8316fbdd330eff0abdd1975162380ed17c8d54ba3e","inputsRoot":"0x2b521ac1488348a9da4f8a04387054f10aeacc0e903b5270589ac0c8d6c8857d","rankRoot":"0xe37b6da21760095f8ad40a34f83253e42ea70bae9eb9ac000b437794668968a5"}` |
| 33 | A: module inputs recomputed from the frozen pool | | read | 12366150 | | | `{"inputsRoot":"0x2b521ac1488348a9da4f8a04387054f10aeacc0e903b5270589ac0c8d6c8857d","matchesRecord":true}` |
| 34 | A: ranking recomputed from the frozen pool | | read | 12366150 | | | `{"order":["0xa0846fbd638d0076121d9e96e6eb90f46a975838d0308c10e49de2c13d1a66eb","0x8cef78b17c398393fcc3888f7069d0ad8ed6c0179a1af450f97f610d55584ef4","0x6cb7e52b6ee067e5fb97a7537e3f420fab38161a17e2493319c4a62e92b5cc1d","0x9227ede4c3be44053e73247e1c3bf5e0c800cf7a9bb3bfa9926ff7fb368ca30b","0x17737582020e0c6b85f53636c0ecfe7b59ce7eee2ea503e7751066040b6b885f"],"rankRoot":"0xe37b6da21760095f8ad40a34f83253e42ea70bae9eb9ac000b437794668968a5","matchesRecord":true}` |
| 35 | A: deliver w2 | `deployer` | [`0x8e171054…891d0d`](https://sepolia.etherscan.io/tx/0x8e171054a62c50ee37679f6a4db1e971a0d6a2c32dbd5efefe08e98494891d0d) | 12366152 | 1,520,613 | 2.98× | ok |
| 36 | A: deliver c1 | `deployer` | [`0x8159bc70…062512`](https://sepolia.etherscan.io/tx/0x8159bc705db0b645d665e961e632a398ad4a73742b98d6d8c33f6595ae062512) | 12366153 | 1,128,907 | 2.55× | ok |
| 37 | A: coverage before reviewer | | read | 12366153 | | | `{"met":false,"missing":["0x4d6df248c346f8e44caed1ae0425fc572afe51cc97c22054d85a5a492e3be35b"]}` |
| 38 | A: rosterMet before reviewer | | read | 12366153 | | | `false` |
| 39 | A: deliver rv | `deployer` | [`0xfd36c6e6…e6da78`](https://sepolia.etherscan.io/tx/0xfd36c6e67879b148e87e4ec86bfe728303a83519ef77fef87681ea77f8e6da78) | 12366154 | 1,325,524 | 2.78× | ok |
| 40 | A: coverage after reviewer | | read | 12366154 | | | `{"met":true,"missing":[]}` |
| 41 | A: rosterMet after reviewer | | read | 12366154 | | | `true` |
| 42 | A: activate (ROSTER_MET, anyone) | `deployer` | [`0x8845bac5…78ed67`](https://sepolia.etherscan.io/tx/0x8845bac5d94184e634455e9c08593846dc867437e26e08e6538c7f2efc78ed67) | 12366155 | 193,400 | 2.16× | ok |
| 43 | A: swarm state | | read | 12366155 | | | `{"state":2,"phase":0,"commitmentVersion":1}` |
| 44 | A: authorizedFor(w2, data:read-raw) | | read | 12366155 | | | `{"authorized":true,"termsVersion":1,"charterCurrent":true}` |
| 45 | A: authorizedFor(w2, publish:signoff) | | read | 12366155 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":true}` |
| 46 | A: closeRound 1 | `coord` | [`0x68d20ea4…22ad01`](https://sepolia.etherscan.io/tx/0x68d20ea4139ef790a00a8acc541f5f5370d44111340320388b28d6894d22ad01) | 12366156 | 166,277 | 2.16× | ok |
| 47 | A: round 1 | | read | 12366156 | | | `{"state":4,"outcome":1,"delivered":3,"assents":5}` |
| 48 | A: wait for w1's assent to expire | | wait | | | | until 2026-12-19T00:33:22.000Z |
| 49 | A-neg: deliver w1 after expiry (refused) | `deployer` | [`0xaecbbea0…b1edde`](https://sepolia.etherscan.io/tx/0xaecbbea06a67ad60ecb21cfbf78ea70615dccaac7ff1b654d7f27c7231b1edde) | 12366191 | 28,791 | 0.83× | refused: `STR_OfferExpired` |
| 50 | A-neg: w1 applies on the swarm directly | `w1` | [`0x7c0f6e7e…a479fd`](https://sepolia.etherscan.io/tx/0x7c0f6e7e10db15c6775974883e956277d8addef6f8593441d14fd366bba479fd) | 12366192 | 641,727 | 3.45× | ok |
| 51 | A-neg: w1 member status (CANDIDATE, not ACTIVE) | | read | 12366192 | | | `{"status":1,"exitReason":0}` |
| 52 | A-neg: w1 placement (no delivery) | | read | 12366192 | | | `{"state":2,"selection":4,"deliveredAt":0}` |
| 53 | A-neg: expire w1 | `deployer` | [`0x9b29d406…726d49`](https://sepolia.etherscan.io/tx/0x9b29d4065a515fadb580bf946db21ee8241015d6f8ccb9234f795844fd726d49) | 12366193 | 34,436 | 1.03× | ok |
| 54 | B: reportLapse rv (observer) | `deployer` | [`0xa00266ae…db63a2`](https://sepolia.etherscan.io/tx/0xa00266ae072a8f93ed85556d774b3039120c4dace36eaa31627f8f4c6cdb63a2) | 12366194 | 250,320 | 3.11× | ok |
| 55 | B: reportLapse w2 (observer; w2 will leave instead of being replaced) | `deployer` | [`0xfa77ceae…c2947a`](https://sepolia.etherscan.io/tx/0xfa77ceae4f23be42eb1ad19be72676403ffce83002824645fc5d377aebc2947a) | 12366195 | 250,332 | 3.11× | ok |
| 56 | B: lapseStanding rv (cure window running) | | read | 12366195 | | | `false` |
| 57 | B: openRound 2 (reviewer backfill) | `coord` | [`0x0fed46be…94f20a`](https://sepolia.etherscan.io/tx/0x0fed46be94bf72b956c822211561c9a91616cca92800728d9f1aa84e8794f20a) | 12366196 | 1,371,177 | 4.36× | ok |
| 58 | B: assent rv2 (reviewer) | `deployer` | [`0xfb60538c…77527a`](https://sepolia.etherscan.io/tx/0xfb60538c6ec482c5f5b37a5e3c0a9497d88aaf087b4285fcb5ea1a4c5b77527a) | 12366197 | 2,041,436 | 4.40× | ok |
| 59 | B: select rv2 DELIVERABLE | `coord` | [`0x5a32f06d…35dc9f`](https://sepolia.etherscan.io/tx/0x5a32f06d2e6fefd5d348c792e8562b4d7baf2bd3c8c6fe43c84de4d95d35dc9f) | 12366200 | 172,178 | 2.28× | ok |
| 60 | B: wait for the cure window to pass | | wait | | | | until 2026-12-19T00:40:18.000Z |
| 61 | B: lapseStanding rv (standing) | | read | 12366223 | | | `true` |
| 62 | B3a: deliverSubstitute rv2 for rv | `deployer` | [`0xfb5a42c1…2f0187`](https://sepolia.etherscan.io/tx/0xfb5a42c19b744ee14af000f676e5f36e4e060452d2a9c53b33735f98c32f0187) | 12366224 | 1,582,574 | 2.87× | ok |
| 63 | B3a: rv member status (EXITED, REPLACED) | | read | 12366224 | | | `{"status":4,"exitReason":5}` |
| 64 | B3a: rv2 member status (ACTIVE) | | read | 12366224 | | | `{"status":2,"exitReason":0}` |
| 65 | B3a: rv2 receipt | | read | 12366224 | | | `{"kind":1,"method":2,"seatEpoch":"0","previous":"0xa0846fbd638d0076121d9e96e6eb90f46a975838d0308c10e49de2c13d1a66eb"}` |
| 66 | B3a: authorizedFor(rv, review) now false | | read | 12366224 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| 67 | B: closeRound 2 | `coord` | [`0x20c7dcc2…21e560`](https://sepolia.etherscan.io/tx/0x20c7dcc209b2ea5c531d17902c0f7f3a5860a79f8df4f00d7270c22f9421e560) | 12366225 | 159,307 | 2.28× | ok |
| 68 | B3b: w2 leaves the swarm | `w2` | [`0x462d7e0f…731d26`](https://sepolia.etherscan.io/tx/0x462d7e0f45010eb20617bcb0833e294cb10f46d2e45116d72d17a313c1731d26) | 12366226 | 205,279 | 2.36× | ok |
| 69 | B3b: coverage after w2 left | | read | 12366226 | | | `{"met":false,"missing":["0x0e3a19745aa9b7079f93a3673c0bba2e976f355a1a9469cbe536fcb9df620fc1"]}` |
| 70 | B3c: openRound 3 (worker backfill) | `coord` | [`0x08e4c6e2…513b6e`](https://sepolia.etherscan.io/tx/0x08e4c6e2036b169969da6234656e78d3c3fe6d28f962ffcc1c600bc6aa513b6e) | 12366227 | 1,371,177 | 4.36× | ok |
| 71 | B3c: assent w3 (worker) | `deployer` | [`0x83c9911e…c9ab3b`](https://sepolia.etherscan.io/tx/0x83c9911ebc82e694d1ebc4f600f942d342f63895564298be70ef50d787c9ab3b) | 12366228 | 1,943,528 | 4.34× | ok |
| 72 | B3c: select w3 DELIVERABLE | `coord` | [`0xfc874f28…bd062a`](https://sepolia.etherscan.io/tx/0xfc874f28a6147ad2bb31430871420dab4c331bfced9b5d85bb67e7e289bd062a) | 12366233 | 172,202 | 2.28× | ok |
| 73 | B3b: deliverSubstitute w3 for w2 (refused: w2 left) | `deployer` | [`0x37567adf…be6538`](https://sepolia.etherscan.io/tx/0x37567adf41004cea24a9c8e6a3d092a1c023745d90eb2573edecd2d3a8be6538) | 12366234 | 189,229 | 1.03× | refused: `SPA_PreviousNotSeated` |
| 74 | B3c: deliver w3 (ordinary admission fills the vacancy) | `deployer` | [`0xc4a6c9c0…b27ff7`](https://sepolia.etherscan.io/tx/0xc4a6c9c0087e5682b7c9bd2b2120664b0f59ad0d2b5375a542083d2c07b27ff7) | 12366235 | 1,227,667 | 2.67× | ok |
| 75 | B3c: coverage restored | | read | 12366235 | | | `{"met":true,"missing":[]}` |
| 76 | B3c: w3 receipt | | read | 12366235 | | | `{"kind":1,"method":1,"seatEpoch":"0"}` |
| 77 | B: closeRound 3 | `coord` | [`0x22f02179…4d2429`](https://sepolia.etherscan.io/tx/0x22f021796338c432875a040888d63ec513675e20d9dce99a266b71d2194d2429) | 12366236 | 159,331 | 2.28× | ok |
| 78 | D: openRound 4 (work package, terms v2) | `coord` | [`0xb051bd9c…d826f3`](https://sepolia.etherscan.io/tx/0xb051bd9cbcfabfbcad09633b589776f5e07e27b872bdcf1347ff0c7747d826f3) | 12366237 | 1,371,165 | 4.36× | ok |
| 79 | D: assent c1 (incumbent worker, terms v2, no charter carried) | `deployer` | [`0xdc1adfbb…56a880`](https://sepolia.etherscan.io/tx/0xdc1adfbb993ed1b83e7b7f7b504353309acdbb77b442c30510bbe77eb556a880) | 12366238 | 1,287,270 | 4.04× | ok |
| 80 | D: select c1 DELIVERABLE | `coord` | [`0xa0d007fa…943051`](https://sepolia.etherscan.io/tx/0xa0d007fa4ceb36c5c3142999ffdf9ea4bea3e8dce9e0e0b37f4ea68075943051) | 12366243 | 172,190 | 2.28× | ok |
| 81 | D: worker seats before | | read | 12366243 | | | `{"active":2,"suspended":0}` |
| 82 | D: deliver c1 (INCUMBENT) | `deployer` | [`0x6d2c85be…2e4347`](https://sepolia.etherscan.io/tx/0x6d2c85be7c6d2166032937f4657b6da8ab60a83c24975e23acf598bf672e4347) | 12366244 | 567,687 | 2.10× | ok |
| 83 | D: worker seats after (unchanged) | | read | 12366244 | | | `{"active":2,"suspended":0}` |
| 84 | D: c1 receipt | | read | 12366244 | | | `{"kind":2,"method":3,"seatEpoch":"0"}` |
| 85 | D: authorizedFor(c1 new receipt, data:read-raw) | | read | 12366244 | | | `{"authorized":true,"termsVersion":1,"charterCurrent":true}` |
| 86 | D: closeRound 4 | `coord` | [`0x93f22756…68fff7`](https://sepolia.etherscan.io/tx/0x93f22756c111d23c3463611a64570bb7f150fd1343d46bd5e3becf340168fff7) | 12366245 | 159,319 | 2.28× | ok |
| 87 | C: form (AMEND = council) | `coord` | [`0x69929548…d15654`](https://sepolia.etherscan.io/tx/0x6992954809c00e79c0a265d8d5a05edf0c01fec443f1c6add19105f00ed15654) | 12366246 | 8,064,049 | 4.66× | ok |
| 88 | C: openCall (NONE) | `coord` | [`0x6ed2b5b8…d70642`](https://sepolia.etherscan.io/tx/0x6ed2b5b8b12caaec1e5618c2b9ca176244c8514afde61fb6b1c5500b86d70642) | 12366252 | 2,162,737 | 4.42× | ok |
| 89 | C: authorize sink for callC | `coord` | [`0x38be52e5…c1a327`](https://sepolia.etherscan.io/tx/0x38be52e56835028b4ac0f87215abd57b2950267fc711701f75bc7de99bc1a327) | 12366253 | 417,361 | 2.79× | ok |
| 90 | C: openRound 1 (ROLLING, coord selects) | `coord` | [`0x320b07e3…dfa85b`](https://sepolia.etherscan.io/tx/0x320b07e3c49467f5cab9cd49e8ee24af6865057d729c7d1c11ea80f87bdfa85b) | 12366254 | 2,038,079 | 4.49× | ok |
| 91 | C: assent c1 (verifier) | `deployer` | [`0x13c2da35…3b2d5c`](https://sepolia.etherscan.io/tx/0x13c2da351cbfd7bbfb5beab93148199362500c172421ada62f74c7c81f3b2d5c) | 12366255 | 1,943,540 | 4.34× | ok |
| 92 | C: assent c2 (verifier) | `deployer` | [`0x7afc4c9d…31f5e3`](https://sepolia.etherscan.io/tx/0x7afc4c9d7a61553cf05776de4f779061cc9264eb5f820f6793f164d21b31f5e3) | 12366256 | 1,845,658 | 4.29× | ok |
| 93 | C: assent c3 (verifier) | `deployer` | [`0x3cfb4d99…7c83d6`](https://sepolia.etherscan.io/tx/0x3cfb4d99f4be75f983410282bf7de8acfec7c200e84c0088bd52ff27867c83d6) | 12366257 | 1,845,632 | 4.29× | ok |
| 94 | C: assent w1 as Q (worker: review + raw data) | `deployer` | [`0x10aaa79a…0aa81e`](https://sepolia.etherscan.io/tx/0x10aaa79ac7caf738135f4cc1756190133df54fa4a2b0664716c7bc81990aa81e) | 12366258 | 1,747,714 | 4.23× | ok |
| 95 | C: assent rv as R (reviewer: internal review only) | `deployer` | [`0xec45b390…bc0ee5`](https://sepolia.etherscan.io/tx/0xec45b39057655976223aa5ae62b57aba5e26e9b0291bed15620701f19cbc0ee5) | 12366259 | 1,747,688 | 4.23× | ok |
| 96 | C: select all five DELIVERABLE | `coord` | [`0x3f57138e…f3c312`](https://sepolia.etherscan.io/tx/0x3f57138ebf1b6e47527b062b6e74be1f73e7a45ecce6698603da53ddaef3c312) | 12366263 | 746,418 | 3.10× | ok |
| 97 | C: deliver pCc1 | `deployer` | [`0x069f90f2…a70086`](https://sepolia.etherscan.io/tx/0x069f90f25dc4d99dcc6beff7190c1816ccc83556298fe977919b93781aa70086) | 12366264 | 1,521,351 | 2.97× | ok |
| 98 | C: deliver pCc2 | `deployer` | [`0x7682b88c…cac787`](https://sepolia.etherscan.io/tx/0x7682b88c8c6ac062522c932f477eb478c2adcd3dfdc82559eb263978f9cac787) | 12366265 | 1,129,671 | 2.55× | ok |
| 99 | C: deliver pCc3 | `deployer` | [`0xf45a9b5e…8391fa`](https://sepolia.etherscan.io/tx/0xf45a9b5ef93d70d108c13fd1c5c5dc67270e739a05e043c63f76bf46ca8391fa) | 12366266 | 1,129,671 | 2.55× | ok |
| 100 | C: deliver pQ | `deployer` | [`0x8616f050…ddbec1`](https://sepolia.etherscan.io/tx/0x8616f050d18ce79c1436b9511ca377d07eeb6d114011701592954c27deddbec1) | 12366267 | 1,324,748 | 2.78× | ok |
| 101 | C: deliver pR | `deployer` | [`0x2b12aaad…4b2d9d`](https://sepolia.etherscan.io/tx/0x2b12aaadb74f30e4f55d737adf961a39d03a225c6b962a346a8a89a21e4b2d9d) | 12366268 | 1,325,537 | 2.78× | ok |
| 102 | C: activate | `deployer` | [`0xdd65892e…acbbf5`](https://sepolia.etherscan.io/tx/0xdd65892efa3f135f8ec1462a911c0d793838a9c5ac1b7fb94a313b9afeacbbf5) | 12366269 | 200,361 | 2.08× | ok |
| 103 | C: coverage | | read | 12366946 | | | `{"met":true,"missing":[]}` |
| 104 | C1: council.open AMEND (material: new commitment) | `deployer` | [`0x15cbf622…236bef`](https://sepolia.etherscan.io/tx/0x15cbf622fcdaf122af4cffa004018b7daf903a4ccc9ee9d9001d90be46236bef) | 12366948 | 5,876,737 | 4.36× | ok |
| 105 | C1: c1 votes yes on the first issue (reverted: ballot window lapsed) | `c1` | [`0xcdc493b1…b4edef`](https://sepolia.etherscan.io/tx/0xcdc493b18bf6fcdb782f2dc7cc54bbfaac12e0d10be1e91701e8ef3561b4edef) | 12367076 | 50,560 |  | incident: reverted: ACDF: body window closed (the ballot window of the first issue lapsed while the relay was offline) |
| 106 | C1: settleRound of the lapsed issue (no ballots: no decision) | `deployer` | [`0x8a2f602f…1a7c42`](https://sepolia.etherscan.io/tx/0x8a2f602fdfc97a5fdf536eb45549d34b4aa21c732e06afa1db4af203a01a7c42) | 12367100 | 119,359 |  | ok |
| 107 | C1: lapsed issue result (no decision, status quo) | | read | 12367100 | | | `{"state":4,"outcomeType":2,"outcomeYes":false}` |
| 108 | C1: council.open AMEND again (same proposal, new ballot window) | `deployer` | [`0x2e5714d4…51e78d`](https://sepolia.etherscan.io/tx/0x2e5714d4f0ce60f89c80762d80048bdbaf121591ae943bb080d11e622751e78d) | 12367101 | 5,389,950 |  | ok |
| 109 | C1: c1 votes yes | `c1` | [`0x4fe58a23…5ddd23`](https://sepolia.etherscan.io/tx/0x4fe58a238b1070ea92cd3bf30cb790d5af6e62e8e3b2b4606352c7280a5ddd23) | 12367114 | 275,838 | 2.61× | ok |
| 110 | C1: c2 votes yes | `c2` | [`0x92ef870a…7eac40`](https://sepolia.etherscan.io/tx/0x92ef870a7b61a176e5ced7dc0db79f7e1aa4285ebc6fb6968001d0fb7d7eac40) | 12367115 | 178,459 | 2.00× | ok |
| 111 | C1: settleRound | `deployer` | [`0x17ac7203…700d14`](https://sepolia.etherscan.io/tx/0x17ac720305f7c014b0c45e4acc7a614c8560f26385ac89f1512debe21c700d14) | 12367116 | 119,296 | 1.15× | ok |
| 112 | C1: decision result | | read | 12367116 | | | `{"state":4,"outcomeType":1,"outcomeYes":true,"effectClass":1,"consumer":"0x7e153FCEDcCa31a4C4BBc66098007E8f24fd1Eb0"}` |
| 113 | C1: council.execute (the AMEND authority amends) | `deployer` | [`0xfd7d21cc…6b76e5`](https://sepolia.etherscan.io/tx/0xfd7d21cc73b1b879abead1e1e2226ae277aea6318c145bf61f3fa075bc6b76e5) | 12367117 | 573,875 | 2.21× | ok |
| 114 | C1: swarm C after amendment | | read | 12367117 | | | `{"state":2,"charterHash":"0xc3149cf8dafebe94c502b9d59902a0e97edaa7b04b8c6787b940973235ac1869","charterVersion":2,"commitmentVersion":2,"exitWindowUntil":1797825156}` |
| 115 | C2: R member status (still ACTIVE) | | read | 12367117 | | | `{"status":2,"exitReason":0}` |
| 116 | C2: R accepted commitment version (old) | | read | 12367117 | | | `{"charterHash":"0xc2c68488218e297a39e2a82be2b25feec711eab5867d1b94de5212c8bbf4b291","charterVersion":1,"commitmentVersion":1}` |
| 117 | C3: authorizedFor(R, publish:signoff) false | | read | 12367117 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| 118 | C3: authorizedFor(R, review:internal) true, charter not current | | read | 12367117 | | | `{"authorized":true,"termsVersion":1,"charterCurrent":false}` |
| 119 | C4: Q accepts charter v2 | `w1` | [`0xbf04394b…5f36e2`](https://sepolia.etherscan.io/tx/0xbf04394b58f21df993d896dd45a5fed7aa43a42e64ec507c075be471cf5f36e2) | 12367118 | 98,194 | 1.44× | ok |
| 120 | C4: coordinator offers Q terms v2 (publish + raw data) against version 1 | `coord` | [`0x1bdab4fd…c9acf7`](https://sepolia.etherscan.io/tx/0x1bdab4fd86489f19c6f9a10f42223059842bf8ea2c25c3620978693a21c9acf7) | 12367119 | 373,500 | 3.24× | ok |
| 121 | C4: Q accepts the offer (reaffirm against version 1) | `w1` | [`0x75dd9d57…331c60`](https://sepolia.etherscan.io/tx/0x75dd9d57af239256760c8a2e403de9adcd1eccf63b089a458deeacdc3b331c60) | 12367120 | 85,417 | 1.54× | ok |
| 122 | C4: authorizedFor(Q, publish:signoff) true, v2, charter current | | read | 12367120 | | | `{"authorized":true,"termsVersion":2,"charterCurrent":true}` |
| 123 | C4: authorizedFor(R, publish:signoff) still false | | read | 12367120 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| 124 | C: closeRound 1 | `coord` | [`0xca883160…5d6060`](https://sepolia.etherscan.io/tx/0xca8831609ad0e6693efc4cbb8f4a61cc5d3e023aca902ebae57c6b30c45d6060) | 12367121 | 173,223 | 2.06× | ok |
| 125 | C: round 1 | | read | 12367121 | | | `{"state":4,"outcome":1,"delivered":5}` |
| 126 | NativeBondModule | `deployer` | [`0x836899e9…d8c5b7`](https://sepolia.etherscan.io/tx/0x836899e94a23b9288d0815cd49a6fc23a86ad096ac645b1c30c57da821d8c5b7) | 12367122 | 4,804,042 | 6.78× | deployed [`0x6Ba5538944Eea6a63e0A50599163CAA00bAa1ff8`](https://sepolia.etherscan.io/address/0x6Ba5538944Eea6a63e0A50599163CAA00bAa1ff8) |
| 127 | fund b1 | `deployer` | [`0xd79c2caf…65b168`](https://sepolia.etherscan.io/tx/0xd79c2cafab9e6d1ca2ea27c91783d7de7f2ae38c8cd8757258bc1de91865b168) | 12367123 | 21,000 | 1.00× | ok |
| 128 | R2: openRound 5 (bonded worker round) | `coord` | [`0xe175b197…5eae28`](https://sepolia.etherscan.io/tx/0xe175b197300a98f6504093d2d1ad728c8ab059ebd2075152c5f36002015eae28) | 12367124 | 1,479,337 | 4.42× | ok |
| 129 | R2: rival deposits 1 wei in the bonded round | `rival` | [`0xd4603442…744066`](https://sepolia.etherscan.io/tx/0xd46034422b332b696e4255e12b0899ab5cda3ae2b6052fd49cc1076e2b744066) | 12367125 | 248,700 | 3.44× | ok |
| 130 | R2: deposit record of b1's placement (empty) | | read | 12367125 | | | `"0x0000000000000000000000000000000000000000"` |
| 131 | R2: deposit record of the rival's own placement | | read | 12367125 | | | `"0xf9eC1152c500B890e295721E43EF8e3D96E6548D"` |
| 132 | R2: rival reclaims | `rival` | [`0x91bc6eab…14dffb`](https://sepolia.etherscan.io/tx/0x91bc6eab072c4b1f2cb3d19474eb0cb60200b085da8e63b11a9656c58914dffb) | 12367126 | 43,073 | 1.24× | ok |
| 133 | R2: deposit record of the rival's placement after reclaim (cleared) | | read | 12367126 | | | `"0x0000000000000000000000000000000000000000"` |
| 134 | R2: b1 deposits the bond | `b1` | [`0xcf4d2e6a…e41bf2`](https://sepolia.etherscan.io/tx/0xcf4d2e6a1122fe517a5a2aea03680238da43c136b72f2a1668cb751501e41bf2) | 12367127 | 248,700 | 3.44× | ok |
| 135 | R2: rival relays b1's assent with a substituted charter signature (refused) | `rival` | [`0x070e8e94…de7df4`](https://sepolia.etherscan.io/tx/0x070e8e94167be5f327f5d9fe34fd4e04b7a8691c70beb1f78fe6e80dc8de7df4) | 12367128 | 66,456 | 1.64× | refused: `STR_BadSignature` |
| 136 | R2: b1 assent nonce after the refused relay (unchanged) | | read | 12367128 | | | `0` |
| 137 | R2: assent b1 (relayed with its own charter signature) | `deployer` | [`0x886e2ae8…3f234d`](https://sepolia.etherscan.io/tx/0x886e2ae84609dcf351fc440947413c86c944c435a172fd6fe869a8b69f3f234d) | 12367129 | 2,041,486 | 4.40× | ok |
| 138 | R2: b1 assent nonce after the genuine relay | | read | 12367129 | | | `1` |
| 139 | R2: select b1 DELIVERABLE | `coord` | [`0xf37c6249…5cedf6`](https://sepolia.etherscan.io/tx/0xf37c6249ffe8097597df07f9f09dad54d59b9aa560f120c91b50af36d05cedf6) | 12367137 | 172,202 | 2.28× | ok |
| 140 | R2: deliver b1 (locks b1's own deposit) | `deployer` | [`0x2061439e…9415d4`](https://sepolia.etherscan.io/tx/0x2061439e79f7de34a26630c74448010a805ce59a910797bfe37577a8c59415d4) | 12367138 | 1,350,485 | 2.73× | ok |
| 141 | R2: bond locked for b1 | | read | 12367138 | | | `"1000000000000000"` |
| 142 | R2: b1 member status (ACTIVE) | | read | 12367138 | | | `{"status":2,"exitReason":0}` |
| 143 | R2: b1 receipt | | read | 12367138 | | | `{"state":3,"kind":1,"method":1,"seatEpoch":"0"}` |
| 144 | R2: closeRound 5 | `coord` | [`0xa08a3bae…3c99fb`](https://sepolia.etherscan.io/tx/0xa08a3bae771c881104816f163d827b9a704f372fb3bdceefaba281a0c43c99fb) | 12367139 | 159,331 | 2.28× | ok |
| 145 | R3: R reaffirms publication with nothing offered (refused) | `rv` | [`0x425bb616…b4b1a2`](https://sepolia.etherscan.io/tx/0x425bb61662ba4dc216e8f9399d791fb1abc816f94a0f7e519dcdeff7beb4b1a2) | 12367140 | 34,912 | 0.86× | refused: `STR_NoTermsOffer` |
| 146 | R3: authorizedFor(R, publish:signoff) still false | | read | 12367140 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| 147 | R3: coordinator offers Q terms against the replaced version 1 (refused) | `coord` | [`0xf7a8b5bd…36fd70`](https://sepolia.etherscan.io/tx/0xf7a8b5bdbe6b349e9fc569b29bd22792c2cec0dbe9aad91ded7e60bad436fd70) | 12367141 | 41,032 | 0.88× | refused: `STR_StaleTermsVersion` |
| 148 | R3: Q receipt terms (version 2) | | read | 12367141 | | | `{"termsVersion":2,"termsHash":"0x59de6688be08cfe33642d30e844e46ad64675ea18be2da62b3552837df464dfa","actionRoot":"0x8a45580699d647458d40d409d1c0e09e9b09504d15cbe4278569b81096e7e2b4"}` |
| 149 | R3: open terms offer for Q (none) | | read | 12367141 | | | `{"baseVersion":0,"termsHash":"0x0000000000000000000000000000000000000000000000000000000000000000"}` |

## What the run shows

- **Mandate is a registration, not a claim** (step "mandate: register coord" vs "mandate: rival self-declares (refused)" → `STR_NotPublisher`; "A: rival openCall (DELEGATED, refused)" → `STR_MandateNotHeld`). Only the task publisher can bind a DELEGATED call to the task, and the binding carries the task version.
- **Two calls on one task are legitimate** (`callA2`): the coordinator opens a second call bound to the same task without disturbing the first.
- **Case A — batch intake, deterministic selection, delivery re-checks, expiry.** Round 1 freezes the pool (`poolRoot`), `AscendingBidSelection` ranks lowest bid first (ties by assent order), the reviewer (bid 0) ranks first, and the two cheapest workers plus the reviewer are delivered; the round records the module's commitment to the bids it froze (`inputsRoot`) and the hash of the order applied (`rankRoot`), and the reads "A: module inputs recomputed from the frozen pool" and "A: ranking recomputed from the frozen pool" rebuild both from `poolOf` alone and match the record; coverage and `rosterMet` read false before the reviewer and true after; the swarm reads ACTIVE. Worker 1's offer expired before delivery and the delivery was refused (`STR_OfferExpired`); applying on the swarm directly leaves w1 a CANDIDATE with no receipt.
- **Case B — response duty, substitution vs backfill.** The observer reports a lapse on the reviewer; `lapseStanding` is false during the cure window and true after it; `deliverSubstitute` seats rv2 with method SUBSTITUTE and `previous` pointing at rv's receipt, and rv's `authorizedFor(review)` turns false. Worker 2 leaves on its own: substitution for it is refused (`SPA_PreviousNotSeated`), coverage reads unmet, and a fresh round backfills w3 with method ADMIT.
- **Case D — the INCUMBENT receipt.** A work-package round with terms v2 is opened; council member c1, already seated, is delivered a second receipt of kind INCUMBENT whose `authorizedFor` covers the new action set while the seat is not re-admitted (seat counts unchanged).
- **Case C — charter amendment through the ERC-8436 council.** The AMEND authority is the decision adapter; the amendment is proposed, voted and enacted on the live ACDF registry (on the second issue of the same proposal; see *Relay incident*); afterwards R's receipt reads `charterCurrent = false` while its internal-review authorization stands and its sign-off authorization is false; the coordinator offers Q terms covering publication against terms version 1 and Q accepts the offer and gets `termsVersion` 2 with `charterCurrent = true`. Non-reaffirmation changed nothing by itself (ERC-8447 §9.1).
- **R2 — the two revision-2 fixes.** Round 5 of the Case A call names `NativeBondModule` as its bond. The rival deposits 1 wei "in the round": the deposit lands on the rival's own placement id, b1's deposit record stays empty, and the rival's reclaim clears its record entirely — the pre-emption revision 1 allowed has nothing to attach to. The rival then submits b1's signed assent with a substituted charter signature: refused (`STR_BadSignature`), b1's assent nonce still 0. The genuine relay of the same signature goes through (nonce 1), the coordinator selects b1, and the delivery locks b1's own 0.001 ETH deposit and seats b1 `ACTIVE` in the live ERC-8447 swarm.
- **R3 — the two revision-3 fixes.** R, recruited to review only, calls `reaffirm` with terms covering publication that nobody offered: refused (`STR_NoTermsOffer`), and R's `authorizedFor(publish:signoff)` still reads false. The coordinator then offers Q new terms against terms version 1, which Q's acceptance in Case C replaced: refused (`STR_StaleTermsVersion`). Q's receipt stays at terms version 2 and no offer is open.

## Relay incident

The transactions of this run were signed offline and broadcast in batches from a browser on another machine (the signed batches are kept in `deployments/sepolia-r3/`). After the council proposal of Case C was opened (step "C1: council.open AMEND"), that machine went offline for longer than the proposal's 15-minute ballot window. The first ballot broadcast after it came back, [`0xcdc493b1…b4edef`](https://sepolia.etherscan.io/tx/0xcdc493b18bf6fcdb782f2dc7cc54bbfaac12e0d10be1e91701e8ef3561b4edef) at block 12367076, reverted with `ACDF: body window closed` — the ERC-8436 registry refusing a ballot outside its window, as it should. The issue (`0x93f8eed12bb81b58a23645d68c1f398de598baf4a2f50204a55116bfa8496496`) was then settled as it stood: no ballots, no decision, status quo (state 4, outcome type 2). Settling ended its proceeding, and the same proposal was opened again ("C1: council.open AMEND again"); the ballots, settlement and execution of Case C ran on that second issue (`0xb7664751abdacf502fb776c5ab7d5650d39333add93190c4de1423460e1d48a2`) inside its window. Batch 13 (`deployments/sepolia-r3/batch-13.json`) is kept as first signed: only its first transaction was broadcast, and its remaining steps were signed again after the recovery steps, in batches 15 and 16. Nothing in the recruitment registry was touched by the incident: the recruitment steps before and after it are the ones of the step list, with the nonces they were signed with.
