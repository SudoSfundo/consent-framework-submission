#!/usr/bin/env bash
# Smoke test: confirm the DEPLOYED consent chaincode is the new 8-param version
# and that it writes consent + audit records as the dissertation now claims.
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

C=ConsentManagementContract
inv() {
  peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com \
    --tls --cafile "$ORD" -C mychannel -n consent \
    --peerAddresses localhost:7051 --tlsRootCertFiles "$O1" \
    --peerAddresses localhost:9051 --tlsRootCertFiles "$O2" \
    -c "$1" 2>&1
}
qry() { peer chaincode query -C mychannel -n consent -c "$1" 2>&1; }

ID=SMOKE_$(date +%s)
echo "=== 1. createConsent (8 args) id=$ID ==="
inv "{\"Args\":[\"$C:createConsent\",\"$ID\",\"PAT_1\",\"PROV_1\",\"treatment\",\"[\\\"labs\\\"]\",\"2027-01-01T00:00:00.000Z\",\"couchdb://offchain/$ID\",\"deadbeefhash\"]}"
sleep 3
echo
echo "=== 2. queryConsent (expect version=1, offChainPointer, dataHash) ==="
qry "{\"Args\":[\"$C:queryConsent\",\"$ID\"]}"
echo
echo "=== 3. updateConsent (expect version increments to 2) ==="
inv "{\"Args\":[\"$C:updateConsent\",\"$ID\",\"PAT_1\",\"{\\\"purpose\\\":\\\"research\\\",\\\"expiryDate\\\":\\\"2028-01-01T00:00:00.000Z\\\"}\"]}"
sleep 3
qry "{\"Args\":[\"$C:queryConsent\",\"$ID\"]}"
echo
echo "=== 4. compliance pre-check: empty purpose must be REJECTED ==="
inv "{\"Args\":[\"$C:createConsent\",\"BAD_$ID\",\"PAT_2\",\"PROV_2\",\"\",\"[\\\"labs\\\"]\",\"2027-01-01T00:00:00.000Z\",\"p\",\"h\"]}"
echo
echo "=== 5. consent history (expect ConsentCreated + ConsentUpdated versions) ==="
qry "{\"Args\":[\"$C:getConsentHistory\",\"$ID\"]}" | head -c 1500
echo
echo "SMOKE DONE"
