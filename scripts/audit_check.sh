#!/usr/bin/env bash
cd ~/fabric-samples/test-network || exit 1
export PATH=${PWD}/../bin:$PATH
export FABRIC_CFG_PATH=${PWD}/../config
export CORE_PEER_TLS_ENABLED=true
export CORE_PEER_LOCALMSPID=Org1MSP
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/organizations/peerOrganizations/org1.example.com/users/Admin@org1.example.com/msp
export CORE_PEER_ADDRESS=localhost:7051

echo "=== searchAuditLogs by entityId (no sort, no index needed) ==="
peer chaincode query -C mychannel -n consent -c '{"Args":["AuditLogContract:searchAuditLogs","{\"entityId\":\"ERASE_1796145912\"}"]}' 2>&1 | head -c 3000
echo
echo "=== searchAuditLogs by eventType DATA_ERASED ==="
peer chaincode query -C mychannel -n consent -c '{"Args":["AuditLogContract:searchAuditLogs","{\"eventType\":\"DATA_ERASED\"}"]}' 2>&1 | head -c 3000
echo
echo "=== searchAuditLogs by eventType ConsentCreated (sample of audit volume) ==="
peer chaincode query -C mychannel -n consent -c '{"Args":["AuditLogContract:searchAuditLogs","{\"eventType\":\"ConsentCreated\"}"]}' 2>&1 | head -c 600
