# Sepolia evidence run — Swarm Task Recruitment reference implementation (revision 2)

Chain: Sepolia (chain id 11155111). Deployer: [`0x7aef15A03b0dFE6992418Becd45C4DF693e10a37`](https://sepolia.etherscan.io/address/0x7aef15A03b0dFE6992418Becd45C4DF693e10a37). Blocks 12295098–12295358, 92 transactions and 41 reads, 177,630,715 gas in total. Every transaction below did what the step list expected on the first attempt: 87 succeeded (status 1) and 5 were refused by the contracts as the step required (status 0, marked "refused" below, with the revert selector read back by replaying the call at the block); nothing was retried, replaced or skipped.

The run deploys the reference contracts of revision 2 (`assets/erc-8536/contracts`) and executes the four end-to-end cases of the test suite (`test/STRCaseA.t.sol` … `test/STRCaseD.t.sol`), then segment R2: the two refusals revision 2 introduced (`test_depositByThirdPartyRefused`, `test_assentBySigWithWrongCharterSigRefused` in `test/STRKernel.t.sol`) on a bonded round of the Case A call, against the **live** ERC-8447 swarm registry, the **live** ERC-8436 registry and the **live** ERC-8414 task token on Sepolia, with the same step list that `tools/sepolia/run.js` runs against a local node (`tools/sepolia/rehearse.sh`). Machine-readable record: `deployments/sepolia-r2.json`; per-batch receipts: `deployments/sepolia-r2/receipts-*.json`; the signed transactions as broadcast: `deployments/sepolia-r2/batch-*.json`. The revision-1 run (registry `0x4CE863b29b5ff467BE3A2008774c275d711A5604`) is kept as `deployments/sepolia.json`, `deployments/sepolia/` and `docs/sepolia-evidence-r1.md`.

Sepolia runs the Glamsterdam fork (since 2026-10-06), whose state-creation repricing (EIP-8037) makes every deployment and every fresh storage write several times more expensive than on a pre-Glamsterdam node. The "ratio" column compares each transaction's gas with the same step on the local rehearsal chain (Cancun pricing); the gas limits were set to twelve times the rehearsal usage for that reason.

## Contracts

| Contract | Address | Deployment | Gas |
|---|---|---|---|
| PlacementLib | [`0xDb7cf7d72dBAAf37051bd0Bd77f3c0429101ddDa`](https://sepolia.etherscan.io/address/0xDb7cf7d72dBAAf37051bd0Bd77f3c0429101ddDa) | [`0xca1f26fd…f079d5`](https://sepolia.etherscan.io/tx/0xca1f26fdf031dc74c0b22a77ac4119bab9a45c6c71b9fd4c0a97d07aa6f079d5) (block 12295104) | 13,422,055 |
| RecruitmentRegistry | [`0x51592Eba5fdb535B50DaBd59Ff9FD957c9FF8292`](https://sepolia.etherscan.io/address/0x51592Eba5fdb535B50DaBd59Ff9FD957c9FF8292) | [`0xe1d507d1…b98d98`](https://sepolia.etherscan.io/tx/0xe1d507d1e288207e3d8ebb5437187b20e00044fe205108f51bd79ab0d8b98d98) (block 12295105) | 34,155,640 |
| SwarmPlacementAdapter | [`0x73ba056ED973FE086380b45ce6CdbA8f3Cc65aD0`](https://sepolia.etherscan.io/address/0x73ba056ED973FE086380b45ce6CdbA8f3Cc65aD0) | [`0x3d871a38…fabb1f`](https://sepolia.etherscan.io/tx/0x3d871a38bde7249e402375cbb7a00ecc0a6359ebbd6b1a2771ce2ecd9cfabb1f) (block 12295106) | 9,491,057 |
| TaskTenderSource | [`0x0468884F369cD2392ee924af569e383907DcA2E3`](https://sepolia.etherscan.io/address/0x0468884F369cD2392ee924af569e383907DcA2E3) | [`0xe0106f79…23642e`](https://sepolia.etherscan.io/tx/0xe0106f792b35191c3092a17947c9b986cfc73b48ad92824302ce93929623642e) (block 12295107) | 1,771,187 |
| AscendingBidSelection | [`0x3b206701014A942248C7FB698FdA698F9fcb0E8e`](https://sepolia.etherscan.io/address/0x3b206701014A942248C7FB698FdA698F9fcb0E8e) | [`0x5c70e2bf…9c83b7`](https://sepolia.etherscan.io/tx/0x5c70e2bfbe8bc623e8fb01434f1990598113415ccb95be2b69e6c797939c83b7) (block 12295109) | 2,533,536 |
| SwarmDecisionAdapter (council, 2 of 3) | [`0x5235E5105689C754A24255eE239cca6dAB3dab2b`](https://sepolia.etherscan.io/address/0x5235E5105689C754A24255eE239cca6dAB3dab2b) | [`0x3c5900ba…863a0e`](https://sepolia.etherscan.io/tx/0x3c5900ba5ae22901df8ef5be6b172dc5f451a2835ba0a8645ed9056898863a0e) (block 12295110) | 19,268,085 |
| NativeBondModule | [`0x3C30c87D03487241CcC12384Af5f4E471fFa1477`](https://sepolia.etherscan.io/address/0x3C30c87D03487241CcC12384Af5f4E471fFa1477) | [`0xff169917…d49080`](https://sepolia.etherscan.io/tx/0xff1699176b72840412c93f3979085541a024610168e6a2a3353e89afded49080) (block 12295331) | 4,804,042 |

Compiler: solc 0.8.24+commit.e11b9ed9, optimizer enabled (runs 1), via-IR, EVM version cancun, metadata hash ipfs — the settings of `foundry.toml`. `RecruitmentRegistry` is linked against `PlacementLib`. `SwarmPlacementAdapter` takes the recruitment registry and the ERC-8447 registry; `TaskTenderSource` is stateless; `AscendingBidSelection` takes the recruitment registry; the decision adapter (the ERC-8447 reference council, 2 of 3) is the AMEND authority of the Case C swarm. `NativeBondModule` takes the recruitment registry, the breach authority and the beneficiary (both the deployer), a requirement of 0.001 ETH, a one-hour objection window and one enumerated breach kind.

Live dependencies: ERC-8447 `SwarmRegistry` [`0x2C1065a0a892619c1c4288abaf319326C303a1bc`](https://sepolia.etherscan.io/address/0x2C1065a0a892619c1c4288abaf319326C303a1bc), ERC-8436 `ACDFRegistry` [`0x3bE57E74f2E7c280073b6B16A1Db3F562758dB01`](https://sepolia.etherscan.io/address/0x3bE57E74f2E7c280073b6B16A1Db3F562758dB01), ERC-8414 `TaskToken` [`0xA62059A498E40C4Ae4aF926E2B00C1Ff122bDdb7`](https://sepolia.etherscan.io/address/0xA62059A498E40C4Ae4aF926E2B00C1Ff122bDdb7) (the task is token `55`, task hash `0x7f88af9c5949dac2096630a39e7b04d1bd6f285ac1ee2041f0cdde82cc06685e`).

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
| reviewer (lapses; R in Case C) (`rv`) | [`0x78896013c2a55B8E00d2b482749Be51Ef7850a82`](https://sepolia.etherscan.io/address/0x78896013c2a55B8E00d2b482749Be51Ef7850a82) |
| reviewer 2 (substitute) (`rv2`) | [`0x11a2194EA8219C666602599F57Fb28ACd33130b2`](https://sepolia.etherscan.io/address/0x11a2194EA8219C666602599F57Fb28ACd33130b2) |
| bonded candidate (segment R2) (`b1`) | [`0x52CAB65c752fc849060493D0Ae7c1315eaCC9f47`](https://sepolia.etherscan.io/address/0x52CAB65c752fc849060493D0Ae7c1315eaCC9f47) |

## Identifiers

| Item | Value |
|---|---|
| Case A swarm | `0x27b5cae0144e405772191956dfabbd4f3ddbe1686181f66210caaaaf6265e385` |
| Case A call | `0x901c00b4addff6563209fb685b189f9352b5019672f08620ed9ee6542024f02e` |
| Case A second call (same task, legitimate) | `0x6b39f577e50ff4972362149f6a83e6508339964b90c82fcd4297dec00bd0d3e1` |
| Case A round 1 (BATCH, ascending bid) | `0x616c9f35af4eb30e5419fe89a6a4e23b0b28a62039268f6bfb16905ec0a8574b` — pool root `0xeb3ad4d849242e8c22a18ed9c524556f89de8c53766869a85a8baf0aecc736cb` |
| Case A round 2 (substitution of the reviewer) | `0x2c73f068a0f797c2f6794b42fd5b96bf15760557f60b95fd28bfb4a055126b3e` |
| Case A round 3 (backfill after worker 2 left) | `0x7736edd35e4acee3b657e0538e1eddd5945906e170d1dd07447ca2eb8ce3d4f3` |
| Case A round 4 (work package, terms v2; INCUMBENT receipt) | `0xf2a5c40e443500d1bc85ce2263f4aadf1166daabc511d59e8db30aba40d94071` |
| Case C swarm (AMEND = council) | `0x6b37bcba5d2ab06a7803a1270de4b470db0e923bb1b24c19edbb3a1a26700f01` |
| Case C call | `0x814625181f099e98b6eee69cd3b8128463e52f862e5ca0542bb639b3275a11ed` |
| Case C round 1 | `0xeb862c924686c3a244eeafccf2aa77df27ee616284dacbe8726d96a581d6b292` |
| Case C amendment issue (ERC-8436) | `0xa150407e0f38f92436823fee833d6bb0c94c1a2c6f70b0792c8aea6a7ac7051f` |
| Case A round 5 (bonded worker round, segment R2) | `0xd3c4f741aad86dad74261cc8849954f8232a1e37d6d78f38386e80dbc2a33986` — b1's placement `0x4329c6eb1b4c6dcce36b478fe772373c244c32b2ce7054124a03ca74cb27b3bd` |

Placement ids (round, account): w1 `0x528fed392b59abd7664cc846dff1b13444bc93de14338b507f7500f3094f2c29`, w2 `0x427b13088808c009c0fd4079154d84589c5e10fc025cc5befb8dcea944c0ca2a`, w3 `0x2fe02b82aa6994374feaa1103f42262bcb48cc299d474f8734f33e5dac792e7b`, c1 `0xee4cf65f4362ce888082397937f7735b8974c1fe412cb01e49f0bed1578a6c7c`, rv `0xcf0ef916c94239185952d497e1b92703edbc7a4d2c6e3c57d2cb09e9e3ec3dce`, rv2 `0xbaa3493063faa90c6167edde2769212852b31df649393e9017ea6aca693621ae`, w3 (round 3) `0xff09794eda33f96de442a4bfcdbd2502c54d2bff92156169c20fda1de1d0ee2b`, c1 (round 4) `0xbaf3f750da9be17205842c785822c379c376844d6711584d10163003808b4320`; Case C: c1 `0x2f7b1db3ff9777aa619a765744225a66b6167e74d77cd12197d3466527fa1be4`, c2 `0x57acdc49df7c23c8ea843e1757d3a17c8978565ea55be649ce4de847d8be1b74`, c3 `0x65d07676a9a9670c7502536399bb642e7405759fd854ef3be52824988c22c7dd`, Q `0x19394320e8ee621191ae439eec2b0982bc20a24c89171cd6375b765e4b2067aa`, R `0x5395b4d249f8760a369489b8f08050784958302950f8cf347057d2e871fcad0e`.

## Reads

Each read is an `eth_call` made by the relay at the latest block right after the batch that precedes it, decoded by `tools/sepolia/run.js`.

| Read | Result |
|---|---|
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
| B3a: rv2 receipt | `{"kind":1,"method":2,"seatEpoch":"0","previous":"0xcf0ef916c94239185952d497e1b92703edbc7a4d2c6e3c57d2cb09e9e3ec3dce"}` |
| B3a: authorizedFor(rv, review) now false | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| B3b: coverage after w2 left | `{"met":false,"missing":["0x0e3a19745aa9b7079f93a3673c0bba2e976f355a1a9469cbe536fcb9df620fc1"]}` |
| B3c: coverage restored | `{"met":true,"missing":[]}` |
| B3c: w3 receipt | `{"kind":1,"method":1,"seatEpoch":"0"}` |
| D: worker seats before | `{"active":2,"suspended":0}` |
| D: worker seats after (unchanged) | `{"active":2,"suspended":0}` |
| D: c1 receipt | `{"kind":2,"method":3,"seatEpoch":"0"}` |
| D: authorizedFor(c1 new receipt, data:read-raw) | `{"authorized":true,"termsVersion":1,"charterCurrent":true}` |
| C: coverage | `{"met":true,"missing":[]}` |
| C1: decision result | `{"state":4,"outcomeType":1,"outcomeYes":true,"effectClass":1,"consumer":"0x5235E5105689C754A24255eE239cca6dAB3dab2b"}` |
| C1: swarm C after amendment | `{"state":2,"charterHash":"0xc3149cf8dafebe94c502b9d59902a0e97edaa7b04b8c6787b940973235ac1869","charterVersion":2,"commitmentVersion":2,"exitWindowUntil":1796904540}` |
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

## Steps

Transactions, reads (in the order the relay made them) and waits, numbered as in `tools/sepolia/run.js`.

| # | Step | From | Tx | Block | Gas | Ratio | Result |
|---|---|---|---|---|---|---|---|
| 0 | fund coord | `deployer` | [`0xc0bb2f7a…46bed9`](https://sepolia.etherscan.io/tx/0xc0bb2f7ace50325d2ebcb2aac65088cd28a5d7d59d2b7018ee6bafe30646bed9) | 12295098 | 21,000 | 1.00× | ok |
| 1 | fund rival | `deployer` | [`0x786e3dcf…c4d867`](https://sepolia.etherscan.io/tx/0x786e3dcf2d0ac2b6276f6c13d7357ac70bc80f87d29d9abe72f6885858c4d867) | 12295099 | 21,000 | 1.00× | ok |
| 2 | fund w1 | `deployer` | [`0x9301005b…9f5336`](https://sepolia.etherscan.io/tx/0x9301005bd6d4a4b61efeddff7347a9a8f4fc452245bd83aac0ed7ce81f9f5336) | 12295100 | 21,000 | 1.00× | ok |
| 3 | fund w2 | `deployer` | [`0x5d7a715d…966e4a`](https://sepolia.etherscan.io/tx/0x5d7a715d79f784e4acacbae485134ae449843226f6787962e6aac5d89f966e4a) | 12295101 | 21,000 | 1.00× | ok |
| 4 | fund c1 | `deployer` | [`0xee825e8f…ad3c49`](https://sepolia.etherscan.io/tx/0xee825e8fa91f729ea35697219986f5f6eaa357a7422421cde558396e2fad3c49) | 12295102 | 21,000 | 1.00× | ok |
| 5 | fund c2 | `deployer` | [`0x35d16c81…585d2d`](https://sepolia.etherscan.io/tx/0x35d16c81fd58718d76b7d1c5475121cc3ceca793f04eb51f2d09c6a9ed585d2d) | 12295103 | 21,000 | 1.00× | ok |
| 6 | PlacementLib | `deployer` | [`0xca1f26fd…f079d5`](https://sepolia.etherscan.io/tx/0xca1f26fdf031dc74c0b22a77ac4119bab9a45c6c71b9fd4c0a97d07aa6f079d5) | 12295104 | 13,422,055 | 7.06× | deployed [`0xDb7cf7d72dBAAf37051bd0Bd77f3c0429101ddDa`](https://sepolia.etherscan.io/address/0xDb7cf7d72dBAAf37051bd0Bd77f3c0429101ddDa) |
| 7 | RecruitmentRegistry | `deployer` | [`0xe1d507d1…b98d98`](https://sepolia.etherscan.io/tx/0xe1d507d1e288207e3d8ebb5437187b20e00044fe205108f51bd79ab0d8b98d98) | 12295105 | 34,155,640 | 7.11× | deployed [`0x51592Eba5fdb535B50DaBd59Ff9FD957c9FF8292`](https://sepolia.etherscan.io/address/0x51592Eba5fdb535B50DaBd59Ff9FD957c9FF8292) |
| 8 | SwarmPlacementAdapter | `deployer` | [`0x3d871a38…fabb1f`](https://sepolia.etherscan.io/tx/0x3d871a38bde7249e402375cbb7a00ecc0a6359ebbd6b1a2771ce2ecd9cfabb1f) | 12295106 | 9,491,057 | 7.02× | deployed [`0x73ba056ED973FE086380b45ce6CdbA8f3Cc65aD0`](https://sepolia.etherscan.io/address/0x73ba056ED973FE086380b45ce6CdbA8f3Cc65aD0) |
| 9 | TaskTenderSource | `deployer` | [`0xe0106f79…23642e`](https://sepolia.etherscan.io/tx/0xe0106f792b35191c3092a17947c9b986cfc73b48ad92824302ce93929623642e) | 12295107 | 1,771,187 | 6.51× | deployed [`0x0468884F369cD2392ee924af569e383907DcA2E3`](https://sepolia.etherscan.io/address/0x0468884F369cD2392ee924af569e383907DcA2E3) |
| 10 | AscendingBidSelection | `deployer` | [`0x5c70e2bf…9c83b7`](https://sepolia.etherscan.io/tx/0x5c70e2bfbe8bc623e8fb01434f1990598113415ccb95be2b69e6c797939c83b7) | 12295109 | 2,533,536 | 6.67× | deployed [`0x3b206701014A942248C7FB698FdA698F9fcb0E8e`](https://sepolia.etherscan.io/address/0x3b206701014A942248C7FB698FdA698F9fcb0E8e) |
| 11 | SwarmDecisionAdapter | `deployer` | [`0x3c5900ba…863a0e`](https://sepolia.etherscan.io/tx/0x3c5900ba5ae22901df8ef5be6b172dc5f451a2835ba0a8645ed9056898863a0e) | 12295110 | 19,268,085 | 7.06× | deployed [`0x5235E5105689C754A24255eE239cca6dAB3dab2b`](https://sepolia.etherscan.io/address/0x5235E5105689C754A24255eE239cca6dAB3dab2b) |
| 12 | task: mint | `deployer` | [`0x5dce0980…746f19`](https://sepolia.etherscan.io/tx/0x5dce09802623f903a06bdadc77e36358d5c7060c253388962890091ed0746f19) | 12295111 | 3,310,743 | 6.37× | ok |
| 13 | task: fund | `deployer` | [`0x65ce9084…6649aa`](https://sepolia.etherscan.io/tx/0x65ce9084163545c66a67f04df783cfb9d87ac673c27e1591e9c5a36cdc6649aa) | 12295121 | 381,329 | 3.33× | ok |
| 14 | task: freeze | `deployer` | [`0x675acf6f…492c90`](https://sepolia.etherscan.io/tx/0x675acf6fc471adbd2fceba5db658f9ab8c595165617969166dca2649a8492c90) | 12295122 | 131,851 | 2.64× | ok |
| 15 | mandate: register coord | `deployer` | [`0x94693a4a…a5b99b`](https://sepolia.etherscan.io/tx/0x94693a4a1cb4af53af7ab28f56d9389cda014471ab373e7e02ab2cfe81a5b99b) | 12295123 | 1,041,370 | 4.09× | ok |
| 16 | mandate: rival self-declares (refused) | `rival` | [`0xf49bc900…65e499`](https://sepolia.etherscan.io/tx/0xf49bc900e248e527e712f9e3867bdc540e597a915778f5c58566a952f165e499) | 12295124 | 33,688 | 0.93× | refused: `STR_NotPublisher` |
| 17 | A: form | `coord` | [`0x5acbafde…80b8a0`](https://sepolia.etherscan.io/tx/0x5acbafdef568a64a351fae06540547599a0fa0e69142bfe7447db0945a80b8a0) | 12295125 | 7,727,621 | 4.62× | ok |
| 18 | A: openCall (DELEGATED) | `coord` | [`0xd75085df…7f2405`](https://sepolia.etherscan.io/tx/0xd75085df84338c7ec2c89a5b2d114e1e6c6976db24a146ffc1e7220eaf7f2405) | 12295139 | 2,164,610 | 4.34× | ok |
| 19 | A: rival openCall (NONE, same task) | `rival` | [`0x81eaa9bb…d820c8`](https://sepolia.etherscan.io/tx/0x81eaa9bb2a9e43dbbc8199623e2eb3eaa26fece902c206a442ac3fe73cd820c8) | 12295140 | 1,940,265 | 4.38× | ok |
| 20 | A: rival openCall (DELEGATED, refused) | `rival` | [`0x4615933b…22b99e`](https://sepolia.etherscan.io/tx/0x4615933bc77f4b8cd68603a16f8e525ec6220334381ead8d954267627022b99e) | 12295141 | 62,360 | 1.13× | refused: `STR_MandateNotHeld` |
| 21 | A: authorize sink for callA | `coord` | [`0x2a64b6e6…89bb0d`](https://sepolia.etherscan.io/tx/0x2a64b6e6fb7e0e99bb76eff98c48764a1867aba56d2353dc55cd6e237c89bb0d) | 12295143 | 303,507 | 2.45× | ok |
| 22 | A: openRound 1 (BATCH, ranked module) | `coord` | [`0x37157105…7f976b`](https://sepolia.etherscan.io/tx/0x371571057db540f7691a87a7cfd20d70da2906c715a1824df17bdd3cc97f976b) | 12295144 | 1,704,719 | 4.44× | ok |
| 23 | A: assent w1 (ask 5, expires in 12 min) | `deployer` | [`0x469f954a…91f7bf`](https://sepolia.etherscan.io/tx/0x469f954af22ba498042e823bd679aa9da6c045c6b42f430b3dad282fbe91f7bf) | 12295145 | 2,149,372 | 4.44× | ok |
| 24 | A: assent w2 (ask 3) | `deployer` | [`0x0ba30694…7975c9`](https://sepolia.etherscan.io/tx/0x0ba30694a6f52473e1c54a907bea33c14c258d6710c487db039959b4a77975c9) | 12295146 | 1,953,520 | 4.34× | ok |
| 25 | A: assent w3 (ask 4) | `deployer` | [`0x97d54dd7…0d614a`](https://sepolia.etherscan.io/tx/0x97d54dd794d1f82deb66e61c7de21d1e5b78201caab37f28589d6c659b0d614a) | 12295147 | 1,953,544 | 4.34× | ok |
| 26 | A: assent c1 (ask 3) | `deployer` | [`0xe9a9fe77…35f340`](https://sepolia.etherscan.io/tx/0xe9a9fe77262240c979399c2f7cc79ac8853bcd39bca4414c132aeda42c35f340) | 12295148 | 1,953,482 | 4.34× | ok |
| 27 | A: assent rv (reviewer) | `deployer` | [`0xe1adb058…14523a`](https://sepolia.etherscan.io/tx/0xe1adb058dcdc1ef045376b327adea122a9744057cc8e42e6bfa0c9a48014523a) | 12295149 | 1,845,574 | 4.29× | ok |
| 28 | A: closeIntake (recruiter, early) | `coord` | [`0xefab15cb…a7135c`](https://sepolia.etherscan.io/tx/0xefab15cb8d6ae0f3897222c684d4a084af329ebde3656e9b6f3604b862a7135c) | 12295150 | 186,398 | 1.92× | ok |
| 29 | A: selectByModule | `deployer` | [`0xd5b8d9fc…69084c`](https://sepolia.etherscan.io/tx/0xd5b8d9fc0d66e0eb25869e65fc7754effbfb0e989b825e71ad4bdca32b69084c) | 12295151 | 959,958 | 2.15× | ok |
| 30 | A: deliver w2 | `deployer` | [`0x83576efb…b7b614`](https://sepolia.etherscan.io/tx/0x83576efb86419e9b8a3103a21702ff7619d58398d27d0f991926820b21b7b614) | 12295164 | 1,520,448 | 2.98× | ok |
| 31 | A: deliver c1 | `deployer` | [`0xaef2d326…677ed9`](https://sepolia.etherscan.io/tx/0xaef2d3266b1a46182cada61c47507611131517b657d83ff744ae222096677ed9) | 12295165 | 1,128,742 | 2.55× | ok |
| 32 | A: coverage before reviewer | | read | 12295165 | | | `{"met":false,"missing":["0x4d6df248c346f8e44caed1ae0425fc572afe51cc97c22054d85a5a492e3be35b"]}` |
| 33 | A: rosterMet before reviewer | | read | 12295165 | | | `false` |
| 34 | A: deliver rv | `deployer` | [`0x99ca382c…f388a9`](https://sepolia.etherscan.io/tx/0x99ca382c7d8e63c430bc7533f040a3180feef2e123c64497d0a10e6053f388a9) | 12295167 | 1,325,371 | 2.78× | ok |
| 35 | A: coverage after reviewer | | read | 12295167 | | | `{"met":true,"missing":[]}` |
| 36 | A: rosterMet after reviewer | | read | 12295167 | | | `true` |
| 37 | A: activate (ROSTER_MET, anyone) | `deployer` | [`0x30aba5a8…b16de4`](https://sepolia.etherscan.io/tx/0x30aba5a879aba2b20bc8354c4321508a7cf427af5d6cb049b4df7cc347b16de4) | 12295168 | 193,412 | 2.16× | ok |
| 38 | A: swarm state | | read | 12295168 | | | `{"state":2,"phase":0,"commitmentVersion":1}` |
| 39 | A: authorizedFor(w2, data:read-raw) | | read | 12295168 | | | `{"authorized":true,"termsVersion":1,"charterCurrent":true}` |
| 40 | A: authorizedFor(w2, publish:signoff) | | read | 12295168 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":true}` |
| 41 | A: closeRound 1 | `coord` | [`0x03fa9e07…2b1506`](https://sepolia.etherscan.io/tx/0x03fa9e07b93a5bbac3ba70c500b30e50f13a8e5eeb7c5a48917b66964f2b1506) | 12295169 | 166,277 | 2.16× | ok |
| 42 | A: round 1 | | read | 12295169 | | | `{"state":4,"outcome":1,"delivered":3,"assents":5}` |
| 43 | A: wait for w1's assent to expire | | wait | | | | until 2026-12-08T11:39:03.000Z |
| 44 | A-neg: deliver w1 after expiry (refused) | `deployer` | [`0x4e1ce9a8…6a4f60`](https://sepolia.etherscan.io/tx/0x4e1ce9a8b7ce98dfeb45a596a0b59a2ff7dc9970dea522558040d081716a4f60) | 12295189 | 28,710 | 0.83× | refused: `STR_OfferExpired` |
| 45 | A-neg: w1 applies on the swarm directly | `w1` | [`0x6454fd27…e3ba1c`](https://sepolia.etherscan.io/tx/0x6454fd274a58e31529b0f2b7da0b04fd316fc39c128c5b59b536159cebe3ba1c) | 12295190 | 641,739 | 3.45× | ok |
| 46 | A-neg: w1 member status (CANDIDATE, not ACTIVE) | | read | 12295190 | | | `{"status":1,"exitReason":0}` |
| 47 | A-neg: w1 placement (no delivery) | | read | 12295191 | | | `{"state":2,"selection":4,"deliveredAt":0}` |
| 48 | A-neg: expire w1 | `deployer` | [`0x3f45d293…85ee68`](https://sepolia.etherscan.io/tx/0x3f45d293b7c381e3b6065a28bbf479fc28650ade52bfc693c68137e04f85ee68) | 12295192 | 34,402 | 1.03× | ok |
| 49 | B: reportLapse rv (observer) | `deployer` | [`0x36d410e8…308a6c`](https://sepolia.etherscan.io/tx/0x36d410e8a0a7370374433cd7ef464dadfe7b2df17da9d76a37f7f38c53308a6c) | 12295193 | 250,368 | 3.11× | ok |
| 50 | B: reportLapse w2 (observer; w2 will leave instead of being replaced) | `deployer` | [`0x54755c46…af2e8d`](https://sepolia.etherscan.io/tx/0x54755c463ddcf7ed804b07e92a2c7b1ebc90298f4846961440c599b3e7af2e8d) | 12295194 | 250,368 | 3.11× | ok |
| 51 | B: lapseStanding rv (cure window running) | | read | 12295194 | | | `false` |
| 52 | B: openRound 2 (reviewer backfill) | `coord` | [`0x42d7414b…e51d85`](https://sepolia.etherscan.io/tx/0x42d7414b5f936bd36191adf6d77851c5af8d51273d20ade5b75a2a2728e51d85) | 12295196 | 1,371,165 | 4.36× | ok |
| 53 | B: assent rv2 (reviewer) | `deployer` | [`0x1c2af7b4…8092d3`](https://sepolia.etherscan.io/tx/0x1c2af7b4a66833447ac91cabe5ec732a0e277f534499c80aa64a59a5a78092d3) | 12295197 | 2,041,464 | 4.40× | ok |
| 54 | B: select rv2 DELIVERABLE | `coord` | [`0xf5b11ea6…380fe0`](https://sepolia.etherscan.io/tx/0xf5b11ea66de377b4483555e9f48a9aa2577588f7d77f99ec8150ce2155380fe0) | 12295205 | 172,139 | 2.28× | ok |
| 55 | B: wait for the cure window to pass | | wait | | | | until 2026-12-08T11:46:42.000Z |
| 56 | B: lapseStanding rv (standing) | | read | 12295223 | | | `true` |
| 57 | B3a: deliverSubstitute rv2 for rv | `deployer` | [`0xf0936288…500ded`](https://sepolia.etherscan.io/tx/0xf0936288a1e7b7a394e124f750ef1f9b89d40ecb038a1f3fde0571ed04500ded) | 12295225 | 1,582,519 | 2.87× | ok |
| 58 | B3a: rv member status (EXITED, REPLACED) | | read | 12295225 | | | `{"status":4,"exitReason":5}` |
| 59 | B3a: rv2 member status (ACTIVE) | | read | 12295226 | | | `{"status":2,"exitReason":0}` |
| 60 | B3a: rv2 receipt | | read | 12295226 | | | `{"kind":1,"method":2,"seatEpoch":"0","previous":"0xcf0ef916c94239185952d497e1b92703edbc7a4d2c6e3c57d2cb09e9e3ec3dce"}` |
| 61 | B3a: authorizedFor(rv, review) now false | | read | 12295226 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| 62 | B: closeRound 2 | `coord` | [`0xb662f941…c2fb49`](https://sepolia.etherscan.io/tx/0xb662f9414d683381c56f0aa000e8371e9434de0d339aa1184a5ba7a734c2fb49) | 12295228 | 159,331 | 2.28× | ok |
| 63 | B3b: w2 leaves the swarm | `w2` | [`0xf532e8a4…52e6bc`](https://sepolia.etherscan.io/tx/0xf532e8a4417ffd556fc7eaf272feeb90caa3d6fa58ccdb171d368e2dc652e6bc) | 12295229 | 205,291 | 2.36× | ok |
| 64 | B3b: coverage after w2 left | | read | 12295229 | | | `{"met":false,"missing":["0x0e3a19745aa9b7079f93a3673c0bba2e976f355a1a9469cbe536fcb9df620fc1"]}` |
| 65 | B3c: openRound 3 (worker backfill) | `coord` | [`0x47009514…4a4667`](https://sepolia.etherscan.io/tx/0x47009514c870d4e6da4db31c6a5a9c94ba8abf6917357095f08c0d5ef84a4667) | 12295230 | 1,371,165 | 4.36× | ok |
| 66 | B3c: assent w3 (worker) | `deployer` | [`0xa311a250…968989`](https://sepolia.etherscan.io/tx/0xa311a250593e68b2faf69c05e21495534bdec2471484b90064b4345247968989) | 12295231 | 1,943,520 | 4.34× | ok |
| 67 | B3c: select w3 DELIVERABLE | `coord` | [`0x578cc05f…992a35`](https://sepolia.etherscan.io/tx/0x578cc05f778c93db4ed34e412d52d5c68e2bb61930fc9a49e299c1e94a992a35) | 12295242 | 172,139 | 2.28× | ok |
| 68 | B3b: deliverSubstitute w3 for w2 (refused: w2 left) | `deployer` | [`0x34096156…5f292d`](https://sepolia.etherscan.io/tx/0x3409615664d80f27dc6ec1d1fb06da0faaee5c3395b67e9dd6b72faf185f292d) | 12295243 | 189,144 | 1.03× | refused: `SPA_PreviousNotSeated` |
| 69 | B3c: deliver w3 (ordinary admission fills the vacancy) | `deployer` | [`0xc69ef5f6…ab5951`](https://sepolia.etherscan.io/tx/0xc69ef5f6ce4a7d0bbf3f58abe21308c0b7ec09473329600e1fd6c928c7ab5951) | 12295244 | 1,227,502 | 2.67× | ok |
| 70 | B3c: coverage restored | | read | 12295244 | | | `{"met":true,"missing":[]}` |
| 71 | B3c: w3 receipt | | read | 12295244 | | | `{"kind":1,"method":1,"seatEpoch":"0"}` |
| 72 | B: closeRound 3 | `coord` | [`0x89878df0…ebe13b`](https://sepolia.etherscan.io/tx/0x89878df0a87c83e63271b1c4692af7ae4b2adb8e560fb21c7e4279582cebe13b) | 12295246 | 159,331 | 2.28× | ok |
| 73 | D: openRound 4 (work package, terms v2) | `coord` | [`0x657feed5…982c62`](https://sepolia.etherscan.io/tx/0x657feed534bf3e0cbce2e2d040338ea3239e67f663dc88af525437f8c3982c62) | 12295247 | 1,371,153 | 4.36× | ok |
| 74 | D: assent c1 (incumbent worker, terms v2, no charter carried) | `deployer` | [`0x372d58e2…54764c`](https://sepolia.etherscan.io/tx/0x372d58e2103ac3e1374c997a7e8bb7e9e41998fc2ea87c62d599fdc86b54764c) | 12295248 | 1,287,274 | 4.04× | ok |
| 75 | D: select c1 DELIVERABLE | `coord` | [`0x694d1aac…f6a606`](https://sepolia.etherscan.io/tx/0x694d1aacd575562021b9039d53e298d4964e452bd174c0b4d8888e5734f6a606) | 12295260 | 172,127 | 2.28× | ok |
| 76 | D: worker seats before | | read | 12295260 | | | `{"active":2,"suspended":0}` |
| 77 | D: deliver c1 (INCUMBENT) | `deployer` | [`0xbef3e0b6…d6860a`](https://sepolia.etherscan.io/tx/0xbef3e0b6651a0bd2d570caa88386633733bdf8922e9aeaac1b050c1537d6860a) | 12295262 | 567,522 | 2.10× | ok |
| 78 | D: worker seats after (unchanged) | | read | 12295262 | | | `{"active":2,"suspended":0}` |
| 79 | D: c1 receipt | | read | 12295262 | | | `{"kind":2,"method":3,"seatEpoch":"0"}` |
| 80 | D: authorizedFor(c1 new receipt, data:read-raw) | | read | 12295263 | | | `{"authorized":true,"termsVersion":1,"charterCurrent":true}` |
| 81 | D: closeRound 4 | `coord` | [`0x45e71610…e63927`](https://sepolia.etherscan.io/tx/0x45e7161074fd611171ded30400ed30b253fbe0cbcf1d3d43aac5f436b3e63927) | 12295264 | 159,319 | 2.28× | ok |
| 82 | C: form (AMEND = council) | `coord` | [`0x8824c326…267887`](https://sepolia.etherscan.io/tx/0x8824c326385a367dc1b7018920f6d7c90cd24b9256f2ebe9b120874a7a267887) | 12295265 | 8,064,061 | 4.66× | ok |
| 83 | C: openCall (NONE) | `coord` | [`0xec6bae47…befc85`](https://sepolia.etherscan.io/tx/0xec6bae47bde231790b84da6b9d542fbb7f8ccf852d2b098bcab3c422a3befc85) | 12295277 | 2,162,715 | 4.42× | ok |
| 84 | C: authorize sink for callC | `coord` | [`0x3067e8ce…3ce32c`](https://sepolia.etherscan.io/tx/0x3067e8ce26479df7b4919389101bb96c67dcbc33ca2e9c4c50067d9b993ce32c) | 12295278 | 417,361 | 2.79× | ok |
| 85 | C: openRound 1 (ROLLING, coord selects) | `coord` | [`0x01329786…8065fd`](https://sepolia.etherscan.io/tx/0x01329786d68480d74b6b1b39c71c2143c98cf7777ae20fe366a8353fe68065fd) | 12295279 | 2,038,067 | 4.49× | ok |
| 86 | C: assent c1 (verifier) | `deployer` | [`0x092bc043…b6b8f6`](https://sepolia.etherscan.io/tx/0x092bc04347507595b1f6e3f7f0d592dc2a295b6d051fcba2031cb3dab4b6b8f6) | 12295280 | 1,943,544 | 4.35× | ok |
| 87 | C: assent c2 (verifier) | `deployer` | [`0xdce12372…cc6e00`](https://sepolia.etherscan.io/tx/0xdce123723ed7a642b54640ebeedbaafe15539cf2a0c259f00bfea7f1afcc6e00) | 12295281 | 1,845,598 | 4.29× | ok |
| 88 | C: assent c3 (verifier) | `deployer` | [`0x5ad9b45b…cf8392`](https://sepolia.etherscan.io/tx/0x5ad9b45bbd1117e10534dd33d5d73e3035b3d8c1bf9f5310c3f366d4afcf8392) | 12295282 | 1,845,586 | 4.29× | ok |
| 89 | C: assent w1 as Q (worker: review + raw data) | `deployer` | [`0x0c050317…d0eb65`](https://sepolia.etherscan.io/tx/0x0c050317f54fa7a6c30d306ef3dea2fbc541d3d3620bfe0d3ae64f412ad0eb65) | 12295283 | 1,747,678 | 4.23× | ok |
| 90 | C: assent rv as R (reviewer: internal review only) | `deployer` | [`0x493e7ce6…228e28`](https://sepolia.etherscan.io/tx/0x493e7ce6af4af1dedecaf0b975693b1d081ec109028052405745c2cb2f228e28) | 12295284 | 1,747,704 | 4.23× | ok |
| 91 | C: select all five DELIVERABLE | `coord` | [`0x5c4548a7…ff408a`](https://sepolia.etherscan.io/tx/0x5c4548a74bffdc4610535c2b970b6f5a1cf9d121ee7d000f3a3dbb8105ff408a) | 12295296 | 746,355 | 3.10× | ok |
| 92 | C: deliver pCc1 | `deployer` | [`0x345b984d…bcde0e`](https://sepolia.etherscan.io/tx/0x345b984d63046b7ff176f49973da424d70058db5094a0e7aa1d6e6b3dabcde0e) | 12295297 | 1,521,212 | 2.97× | ok |
| 93 | C: deliver pCc2 | `deployer` | [`0x7f9bebe2…29e563`](https://sepolia.etherscan.io/tx/0x7f9bebe2b845aeea63174e873a6a5b0577ba82129680650a7997a8cd7f29e563) | 12295298 | 1,129,506 | 2.55× | ok |
| 94 | C: deliver pCc3 | `deployer` | [`0xf72e3703…6201f5`](https://sepolia.etherscan.io/tx/0xf72e3703ea1b30fe15a7fbea0a0f8d441f86ced1285238d24ffde520c26201f5) | 12295299 | 1,129,532 | 2.55× | ok |
| 95 | C: deliver pQ | `deployer` | [`0x0a76d819…c0e3b0`](https://sepolia.etherscan.io/tx/0x0a76d81903886def037913fa8e2603b7960b103cc66a2de0164fb32183c0e3b0) | 12295300 | 1,324,583 | 2.78× | ok |
| 96 | C: deliver pR | `deployer` | [`0xac64a021…52bad0`](https://sepolia.etherscan.io/tx/0xac64a021caab94df47431e4203583211e317e5add0f1a37941f1cd2cf652bad0) | 12295301 | 1,325,346 | 2.78× | ok |
| 97 | C: activate | `deployer` | [`0x2fd4db9f…cc3e03`](https://sepolia.etherscan.io/tx/0x2fd4db9fd2435fd68cd357a96b36388adddfd7c45f12ff4f12163685accc3e03) | 12295302 | 200,361 | 2.08× | ok |
| 98 | C: coverage | | read | 12295302 | | | `{"met":true,"missing":[]}` |
| 99 | C1: council.open AMEND (material: new commitment) | `deployer` | [`0xfa97b359…67db0c`](https://sepolia.etherscan.io/tx/0xfa97b35969971d28b5721bf3f0213a2339ce52b8f6098463e18f037d0567db0c) | 12295303 | 5,876,737 | 4.36× | ok |
| 100 | C1: c1 votes yes | `c1` | [`0x95ba7aa1…2caeb3`](https://sepolia.etherscan.io/tx/0x95ba7aa15e7d8e28bf60003b013c97a2955a6f6c8b3deb63c6b609f8562caeb3) | 12295323 | 275,838 | 2.61× | ok |
| 101 | C1: c2 votes yes | `c2` | [`0x13de49a5…7886b7`](https://sepolia.etherscan.io/tx/0x13de49a518596863a12eeecdf4b60e25888001941e4c27d854b37344837886b7) | 12295324 | 178,459 | 2.00× | ok |
| 102 | C1: settleRound | `deployer` | [`0xabace57a…15bfb1`](https://sepolia.etherscan.io/tx/0xabace57a87d327e7dc5e7d6d29e50ea116f5d62e7ebb595a03f3db89d615bfb1) | 12295325 | 119,296 | 1.15× | ok |
| 103 | C1: decision result | | read | 12295325 | | | `{"state":4,"outcomeType":1,"outcomeYes":true,"effectClass":1,"consumer":"0x5235E5105689C754A24255eE239cca6dAB3dab2b"}` |
| 104 | C1: council.execute (the AMEND authority amends) | `deployer` | [`0x2c9f5572…352e53`](https://sepolia.etherscan.io/tx/0x2c9f55720df3e1cb100688f46f85f4c3612afcd3a3806f878ebb516d88352e53) | 12295326 | 573,875 | 2.21× | ok |
| 105 | C1: swarm C after amendment | | read | 12295326 | | | `{"state":2,"charterHash":"0xc3149cf8dafebe94c502b9d59902a0e97edaa7b04b8c6787b940973235ac1869","charterVersion":2,"commitmentVersion":2,"exitWindowUntil":1796904540}` |
| 106 | C2: R member status (still ACTIVE) | | read | 12295326 | | | `{"status":2,"exitReason":0}` |
| 107 | C2: R accepted commitment version (old) | | read | 12295327 | | | `{"charterHash":"0xc2c68488218e297a39e2a82be2b25feec711eab5867d1b94de5212c8bbf4b291","charterVersion":1,"commitmentVersion":1}` |
| 108 | C3: authorizedFor(R, publish:signoff) false | | read | 12295327 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| 109 | C3: authorizedFor(R, review:internal) true, charter not current | | read | 12295327 | | | `{"authorized":true,"termsVersion":1,"charterCurrent":false}` |
| 110 | C4: Q accepts charter v2 | `w1` | [`0x2bba66ab…8f4357`](https://sepolia.etherscan.io/tx/0x2bba66ab75e1e53eb2ecd51b99c8af1c30a349c371fea46d2b246ea8f98f4357) | 12295328 | 98,194 | 1.44× | ok |
| 111 | C4: Q reaffirms (publish + raw data) | `w1` | [`0x9c8c1d6a…17ecc8`](https://sepolia.etherscan.io/tx/0x9c8c1d6a777a4e1b0e198abd4d17ca353d0983319c5a8def3eeb72d84017ecc8) | 12295329 | 64,397 | 1.31× | ok |
| 112 | C4: authorizedFor(Q, publish:signoff) true, v2, charter current | | read | 12295329 | | | `{"authorized":true,"termsVersion":2,"charterCurrent":true}` |
| 113 | C4: authorizedFor(R, publish:signoff) still false | | read | 12295329 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| 114 | C: closeRound 1 | `coord` | [`0x47039794…d3a49e`](https://sepolia.etherscan.io/tx/0x470397944898125a5fc3d5e8da5b70023d50d86cf792db155041f5262dd3a49e) | 12295330 | 173,223 | 2.06× | ok |
| 115 | C: round 1 | | read | 12295330 | | | `{"state":4,"outcome":1,"delivered":5}` |
| 116 | NativeBondModule | `deployer` | [`0xff169917…d49080`](https://sepolia.etherscan.io/tx/0xff1699176b72840412c93f3979085541a024610168e6a2a3353e89afded49080) | 12295331 | 4,804,042 | 6.78× | deployed [`0x3C30c87D03487241CcC12384Af5f4E471fFa1477`](https://sepolia.etherscan.io/address/0x3C30c87D03487241CcC12384Af5f4E471fFa1477) |
| 117 | fund b1 | `deployer` | [`0x13286045…ecaa0c`](https://sepolia.etherscan.io/tx/0x132860454a3e7dd94ae336042ef28a9c6aa74ec260a6e0c3a77c1d1937ecaa0c) | 12295332 | 204,600 | 9.74× | ok |
| 118 | R2: openRound 5 (bonded worker round) | `coord` | [`0xe55e9e2b…1fc820`](https://sepolia.etherscan.io/tx/0xe55e9e2bd61b9642dd7b8fcc6e58ee38736625350821f2c55d88952f511fc820) | 12295333 | 1,479,313 | 4.42× | ok |
| 119 | R2: rival deposits 1 wei in the bonded round | `rival` | [`0xcaa65f7a…dd21c7`](https://sepolia.etherscan.io/tx/0xcaa65f7a0af85000b3db70288d2d56fc81c95e6d9a1ea3184054710c28dd21c7) | 12295334 | 248,700 | 3.44× | ok |
| 120 | R2: deposit record of b1's placement (empty) | | read | 12295334 | | | `"0x0000000000000000000000000000000000000000"` |
| 121 | R2: deposit record of the rival's own placement | | read | 12295335 | | | `"0xf9eC1152c500B890e295721E43EF8e3D96E6548D"` |
| 122 | R2: rival reclaims | `rival` | [`0x34bb062f…5a4332`](https://sepolia.etherscan.io/tx/0x34bb062ff32281a10bfbba68ab3d8fd23de2cbe6689e503ba81bb3b1175a4332) | 12295336 | 43,073 | 1.24× | ok |
| 123 | R2: deposit record of the rival's placement after reclaim (cleared) | | read | 12295336 | | | `"0x0000000000000000000000000000000000000000"` |
| 124 | R2: b1 deposits the bond | `b1` | [`0x71938a30…01cee6`](https://sepolia.etherscan.io/tx/0x71938a30583db5e1cc73f26c1968fb152156b762f2f9b9b31095144a7201cee6) | 12295337 | 248,700 | 3.44× | ok |
| 125 | R2: rival relays b1's assent with a substituted charter signature (refused) | `rival` | [`0xa58e2d33…da33cf`](https://sepolia.etherscan.io/tx/0xa58e2d33679d75c4681b48204dd244920996ef74b0eb07804949c88f16da33cf) | 12295338 | 66,456 | 1.64× | refused: `STR_BadSignature` |
| 126 | R2: b1 assent nonce after the refused relay (unchanged) | | read | 12295338 | | | `0` |
| 127 | R2: assent b1 (relayed with its own charter signature) | `deployer` | [`0x1ee15b5c…0dd4ba`](https://sepolia.etherscan.io/tx/0x1ee15b5c4d55ce3a8b67c7ebd2883f16ac98bbcbd8b357ac8c914ae6f20dd4ba) | 12295339 | 2,041,438 | 4.40× | ok |
| 128 | R2: b1 assent nonce after the genuine relay | | read | 12295339 | | | `1` |
| 129 | R2: select b1 DELIVERABLE | `coord` | [`0x7d236cea…aac267`](https://sepolia.etherscan.io/tx/0x7d236cea8041a3809908d716e829a55aa11f4e9cbc78b409812123a3faaac267) | 12295354 | 172,139 | 2.28× | ok |
| 130 | R2: deliver b1 (locks b1's own deposit) | `deployer` | [`0x7ec898be…f31648`](https://sepolia.etherscan.io/tx/0x7ec898be50f55b25a9047299f7a1ad935c967615ea56726e522ecd157ef31648) | 12295355 | 1,350,282 | 2.73× | ok |
| 131 | R2: bond locked for b1 | | read | 12295356 | | | `"1000000000000000"` |
| 132 | R2: b1 member status (ACTIVE) | | read | 12295356 | | | `{"status":2,"exitReason":0}` |
| 133 | R2: b1 receipt | | read | 12295356 | | | `{"state":3,"kind":1,"method":1,"seatEpoch":"0"}` |
| 134 | R2: closeRound 5 | `coord` | [`0x35e8d71b…f36cda`](https://sepolia.etherscan.io/tx/0x35e8d71bd844cd8d8f88493c04819f130b529332976fcf41891e95f96af36cda) | 12295358 | 159,331 | 2.28× | ok |

## What the run shows

- **Mandate is a registration, not a claim** (step "mandate: register coord" vs "mandate: rival self-declares (refused)" → `STR_NotPublisher`; "A: rival openCall (DELEGATED, refused)" → `STR_MandateNotHeld`). Only the task publisher can bind a DELEGATED call to the task, and the binding carries the task version.
- **Two calls on one task are legitimate** (`callA2`): the coordinator opens a second call bound to the same task without disturbing the first.
- **Case A — batch intake, deterministic selection, delivery re-checks, expiry.** Round 1 freezes the pool (`poolRoot`), `AscendingBidSelection` ranks lowest bid first (ties by assent order), the reviewer (bid 0) ranks first, and the two cheapest workers plus the reviewer are delivered; coverage and `rosterMet` read false before the reviewer and true after; the swarm reads ACTIVE. Worker 1's offer expired before delivery and the delivery was refused (`STR_OfferExpired`); applying on the swarm directly leaves w1 a CANDIDATE with no receipt.
- **Case B — response duty, substitution vs backfill.** The observer reports a lapse on the reviewer; `lapseStanding` is false during the cure window and true after it; `deliverSubstitute` seats rv2 with method SUBSTITUTE and `previous` pointing at rv's receipt, and rv's `authorizedFor(review)` turns false. Worker 2 leaves on its own: substitution for it is refused (`SPA_PreviousNotSeated`), coverage reads unmet, and a fresh round backfills w3 with method ADMIT.
- **Case D — the INCUMBENT receipt.** A work-package round with terms v2 is opened; council member c1, already seated, is delivered a second receipt of kind INCUMBENT whose `authorizedFor` covers the new action set while the seat is not re-admitted (seat counts unchanged).
- **Case C — charter amendment through the ERC-8436 council.** The AMEND authority is the decision adapter; the amendment is proposed, voted and enacted on the live ACDF registry; afterwards R's receipt reads `charterCurrent = false` while its internal-review authorization stands and its sign-off authorization is false; Q reaffirms and gets `termsVersion` 2 with `charterCurrent = true`. Non-reaffirmation changed nothing by itself (ERC-8447 §9.1).
- **R2 — the two revision-2 fixes.** Round 5 of the Case A call names `NativeBondModule` as its bond. The rival deposits 1 wei "in the round": the deposit lands on the rival's own placement id, b1's deposit record stays empty, and the rival's reclaim clears its record entirely — the pre-emption revision 1 allowed has nothing to attach to. The rival then submits b1's signed assent with a substituted charter signature: refused (`STR_BadSignature`), b1's assent nonce still 0. The genuine relay of the same signature goes through (nonce 1), the coordinator selects b1, and the delivery locks b1's own 0.001 ETH deposit and seats b1 `ACTIVE` in the live ERC-8447 swarm.
