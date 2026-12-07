/**
 * Chaincode entry point.
 *
 * Hyperledger Fabric's fabric-contract-api packages ONE chaincode that can host
 * several Contract classes. All four contracts are registered here so they are
 * deployed together and share the same world-state namespace — which is required,
 * because accessControl and compliancePolicy query the consent records written by
 * consentManagement.
 */
'use strict';

const ConsentManagementContract = require('./consentManagement');
const AccessControlContract = require('./accessControl');
const AuditLogContract = require('./auditLog');
const CompliancePolicyContract = require('./compliancePolicy');

module.exports.ConsentManagementContract = ConsentManagementContract;
module.exports.AccessControlContract = AccessControlContract;
module.exports.AuditLogContract = AuditLogContract;
module.exports.CompliancePolicyContract = CompliancePolicyContract;

// fabric-contract-api reads this array to register every contract in the package.
module.exports.contracts = [
    ConsentManagementContract,
    AccessControlContract,
    AuditLogContract,
    CompliancePolicyContract
];
