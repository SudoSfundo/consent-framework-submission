#!/usr/bin/env bash
# Live evidence run for Section 4.8.4 (erasure) and Section 4.9 (four scenarios).
# Runs against the DEPLOYED Fabric network and prints every step's result.
cd ~/fabric-samples/test-network || exit 1
export PATH=${PWD}/../bin:$PATH
export FABRIC_CFG_PATH=${PWD}/../config
export CORE_PEER_TLS_ENABLED=true
export CORE_PEER_LOCALMSPID=Org1MSP
export CORE_PEER_TLS_ROOTCERT_FILE=${PWD}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=${PWD}/organizations/peerOrganizations/org1.example.com/users/Admin@org1.example.com/msp
export CORE_PEER_ADDRESS=localhost:7051
ORD=${PWD}/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem
O1=${PWD}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt
O2=${PWD}/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt

CM=ConsentManagementContract
AC=AccessControlContract
AL=AuditLogContract

inv() {
  peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com \
    --tls --cafile "$ORD" -C mychannel -n consent \
    --peerAddresses localhost:7051 --tlsRootCertFiles "$O1" \
    --peerAddresses localhost:9051 --tlsRootCertFiles "$O2" \
    -c "$1" 2>&1
}
qry() { peer chaincode query -C mychannel -n consent -c "$1" 2>&1; }
step() { echo; echo "=================================================="; echo "$1"; echo "=================================================="; }
commit() { sleep 3; }

TS=$(date +%s)

step "SCENARIO 0a: create a normal treatment consent (8 args, version 1, pointer+hash)"
inv "{\"Args\":[\"$CM:createConsent\",\"ERASE_$TS\",\"PAT_E\",\"PROV_E\",\"treatment\",\"[\\\"labs\\\"]\",\"2027-01-01T00:00:00.000Z\",\"couchdb://offchain/ERASE_$TS\",\"hash$TS\"]}"
commit
qry "{\"Args\":[\"$CM:queryConsent\",\"ERASE_$TS\"]}"

step "SCENARIO 0b (4.8.4): patient requests erasure - markDataErased"
inv "{\"Args\":[\"$CM:markDataErased\",\"ERASE_$TS\",\"PAT_E\"]}"
commit
step "SCENARIO 0b cont: on-chain consent now shows dataErased + revoked"
qry "{\"Args\":[\"$CM:queryConsent\",\"ERASE_$TS\"]}"

step "SCENARIO 0c (4.8.4): DATA_ERASED audit record exists (query by entity)"
qry "{\"Args\":[\"$AL:queryAuditLogsByEntity\",\"ERASE_$TS\"]}"

step "SCENARIO 0d (4.8.4): later access request is DENIED (GDPR Article 17)"
qry "{\"Args\":[\"$AC:validateAccess\",\"PAT_E\",\"PROV_E\",\"treatment\",\"[\\\"labs\\\"]\"]}"

step "SCENARIO 1 (4.9): valid researcher access - grant then validate"
inv "{\"Args\":[\"$AC:grantThirdPartyAccess\",\"TP1_$TS\",\"PAT_E\",\"RES1\",\"Diabetes Clinical Trial NCT12345\",\"[\\\"bloodTest\\\"]\",\"30\"]}"
commit
qry "{\"Args\":[\"$AC:validateThirdPartyAccess\",\"PAT_E\",\"RES1\",\"Diabetes Clinical Trial NCT12345\",\"[\\\"bloodTest\\\"]\"]}"

step "SCENARIO 2 (4.9): different trial purpose is DENIED (exact match)"
qry "{\"Args\":[\"$AC:validateThirdPartyAccess\",\"PAT_E\",\"RES1\",\"A Completely Different Trial XYZ\",\"[\\\"bloodTest\\\"]\"]}"

step "SCENARIO 3 (4.9): auto-revocation sweep runs (no expired consents => 0 revoked; expiry path unit-tested)"
inv "{\"Args\":[\"$AC:autoRevokeExpiredConsents\"]}"
commit

step "SCENARIO 4 (4.9): AI access - grant (model v2.3.1, human review), validate same version"
inv "{\"Args\":[\"$AC:grantAIAccess\",\"AI1_$TS\",\"PAT_E\",\"AISYS1\",\"Diabetic retinopathy screening assistance\",\"[\\\"imaging\\\"]\",\"v2.3.1\",\"7\"]}"
commit
qry "{\"Args\":[\"$AC:validateAIAccess\",\"PAT_E\",\"AISYS1\",\"Diabetic retinopathy screening assistance\",\"[\\\"imaging\\\"]\",\"v2.3.1\"]}"

step "SCENARIO 4b (4.9): wrong model version (v3.0.0) is DENIED"
qry "{\"Args\":[\"$AC:validateAIAccess\",\"PAT_E\",\"AISYS1\",\"Diabetic retinopathy screening assistance\",\"[\\\"imaging\\\"]\",\"v3.0.0\"]}"

step "COMPLIANCE PRE-CHECK (4.3): consent missing data types is REJECTED before storage"
inv "{\"Args\":[\"$CM:createConsent\",\"BAD_$TS\",\"PAT_E\",\"PROV_E\",\"treatment\",\"[]\",\"2027-01-01T00:00:00.000Z\",\"p\",\"h\"]}"

step "ALL SCENARIOS COMPLETE"
