# Chaincode-as-a-Service image for the consent chaincode.
# Built on the host so the peer does not run an in-process Docker build.
# Deploy with: ./network.sh deployCCAAS -c mychannel -ccn consent -ccp <path>
FROM hyperledger/fabric-nodeenv:2.5
WORKDIR /usr/local/src
# Run as the unprivileged "node" user provided by the base image.
RUN chown node:node /usr/local/src
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY --chown=node:node accessControl.js auditLog.js compliancePolicy.js consentManagement.js index.js ./
ENTRYPOINT []
# CHAINCODE_SERVER_ADDRESS and CHAINCODE_ID are provided by the peer at runtime.
CMD ["sh","-c","node_modules/.bin/fabric-chaincode-node server --chaincode-address=$CHAINCODE_SERVER_ADDRESS --chaincode-id=$CHAINCODE_ID"]
