#!/bin/sh
# Local rehearsal of the evidence run against a fresh anvil (chain id 11155111, cancun).
# Usage: ANVIL=path/to/anvil sh tools/sepolia/rehearse.sh
set -e
ANVIL=${ANVIL:-anvil}
pkill -f "anvil --chain-id 11155111" 2>/dev/null || true
$ANVIL --chain-id 11155111 --hardfork cancun --port 8545 --silent --gas-limit 60000000 > /tmp/anvil.log 2>&1 &
sleep 3
DEP=$(node -e 'const {ethers}=require("ethers");console.log(new ethers.Wallet(JSON.parse(require("fs").readFileSync("deployments/sepolia/keys.json","utf8")).deployer).address)')
curl -s -X POST -H 'content-type: application/json' --data "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"anvil_setBalance\",\"params\":[\"$DEP\",\"0x56BC75E2D63100000\"]}" http://127.0.0.1:8545 > /dev/null
TASKHASH=$(node -e 'console.log(require("ethers").id("str-evidence task v1"))')
echo "{\"t0\": $(date +%s), \"taskHash\": \"$TASKHASH\"}" > deployments/sepolia/env-rehearsal.json
node tools/sepolia/run.js direct --rpc http://127.0.0.1:8545 --keys deployments/sepolia/keys.json --env deployments/sepolia/env-rehearsal.json --fixtures
