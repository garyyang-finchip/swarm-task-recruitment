# Sepolia evidence run — Swarm Task Recruitment reference implementation (revision 1)

Chain: Sepolia (chain id 11155111). Deployer: [`0x7aef15A03b0dFE6992418Becd45C4DF693e10a37`](https://sepolia.etherscan.io/address/0x7aef15A03b0dFE6992418Becd45C4DF693e10a37). Blocks 12271150–12271360, 81 transactions and 33 reads, 167,861,958 gas in total. Every transaction below did what the step list expected on the first attempt: 77 succeeded (status 1) and 4 were refused by the contracts as the step required (status 0, marked "refused" below, with the revert selector read back by replaying the call at the block); nothing was retried, replaced or skipped. One transaction precedes the run and is not part of it: the deployer's first funding transfer ([`0x92f1d94e…571537`](https://sepolia.etherscan.io/tx/0x92f1d94ebee7f9f8403dc825ccfe0f4719d8375251d35a669c917a50ea571537), nonce 0, block 12271080) ran out of gas under the Glamsterdam account-creation cost before the gas policy was raised; the step list was then re-planned from nonce 1 and nothing else had been broadcast.

The run deploys the reference contracts of revision 1 (now `assets/erc-8536/contracts`; built before the number assignment from the same files under `assets/erc-9999/contracts`, so the metadata hash appended to the deployed bytecode reflects the old source paths) and executes the four end-to-end cases of the test suite (`test/STRCaseA.t.sol` … `test/STRCaseD.t.sol`) against the **live** ERC-8447 swarm registry, the **live** ERC-8436 registry and the **live** ERC-8414 task token on Sepolia, with the same step list that `tools/sepolia/run.js` runs against a local node (`tools/sepolia/rehearse.sh`). Machine-readable record: `deployments/sepolia.json`; per-batch receipts: `deployments/sepolia/receipts-*.json`; the signed transactions as broadcast: `deployments/sepolia/batch-*.json`.

Sepolia runs the Glamsterdam fork (since 2026-10-06), whose state-creation repricing (EIP-8037) makes every deployment and every fresh storage write several times more expensive than on a pre-Glamsterdam node. The "ratio" column compares each transaction's gas with the same step on the local rehearsal chain (Cancun pricing); the gas limits were set to twelve times the rehearsal usage for that reason.

## Contracts

| Contract | Address | Deployment | Gas |
|---|---|---|---|
| PlacementLib | [`0x7642171231d4107390b18932aa3B670ECCe83045`](https://sepolia.etherscan.io/address/0x7642171231d4107390b18932aa3B670ECCe83045) | [`0x67e578c3…73993b`](https://sepolia.etherscan.io/tx/0x67e578c36a702a7ec7ed19c143a6a1b07ad3a0245917fcd7bc7863276373993b) (block 12271156) | 13,422,055 |
| RecruitmentRegistry | [`0x4CE863b29b5ff467BE3A2008774c275d711A5604`](https://sepolia.etherscan.io/address/0x4CE863b29b5ff467BE3A2008774c275d711A5604) | [`0xd01f8bf7…c98618`](https://sepolia.etherscan.io/tx/0xd01f8bf7bf313bee0ebb69ae5746cff17be8e8cd5595399217187090e9c98618) (block 12271157) | 34,014,963 |
| SwarmPlacementAdapter | [`0xfbb7637E23e7570B68049FF23cb82DB555890B56`](https://sepolia.etherscan.io/address/0xfbb7637E23e7570B68049FF23cb82DB555890B56) | [`0x39044c80…9991fe`](https://sepolia.etherscan.io/tx/0x39044c805174c1e99dee23e73d6ea05505a8b83ba4fc1c01d13c9332f79991fe) (block 12271158) | 9,491,057 |
| TaskTenderSource | [`0x010D549A95e49Ad9F86FDa44C20b8A1704498536`](https://sepolia.etherscan.io/address/0x010D549A95e49Ad9F86FDa44C20b8A1704498536) | [`0x8d5ad454…3e3b06`](https://sepolia.etherscan.io/tx/0x8d5ad454766252f328de63b14a8cefd3bd825167095b8dd5eca29240553e3b06) (block 12271159) | 1,771,187 |
| AscendingBidSelection | [`0xba26ae11BE18B434fc7caE6C31A3958464Af8545`](https://sepolia.etherscan.io/address/0xba26ae11BE18B434fc7caE6C31A3958464Af8545) | [`0xfa27d167…2f4f5c`](https://sepolia.etherscan.io/tx/0xfa27d1676c1dbe5567d8448f1c09915a3d2c6aa96c593ef32080169c832f4f5c) (block 12271160) | 2,533,548 |
| SwarmDecisionAdapter (council, 2 of 3) | [`0xFae7cf1257275D89966fB0DaB92c15B6A7abA108`](https://sepolia.etherscan.io/address/0xFae7cf1257275D89966fB0DaB92c15B6A7abA108) | [`0x73a5556c…e67e52`](https://sepolia.etherscan.io/tx/0x73a5556c13d6fc603404745496bef6039d73105f95de783b6345afba92e67e52) (block 12271161) | 19,268,085 |

Compiler: solc 0.8.24+commit.e11b9ed9, optimizer enabled (runs 1), via-IR, EVM version cancun, metadata hash ipfs — the settings of `foundry.toml`. `RecruitmentRegistry` is linked against `PlacementLib`. `SwarmPlacementAdapter` takes the recruitment registry and the ERC-8447 registry; `TaskTenderSource` is stateless; `AscendingBidSelection` takes the recruitment registry; the decision adapter (the ERC-8447 reference council, 2 of 3) is the AMEND authority of the Case C swarm.

Live dependencies: ERC-8447 `SwarmRegistry` [`0x2C1065a0a892619c1c4288abaf319326C303a1bc`](https://sepolia.etherscan.io/address/0x2C1065a0a892619c1c4288abaf319326C303a1bc), ERC-8436 `ACDFRegistry` [`0x3bE57E74f2E7c280073b6B16A1Db3F562758dB01`](https://sepolia.etherscan.io/address/0x3bE57E74f2E7c280073b6B16A1Db3F562758dB01), ERC-8414 `TaskToken` [`0xA62059A498E40C4Ae4aF926E2B00C1Ff122bDdb7`](https://sepolia.etherscan.io/address/0xA62059A498E40C4Ae4aF926E2B00C1Ff122bDdb7) (the task is token `53`, task hash `0x7f88af9c5949dac2096630a39e7b04d1bd6f285ac1ee2041f0cdde82cc06685e`).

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

## Identifiers

| Item | Value |
|---|---|
| Case A swarm | `0x6b56ca6c81aec3a986fd0d60624c2b9e7dddf331c65e3cde7159ad66afe74875` |
| Case A call | `0xccbf89fa0c5862d1cc1e49bc7d04b9dbb2237dcfbe4b89b455051398102b039d` |
| Case A second call (same task, legitimate) | `0xd4d78a282337a40b047fead8775d6378d700a9902ad5d079ba71d0aef5a2822f` |
| Case A round 1 (BATCH, ascending bid) | `0x1240c33a92b6b3256acbd7aef252dbbc1318fcb299bad999c73e7b7e18a5424d` — pool root `0x34989612cf09e83cd7f516911ade8a043e1cf5812cdce2114594146924720217` |
| Case A round 2 (substitution of the reviewer) | `0xe61fb466af68e743a307a010e63d359f6b28f373f9dace1451532ad97c37528e` |
| Case A round 3 (backfill after worker 2 left) | `0x37ee78f3d0ac66f1bb37348a086fca3bffbf6e03cac9cd18da6babc53ec05503` |
| Case A round 4 (work package, terms v2; INCUMBENT receipt) | `0xd6d7787bbe67f9c57a3b0a96f44b60fb27955bdd8b56d67223b387d52706ac64` |
| Case C swarm (AMEND = council) | `0x821c82f78a001e692087391696bb921e232d8dfe0a3505ba713eac469a2e3d3f` |
| Case C call | `0x931a300122a29d569912495fab6adc60d2bb652e3aa0945713c7d843cbd313f3` |
| Case C round 1 | `0xad4b775bc29ac5774782d6ea937bab116d2f6eaea4f0ea7d0184d024ec876339` |
| Case C amendment issue (ERC-8436) | `0x501e4aa54880e42c440eee584e45a856cf32630cc3edfc25c12b24ebeac1d9f9` |

Placement ids (round, account): w1 `0x7738a15aa8751ca7dfcbcade2b91a81477c54faabcd04a0ff5b5b994798e30a6`, w2 `0x5741a52c39c84838f4a4a1d8a9c5756d139233526b6fdd98587b80b0dba09db3`, w3 `0x4378ab972aaaa1d892bd053db0bfa16fe5ef5f1df17c5f31234a9fc0b916652e`, c1 `0xff38533ea8defe9080412651cb4cf539df3280dbd89f0cac79298e0f12afaaa6`, rv `0xa28443120511c6e0669cff1477935f274bd227439d3b5ec1e7953d351a4ca649`, rv2 `0x8ded42aa1a865c65d456846571c63ef89263e0b741b861bf40332283dce4f938`, w3 (round 3) `0x29c3bf7ec55af0e2de147ed933818355caced87dcc1f8eab75196d434053539b`, c1 (round 4) `0xb29bb41200cd43565524f553010ae8f41b311270aa2f3900cf49a7997712d1d1`; Case C: c1 `0xc3d6518b775430813f339ea673be88d49be11438cbc76eb6cc1e7ca34e69b3e3`, c2 `0x3f45fd486c8db3237edeaca9d687cdce64d4cd4d1e5fcbfe06f54a47ee32e791`, c3 `0x6b642390397d7958b33fd21a164a7c3d6beb1f3a2c4ec84e8da58205606f3b85`, Q `0x2c2fd693a303c2dba051491a27a015846e193282e06dee3ba17f381d2ad12b27`, R `0x04384d0ee531a7f814bf7a3ab011ba364fe7386fa39a3356999f19383b57d854`.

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
| B3a: rv2 receipt | `{"kind":1,"method":2,"seatEpoch":"0","previous":"0xa28443120511c6e0669cff1477935f274bd227439d3b5ec1e7953d351a4ca649"}` |
| B3a: authorizedFor(rv, review) now false | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| B3b: coverage after w2 left | `{"met":false,"missing":["0x0e3a19745aa9b7079f93a3673c0bba2e976f355a1a9469cbe536fcb9df620fc1"]}` |
| B3c: coverage restored | `{"met":true,"missing":[]}` |
| B3c: w3 receipt | `{"kind":1,"method":1,"seatEpoch":"0"}` |
| D: worker seats before | `{"active":2,"suspended":0}` |
| D: worker seats after (unchanged) | `{"active":2,"suspended":0}` |
| D: c1 receipt | `{"kind":2,"method":3,"seatEpoch":"0"}` |
| D: authorizedFor(c1 new receipt, data:read-raw) | `{"authorized":true,"termsVersion":1,"charterCurrent":true}` |
| C: coverage | `{"met":true,"missing":[]}` |
| C1: decision result | `{"state":4,"outcomeType":1,"outcomeYes":true,"effectClass":1,"consumer":"0xFae7cf1257275D89966fB0DaB92c15B6A7abA108"}` |
| C1: swarm C after amendment | `{"state":2,"charterHash":"0xc3149cf8dafebe94c502b9d59902a0e97edaa7b04b8c6787b940973235ac1869","charterVersion":2,"commitmentVersion":2,"exitWindowUntil":1796584932}` |
| C2: R member status (still ACTIVE) | `{"status":2,"exitReason":0}` |
| C2: R accepted commitment version (old) | `{"charterHash":"0xc2c68488218e297a39e2a82be2b25feec711eab5867d1b94de5212c8bbf4b291","charterVersion":1,"commitmentVersion":1}` |
| C3: authorizedFor(R, publish:signoff) false | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| C3: authorizedFor(R, review:internal) true, charter not current | `{"authorized":true,"termsVersion":1,"charterCurrent":false}` |
| C4: authorizedFor(Q, publish:signoff) true, v2, charter current | `{"authorized":true,"termsVersion":2,"charterCurrent":true}` |
| C4: authorizedFor(R, publish:signoff) still false | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| C: round 1 | `{"state":4,"outcome":1,"delivered":5}` |

## Steps

Transactions, reads (in the order the relay made them) and waits, numbered as in `tools/sepolia/run.js`.

| # | Step | From | Tx | Block | Gas | Ratio | Result |
|---|---|---|---|---|---|---|---|
| 0 | fund coord | `deployer` | [`0xdb2ed4be…49fdc9`](https://sepolia.etherscan.io/tx/0xdb2ed4bea39ce2357f72397cc76502ccfcf2c05e1c3b688533d652bf0749fdc9) | 12271150 | 204,600 | 9.74× | ok |
| 1 | fund rival | `deployer` | [`0xeec74d8e…41a1f8`](https://sepolia.etherscan.io/tx/0xeec74d8e864e65182ffc475321b93f8a022f8847edd1d570b544c9337041a1f8) | 12271151 | 204,600 | 9.74× | ok |
| 2 | fund w1 | `deployer` | [`0x9f313a0e…acb9f9`](https://sepolia.etherscan.io/tx/0x9f313a0ea79996bd73b99ac9c849fe3aa4ee75a9dafe540526a2c8498facb9f9) | 12271152 | 204,600 | 9.74× | ok |
| 3 | fund w2 | `deployer` | [`0xdc5a3224…8a61f0`](https://sepolia.etherscan.io/tx/0xdc5a32243805436f8ac0130746357583f0899d08daedd0bc84a1a5727d8a61f0) | 12271153 | 204,600 | 9.74× | ok |
| 4 | fund c1 | `deployer` | [`0x70267f1b…e9c414`](https://sepolia.etherscan.io/tx/0x70267f1b65929c7b85c5e8ced409a031d99312cbe731c2413cfbfccef8e9c414) | 12271154 | 204,600 | 9.74× | ok |
| 5 | fund c2 | `deployer` | [`0xad6842c3…e4423c`](https://sepolia.etherscan.io/tx/0xad6842c3207c32a14e21b163297b480d39aeec8d1ce58c31394a7dde44e4423c) | 12271155 | 204,600 | 9.74× | ok |
| 6 | PlacementLib | `deployer` | [`0x67e578c3…73993b`](https://sepolia.etherscan.io/tx/0x67e578c36a702a7ec7ed19c143a6a1b07ad3a0245917fcd7bc7863276373993b) | 12271156 | 13,422,055 | 7.06× | deployed [`0x7642171231d4107390b18932aa3B670ECCe83045`](https://sepolia.etherscan.io/address/0x7642171231d4107390b18932aa3B670ECCe83045) |
| 7 | RecruitmentRegistry | `deployer` | [`0xd01f8bf7…c98618`](https://sepolia.etherscan.io/tx/0xd01f8bf7bf313bee0ebb69ae5746cff17be8e8cd5595399217187090e9c98618) | 12271157 | 34,014,963 | 7.11× | deployed [`0x4CE863b29b5ff467BE3A2008774c275d711A5604`](https://sepolia.etherscan.io/address/0x4CE863b29b5ff467BE3A2008774c275d711A5604) |
| 8 | SwarmPlacementAdapter | `deployer` | [`0x39044c80…9991fe`](https://sepolia.etherscan.io/tx/0x39044c805174c1e99dee23e73d6ea05505a8b83ba4fc1c01d13c9332f79991fe) | 12271158 | 9,491,057 | 7.02× | deployed [`0xfbb7637E23e7570B68049FF23cb82DB555890B56`](https://sepolia.etherscan.io/address/0xfbb7637E23e7570B68049FF23cb82DB555890B56) |
| 9 | TaskTenderSource | `deployer` | [`0x8d5ad454…3e3b06`](https://sepolia.etherscan.io/tx/0x8d5ad454766252f328de63b14a8cefd3bd825167095b8dd5eca29240553e3b06) | 12271159 | 1,771,187 | 6.51× | deployed [`0x010D549A95e49Ad9F86FDa44C20b8A1704498536`](https://sepolia.etherscan.io/address/0x010D549A95e49Ad9F86FDa44C20b8A1704498536) |
| 10 | AscendingBidSelection | `deployer` | [`0xfa27d167…2f4f5c`](https://sepolia.etherscan.io/tx/0xfa27d1676c1dbe5567d8448f1c09915a3d2c6aa96c593ef32080169c832f4f5c) | 12271160 | 2,533,548 | 6.67× | deployed [`0xba26ae11BE18B434fc7caE6C31A3958464Af8545`](https://sepolia.etherscan.io/address/0xba26ae11BE18B434fc7caE6C31A3958464Af8545) |
| 11 | SwarmDecisionAdapter | `deployer` | [`0x73a5556c…e67e52`](https://sepolia.etherscan.io/tx/0x73a5556c13d6fc603404745496bef6039d73105f95de783b6345afba92e67e52) | 12271161 | 19,268,085 | 7.06× | deployed [`0xFae7cf1257275D89966fB0DaB92c15B6A7abA108`](https://sepolia.etherscan.io/address/0xFae7cf1257275D89966fB0DaB92c15B6A7abA108) |
| 12 | task: mint | `deployer` | [`0xf7f665fa…7f213f`](https://sepolia.etherscan.io/tx/0xf7f665facf5de648ba5b1d58f28cdd9d08667769864eb4d994e1d511a67f213f) | 12271162 | 3,408,663 | 6.56× | ok |
| 13 | task: fund | `deployer` | [`0x01aed7f5…0a5d93`](https://sepolia.etherscan.io/tx/0x01aed7f56432cdd44539f11fca5e06e99091bc5f16606d63d7a1bc63720a5d93) | 12271169 | 381,329 | 3.33× | ok |
| 14 | task: freeze | `deployer` | [`0xfbcdcd03…6f26a9`](https://sepolia.etherscan.io/tx/0xfbcdcd03f0e866b7f455d531ea0e25b753740c68b1798ee002a74ff8536f26a9) | 12271170 | 131,851 | 2.64× | ok |
| 15 | mandate: register coord | `deployer` | [`0x2ee645a9…c741bf`](https://sepolia.etherscan.io/tx/0x2ee645a94fddae351358d585051cb14339d274fd8ef6ef9ef87af7b9ffc741bf) | 12271171 | 1,041,370 | 4.09× | ok |
| 16 | mandate: rival self-declares (refused) | `rival` | [`0x35b0f12e…878cd9`](https://sepolia.etherscan.io/tx/0x35b0f12ea46f865cd2469cca52b7cf0fe9630f845482b773c5b4da6e5e878cd9) | 12271178 | 33,688 | 0.93× | refused: `STR_NotPublisher` |
| 17 | A: form | `coord` | [`0x0a6d5220…3d21da`](https://sepolia.etherscan.io/tx/0x0a6d52206f78907ebab0019c7d48e37b966be3fc02f8bf0c67a0b8570d3d21da) | 12271179 | 7,727,585 | 4.62× | ok |
| 18 | A: openCall (DELEGATED) | `coord` | [`0x3da380e7…76a4a5`](https://sepolia.etherscan.io/tx/0x3da380e745fb0813c99e0673b3d55fd1da8f51987d003ee7f749d5b0c376a4a5) | 12271194 | 2,164,610 | 4.34× | ok |
| 19 | A: rival openCall (NONE, same task) | `rival` | [`0x635020c3…47dc70`](https://sepolia.etherscan.io/tx/0x635020c3c8b6ae75499b7a533fddaba1e81f80c31096d96fde4b0bda3547dc70) | 12271195 | 1,940,265 | 4.38× | ok |
| 20 | A: rival openCall (DELEGATED, refused) | `rival` | [`0x3c462c83…547a50`](https://sepolia.etherscan.io/tx/0x3c462c8381248ded1beafa87e86b59e6cb10f85ca481da1a2dc156418b547a50) | 12271196 | 62,360 | 1.13× | refused: `STR_MandateNotHeld` |
| 21 | A: authorize sink for callA | `coord` | [`0xe0ac4b86…361b0d`](https://sepolia.etherscan.io/tx/0xe0ac4b8663d5bf25624d696509e9cc403dcf1c54be403e42a2a313c199361b0d) | 12271197 | 303,519 | 2.45× | ok |
| 22 | A: openRound 1 (BATCH, ranked module) | `coord` | [`0xa859b583…3a0bf9`](https://sepolia.etherscan.io/tx/0xa859b5835fcc3687768aa0fae03851836587056feeacf7cb23284f5c373a0bf9) | 12271198 | 1,704,731 | 4.44× | ok |
| 23 | A: assent w1 (ask 5, expires in 12 min) | `deployer` | [`0x4ac34e6f…3f7e8e`](https://sepolia.etherscan.io/tx/0x4ac34e6fd08564f206b9c1d90b5b5f084924938c56810d5881038b8ea33f7e8e) | 12271199 | 2,148,647 | 4.44× | ok |
| 24 | A: assent w2 (ask 3) | `deployer` | [`0xd48abdaf…05f320`](https://sepolia.etherscan.io/tx/0xd48abdaf9f8e6439d5062493a58f1540cb3a0c696d34b6a221a0ae460705f320) | 12271200 | 1,952,821 | 4.35× | ok |
| 25 | A: assent w3 (ask 4) | `deployer` | [`0x76f6ce68…f2d168`](https://sepolia.etherscan.io/tx/0x76f6ce6826fb0622042562241e77755cdb249daf8ffa5c174b5117c95ef2d168) | 12271201 | 1,952,807 | 4.35× | ok |
| 26 | A: assent c1 (ask 3) | `deployer` | [`0x0ad1ed41…1204b2`](https://sepolia.etherscan.io/tx/0x0ad1ed41b0bd4f7e036f67778cffa64cd0cdc76ca87b25b657ea0c406c1204b2) | 12271202 | 1,952,783 | 4.35× | ok |
| 27 | A: assent rv (reviewer) | `deployer` | [`0x44341fb8…ee64a0`](https://sepolia.etherscan.io/tx/0x44341fb8cc29fdfb5b4a624f9070e90541d50d54ccfa281b7a8e0d3e87ee64a0) | 12271203 | 1,844,839 | 4.30× | ok |
| 28 | A: closeIntake (recruiter, early) | `coord` | [`0xa1addcb1…86de38`](https://sepolia.etherscan.io/tx/0xa1addcb175a02fe6f2a9085aad1ec8ab1523212ae36c1c48927142944a86de38) | 12271204 | 186,398 | 1.92× | ok |
| 29 | A: selectByModule | `deployer` | [`0x11aecf1a…c85ba3`](https://sepolia.etherscan.io/tx/0x11aecf1aa600dc9551eb8c7bd168c234b25cf8d574a5799ff552a3ad54c85ba3) | 12271205 | 959,958 | 2.15× | ok |
| 30 | A: deliver w2 | `deployer` | [`0x13fced0b…ec0f88`](https://sepolia.etherscan.io/tx/0x13fced0bf651aeae10270b5ce057a3c017beebf3be176484697287d69dec0f88) | 12271215 | 1,520,422 | 2.98× | ok |
| 31 | A: deliver c1 | `deployer` | [`0x17de9f7c…7835ef`](https://sepolia.etherscan.io/tx/0x17de9f7c28075a8111fc4661487e946987c56f34a14e9696a6f6c6f3ff7835ef) | 12271216 | 1,128,742 | 2.55× | ok |
| 32 | A: coverage before reviewer | | read | 12271216 | | | `{"met":false,"missing":["0x4d6df248c346f8e44caed1ae0425fc572afe51cc97c22054d85a5a492e3be35b"]}` |
| 33 | A: rosterMet before reviewer | | read | 12271216 | | | `false` |
| 34 | A: deliver rv | `deployer` | [`0xe236f0bf…4cee76`](https://sepolia.etherscan.io/tx/0xe236f0bf2a84b051c95e910b088afca2b1fbf942342f27685419037f164cee76) | 12271225 | 1,325,345 | 2.78× | ok |
| 35 | A: coverage after reviewer | | read | 12271225 | | | `{"met":true,"missing":[]}` |
| 36 | A: rosterMet after reviewer | | read | 12271225 | | | `true` |
| 37 | A: activate (ROSTER_MET, anyone) | `deployer` | [`0xceecc866…2af900`](https://sepolia.etherscan.io/tx/0xceecc866c59e1b0682fc33ae30c9669b0dc369ef16824f8fb64731cc2d2af900) | 12271226 | 193,412 | 2.16× | ok |
| 38 | A: swarm state | | read | 12271226 | | | `{"state":2,"phase":0,"commitmentVersion":1}` |
| 39 | A: authorizedFor(w2, data:read-raw) | | read | 12271226 | | | `{"authorized":true,"termsVersion":1,"charterCurrent":true}` |
| 40 | A: authorizedFor(w2, publish:signoff) | | read | 12271226 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":true}` |
| 41 | A: closeRound 1 | `coord` | [`0x2aaacef6…4b1253`](https://sepolia.etherscan.io/tx/0x2aaacef605dd44ffb135f921a482de6b5a216b80c033bb1d265a3986a94b1253) | 12271227 | 166,277 | 2.16× | ok |
| 42 | A: round 1 | | read | 12271227 | | | `{"state":4,"outcome":1,"delivered":3,"assents":5}` |
| 43 | A: wait for w1's assent to expire | | wait | | | | until 2026-12-04T18:56:51.000Z |
| 44 | A-neg: deliver w1 after expiry (refused) | `deployer` | [`0x5eba3bbe…b6feca`](https://sepolia.etherscan.io/tx/0x5eba3bbe0f15ff0937caafaccfe94c8a8da8d9f4e586d65d9dbabc17d1b6feca) | 12271244 | 28,722 | 0.83× | refused: `STR_OfferExpired` |
| 45 | A-neg: w1 applies on the swarm directly | `w1` | [`0x3ec9f707…588060`](https://sepolia.etherscan.io/tx/0x3ec9f7075d1b87ed88a601fd4d8d1b27562fa8dbe48566c1bfaf394854588060) | 12271245 | 641,739 | 3.45× | ok |
| 46 | A-neg: w1 member status (CANDIDATE, not ACTIVE) | | read | 12271245 | | | `{"status":1,"exitReason":0}` |
| 47 | A-neg: w1 placement (no delivery) | | read | 12271245 | | | `{"state":2,"selection":4,"deliveredAt":0}` |
| 48 | A-neg: expire w1 | `deployer` | [`0x15e17ef5…0e3551`](https://sepolia.etherscan.io/tx/0x15e17ef544ff355e755001e61211b871b83cc77620149c959a548e06530e3551) | 12271246 | 34,414 | 1.03× | ok |
| 49 | B: reportLapse rv (observer) | `deployer` | [`0x437b4e85…19a8ba`](https://sepolia.etherscan.io/tx/0x437b4e8582d28cd7166196757f08f611aeaf6abbaa20ec855dedb50a0519a8ba) | 12271247 | 250,368 | 3.11× | ok |
| 50 | B: reportLapse w2 (observer; w2 will leave instead of being replaced) | `deployer` | [`0x6669ef8c…beefe0`](https://sepolia.etherscan.io/tx/0x6669ef8cfdb6c85075c949202d93dcef71bb1f60242b6f9202c83e2ec6beefe0) | 12271248 | 250,368 | 3.11× | ok |
| 51 | B: lapseStanding rv (cure window running) | | read | 12271248 | | | `false` |
| 52 | B: openRound 2 (reviewer backfill) | `coord` | [`0x2cfd9ba3…b6ac84`](https://sepolia.etherscan.io/tx/0x2cfd9ba393fbc575ed91060ca4336bd9013963e9300d7440f30961e702b6ac84) | 12271249 | 1,371,177 | 4.36× | ok |
| 53 | B: assent rv2 (reviewer) | `deployer` | [`0xeac5d70d…a1956d`](https://sepolia.etherscan.io/tx/0xeac5d70d1809a8412f391bb25490e3cce456186576c1a39d0b1bccc9cda1956d) | 12271250 | 2,040,727 | 4.40× | ok |
| 54 | B: wait for the cure window to pass | | wait | | | | until 2026-12-04T19:04:06.000Z |
| 55 | B: select rv2 DELIVERABLE | `coord` | [`0x953d1238…1a93a1`](https://sepolia.etherscan.io/tx/0x953d1238ca04edc52a3dbaf00b6280a2c26ab3ab2427b4a5ab728d61481a93a1) | 12271279 | 172,139 | 2.28× | ok |
| 56 | B: lapseStanding rv (standing) | | read | 12271279 | | | `true` |
| 57 | B3a: deliverSubstitute rv2 for rv | `deployer` | [`0x3a228712…30659e`](https://sepolia.etherscan.io/tx/0x3a228712ffc6e7e3a958910d77321166ca2c3873fddc676f3ea3a747bd30659e) | 12271280 | 1,582,493 | 2.87× | ok |
| 58 | B3a: rv member status (EXITED, REPLACED) | | read | 12271280 | | | `{"status":4,"exitReason":5}` |
| 59 | B3a: rv2 member status (ACTIVE) | | read | 12271280 | | | `{"status":2,"exitReason":0}` |
| 60 | B3a: rv2 receipt | | read | 12271280 | | | `{"kind":1,"method":2,"seatEpoch":"0","previous":"0xa28443120511c6e0669cff1477935f274bd227439d3b5ec1e7953d351a4ca649"}` |
| 61 | B3a: authorizedFor(rv, review) now false | | read | 12271280 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| 62 | B: closeRound 2 | `coord` | [`0x4d369506…ea12fe`](https://sepolia.etherscan.io/tx/0x4d3695062564e5e7e40578298ee9d42aa5a2ec82214918518b8f56fa55ea12fe) | 12271281 | 159,331 | 2.28× | ok |
| 63 | B3b: w2 leaves the swarm | `w2` | [`0xba526ada…2f2c69`](https://sepolia.etherscan.io/tx/0xba526adaca774161f04dbf1d791d493a4b994899d98a0c7e68df24ede22f2c69) | 12271282 | 205,291 | 2.36× | ok |
| 64 | B3b: coverage after w2 left | | read | 12271282 | | | `{"met":false,"missing":["0x0e3a19745aa9b7079f93a3673c0bba2e976f355a1a9469cbe536fcb9df620fc1"]}` |
| 65 | B3c: openRound 3 (worker backfill) | `coord` | [`0x67636b90…3d2875`](https://sepolia.etherscan.io/tx/0x67636b901b6dbfbfa4abcd6d61edcfa275cda2824f184ee30764ac27883d2875) | 12271283 | 1,371,177 | 4.36× | ok |
| 66 | B3c: assent w3 (worker) | `deployer` | [`0x2f969347…d3b215`](https://sepolia.etherscan.io/tx/0x2f969347cde756abe5b7a2560526580baebf790eeb5e5b4cb873427190d3b215) | 12271284 | 1,942,783 | 4.35× | ok |
| 67 | B3c: select w3 DELIVERABLE | `coord` | [`0xef1bc645…47544d`](https://sepolia.etherscan.io/tx/0xef1bc64514e6bcc203b2cf31ffc9afa0a07e1b872d4c489035da5b7f9447544d) | 12271291 | 172,139 | 2.28× | ok |
| 68 | B3b: deliverSubstitute w3 for w2 (refused: w2 left) | `deployer` | [`0xb8b3581e…8fafca`](https://sepolia.etherscan.io/tx/0xb8b3581eeb1e0b3157eb72bad02b428ce6e8a8928f7317752a6263caeb8fafca) | 12271292 | 189,144 | 1.03× | refused: `SPA_PreviousNotSeated` |
| 69 | B3c: deliver w3 (ordinary admission fills the vacancy) | `deployer` | [`0xe0e54a49…9779e4`](https://sepolia.etherscan.io/tx/0xe0e54a494bd5ccc0ec4330a529c7f16f7cc4dae2c3773bb3f3aed95c449779e4) | 12271293 | 1,227,476 | 2.67× | ok |
| 70 | B3c: coverage restored | | read | 12271293 | | | `{"met":true,"missing":[]}` |
| 71 | B3c: w3 receipt | | read | 12271293 | | | `{"kind":1,"method":1,"seatEpoch":"0"}` |
| 72 | B: closeRound 3 | `coord` | [`0x08d03713…a5974f`](https://sepolia.etherscan.io/tx/0x08d03713d0f673cb5fca2289c0be295e0f026ce76bb4f2a0f6e9bc58efa5974f) | 12271294 | 159,331 | 2.28× | ok |
| 73 | D: openRound 4 (work package, terms v2) | `coord` | [`0x260db537…2725a2`](https://sepolia.etherscan.io/tx/0x260db5377c35527674a22e8262baf465ca14013c7e04dd8742e7a5cce72725a2) | 12271295 | 1,371,165 | 4.36× | ok |
| 74 | D: assent c1 (incumbent worker, terms v2, no charter carried) | `deployer` | [`0xaef568b8…694bc1`](https://sepolia.etherscan.io/tx/0xaef568b8b4c944cd6159e7a206c4f01c1fcadd755377e395c2bd2752cb694bc1) | 12271296 | 1,286,562 | 4.04× | ok |
| 75 | D: select c1 DELIVERABLE | `coord` | [`0xac3f3670…96a35e`](https://sepolia.etherscan.io/tx/0xac3f3670f6dde014e74d08ef8054915a21e0b62feab1f0017be938d50596a35e) | 12271304 | 172,115 | 2.28× | ok |
| 76 | D: worker seats before | | read | 12271304 | | | `{"active":2,"suspended":0}` |
| 77 | D: deliver c1 (INCUMBENT) | `deployer` | [`0xd3338ae4…c9f2cc`](https://sepolia.etherscan.io/tx/0xd3338ae4979c236e89fe5c2227baeac0213b72eac73d30564c06606405c9f2cc) | 12271305 | 567,498 | 2.10× | ok |
| 78 | D: worker seats after (unchanged) | | read | 12271305 | | | `{"active":2,"suspended":0}` |
| 79 | D: c1 receipt | | read | 12271305 | | | `{"kind":2,"method":3,"seatEpoch":"0"}` |
| 80 | D: authorizedFor(c1 new receipt, data:read-raw) | | read | 12271305 | | | `{"authorized":true,"termsVersion":1,"charterCurrent":true}` |
| 81 | D: closeRound 4 | `coord` | [`0x728ff961…8f1f62`](https://sepolia.etherscan.io/tx/0x728ff961cd37752007451214d42ee30160bf08d8ea827884218eb7d7778f1f62) | 12271306 | 159,331 | 2.28× | ok |
| 82 | C: form (AMEND = council) | `coord` | [`0x5c425acb…bdf3a2`](https://sepolia.etherscan.io/tx/0x5c425acbf6f8f3c5697e195f74d665169d25038a96f3df3710b53a56a0bdf3a2) | 12271307 | 8,064,025 | 4.66× | ok |
| 83 | C: openCall (NONE) | `coord` | [`0x6e44bd23…bf2695`](https://sepolia.etherscan.io/tx/0x6e44bd23bfd5dbdb7b972d787f83bc5efc71b226dc918b49ae44a9fb2bbf2695) | 12271320 | 2,162,703 | 4.42× | ok |
| 84 | C: authorize sink for callC | `coord` | [`0x93a52f27…385045`](https://sepolia.etherscan.io/tx/0x93a52f27fc25b51d917dcd1839cbed2a6d7abefe2c5584016c7c2003e9385045) | 12271321 | 417,349 | 2.79× | ok |
| 85 | C: openRound 1 (ROLLING, coord selects) | `coord` | [`0xa5113200…c9b8ad`](https://sepolia.etherscan.io/tx/0xa5113200db43721d248dfae268de4cb9bf5d341f96f65d3708d9145378c9b8ad) | 12271322 | 2,038,079 | 4.49× | ok |
| 86 | C: assent c1 (verifier) | `deployer` | [`0x6580890c…a55090`](https://sepolia.etherscan.io/tx/0x6580890c5a2cdd8724c55b0661f94d1b6335457e72b20d3958e24118c2a55090) | 12271323 | 1,942,833 | 4.35× | ok |
| 87 | C: assent c2 (verifier) | `deployer` | [`0x4efa6268…add0ae`](https://sepolia.etherscan.io/tx/0x4efa62684faf0094343771a896df44808cff035c277ac03964bfdb07b5add0ae) | 12271324 | 1,844,899 | 4.30× | ok |
| 88 | C: assent c3 (verifier) | `deployer` | [`0x9897575d…293948`](https://sepolia.etherscan.io/tx/0x9897575de3691bca63facc0a036f7a1dd46626389c54bb8aa4717e291e293948) | 12271325 | 1,844,899 | 4.30× | ok |
| 89 | C: assent w1 as Q (worker: review + raw data) | `deployer` | [`0x34d098be…f6006b`](https://sepolia.etherscan.io/tx/0x34d098beebadbcff0690aed3b8e80a6fe9ad9ebe7c25c1aae4882266a9f6006b) | 12271326 | 1,746,967 | 4.24× | ok |
| 90 | C: assent rv as R (reviewer: internal review only) | `deployer` | [`0x8169912f…3825f6`](https://sepolia.etherscan.io/tx/0x8169912f317448800c9a280217bcdba77737f8eec98b0ec1d8d25752713825f6) | 12271327 | 1,746,993 | 4.24× | ok |
| 91 | C: select all five DELIVERABLE | `coord` | [`0x25761688…4a9d96`](https://sepolia.etherscan.io/tx/0x257616888072a9b2f5612576afbba5adac4d81516bdaf001888c7565f94a9d96) | 12271337 | 746,355 | 3.10× | ok |
| 92 | C: deliver pCc1 | `deployer` | [`0x6158cab5…431eb9`](https://sepolia.etherscan.io/tx/0x6158cab50cffc684f9a221de17e97ab2382b8fd2ed34bc8011d6008f4c431eb9) | 12271338 | 1,521,186 | 2.97× | ok |
| 93 | C: deliver pCc2 | `deployer` | [`0xfc1cb7dd…5abd78`](https://sepolia.etherscan.io/tx/0xfc1cb7dd8613e949910286201cab821a5f597c58ea761b2c26fb3aa4cf5abd78) | 12271339 | 1,129,506 | 2.55× | ok |
| 94 | C: deliver pCc3 | `deployer` | [`0xd89aa612…7a975a`](https://sepolia.etherscan.io/tx/0xd89aa6129fa21ed53b0394fc37286f88d573bf1980b2810b7a7eedd6cd7a975a) | 12271340 | 1,129,506 | 2.55× | ok |
| 95 | C: deliver pQ | `deployer` | [`0xdb7856cb…6c03c5`](https://sepolia.etherscan.io/tx/0xdb7856cbb3d4faf3836e1c8a562ffe8bdd9a4f5dedaf27327db51f0c146c03c5) | 12271341 | 1,324,583 | 2.78× | ok |
| 96 | C: deliver pR | `deployer` | [`0x72184705…3c3157`](https://sepolia.etherscan.io/tx/0x721847054584c0a5e698afc8d3818b665c54f9a6f08b4b2279630547303c3157) | 12271342 | 1,325,372 | 2.78× | ok |
| 97 | C: activate | `deployer` | [`0x44348ff5…2198d8`](https://sepolia.etherscan.io/tx/0x44348ff570fc270f46510447fef8082e58ab4e87e6c894af4827f176f72198d8) | 12271343 | 200,349 | 2.08× | ok |
| 98 | C: coverage | | read | 12271343 | | | `{"met":true,"missing":[]}` |
| 99 | C1: council.open AMEND (material: new commitment) | `deployer` | [`0xc79a18f7…d4f3b3`](https://sepolia.etherscan.io/tx/0xc79a18f75254bc64f13f72b2405e10a9dd073298a304d88232bedff239d4f3b3) | 12271344 | 5,876,677 | 4.36× | ok |
| 100 | C1: c1 votes yes | `c1` | [`0x3a581015…3f84e7`](https://sepolia.etherscan.io/tx/0x3a58101540b2299aef1224e52651102303029fcf109ad88b99917cc66a3f84e7) | 12271354 | 275,838 | 2.61× | ok |
| 101 | C1: c2 votes yes | `c2` | [`0xa2278c3c…41dfee`](https://sepolia.etherscan.io/tx/0xa2278c3cbc09eb09c6542e4709c9e7442e871358c672dca94a2cae72c741dfee) | 12271355 | 178,459 | 2.00× | ok |
| 102 | C1: settleRound | `deployer` | [`0x252a8648…64b764`](https://sepolia.etherscan.io/tx/0x252a8648f475dfd052d3c39bc2b5737032f4defea51becc8cd5c2a29ad64b764) | 12271356 | 119,296 | 1.15× | ok |
| 103 | C1: decision result | | read | 12271356 | | | `{"state":4,"outcomeType":1,"outcomeYes":true,"effectClass":1,"consumer":"0xFae7cf1257275D89966fB0DaB92c15B6A7abA108"}` |
| 104 | C1: council.execute (the AMEND authority amends) | `deployer` | [`0x3fb0ef86…41c375`](https://sepolia.etherscan.io/tx/0x3fb0ef86fee51a9e8091d805a095dd2bbd022748001e0914932cc4cb6241c375) | 12271357 | 573,875 | 2.21× | ok |
| 105 | C1: swarm C after amendment | | read | 12271357 | | | `{"state":2,"charterHash":"0xc3149cf8dafebe94c502b9d59902a0e97edaa7b04b8c6787b940973235ac1869","charterVersion":2,"commitmentVersion":2,"exitWindowUntil":1796584932}` |
| 106 | C2: R member status (still ACTIVE) | | read | 12271357 | | | `{"status":2,"exitReason":0}` |
| 107 | C2: R accepted commitment version (old) | | read | 12271357 | | | `{"charterHash":"0xc2c68488218e297a39e2a82be2b25feec711eab5867d1b94de5212c8bbf4b291","charterVersion":1,"commitmentVersion":1}` |
| 108 | C3: authorizedFor(R, publish:signoff) false | | read | 12271357 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| 109 | C3: authorizedFor(R, review:internal) true, charter not current | | read | 12271357 | | | `{"authorized":true,"termsVersion":1,"charterCurrent":false}` |
| 110 | C4: Q accepts charter v2 | `w1` | [`0xa0bff121…a3327e`](https://sepolia.etherscan.io/tx/0xa0bff121e028f5c4213ba018601b9ff2fcc1cafc02d64b227ae5fbed25a3327e) | 12271358 | 98,182 | 1.44× | ok |
| 111 | C4: Q reaffirms (publish + raw data) | `w1` | [`0xad6a5531…9874d6`](https://sepolia.etherscan.io/tx/0xad6a5531def370c8d72c69fad469eaf813dbbfcf6e6e3bef1d9df7dbce9874d6) | 12271359 | 64,397 | 1.31× | ok |
| 112 | C4: authorizedFor(Q, publish:signoff) true, v2, charter current | | read | 12271359 | | | `{"authorized":true,"termsVersion":2,"charterCurrent":true}` |
| 113 | C4: authorizedFor(R, publish:signoff) still false | | read | 12271359 | | | `{"authorized":false,"termsVersion":1,"charterCurrent":false}` |
| 114 | C: closeRound 1 | `coord` | [`0xda8552f5…0ead58`](https://sepolia.etherscan.io/tx/0xda8552f56a889ea849c8586def26978bd6d5d2f7f7aaaab172f0d93d9c0ead58) | 12271360 | 173,223 | 2.06× | ok |
| 115 | C: round 1 | | read | 12271360 | | | `{"state":4,"outcome":1,"delivered":5}` |

## What the run shows

- **Mandate is a registration, not a claim** (step "mandate: register coord" vs "mandate: rival self-declares (refused)" → `STR_NotPublisher`; "A: rival openCall (DELEGATED, refused)" → `STR_MandateNotHeld`). Only the task publisher can bind a DELEGATED call to the task, and the binding carries the task version.
- **Two calls on one task are legitimate** (`callA2`): the coordinator opens a second call bound to the same task without disturbing the first.
- **Case A — batch intake, deterministic selection, delivery re-checks, expiry.** Round 1 freezes the pool (`poolRoot`), `AscendingBidSelection` ranks lowest bid first (ties by assent order), the reviewer (bid 0) ranks first, and the two cheapest workers plus the reviewer are delivered; coverage and `rosterMet` read false before the reviewer and true after; the swarm reads ACTIVE. Worker 1's offer expired before delivery and the delivery was refused (`STR_OfferExpired`); applying on the swarm directly leaves w1 a CANDIDATE with no receipt.
- **Case B — response duty, substitution vs backfill.** The observer reports a lapse on the reviewer; `lapseStanding` is false during the cure window and true after it; `deliverSubstitute` seats rv2 with method SUBSTITUTE and `previous` pointing at rv's receipt, and rv's `authorizedFor(review)` turns false. Worker 2 leaves on its own: substitution for it is refused (`SPA_PreviousNotSeated`), coverage reads unmet, and a fresh round backfills w3 with method ADMIT.
- **Case D — the INCUMBENT receipt.** A work-package round with terms v2 is opened; council member c1, already seated, is delivered a second receipt of kind INCUMBENT whose `authorizedFor` covers the new action set while the seat is not re-admitted (seat counts unchanged).
- **Case C — charter amendment through the ERC-8436 council.** The AMEND authority is the decision adapter; the amendment is proposed, voted and enacted on the live ACDF registry; afterwards R's receipt reads `charterCurrent = false` while its internal-review authorization stands and its sign-off authorization is false; Q reaffirms and gets `termsVersion` 2 with `charterCurrent = true`. Non-reaffirmation changed nothing by itself (ERC-8447 §9.1).
