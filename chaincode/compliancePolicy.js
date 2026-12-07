/**
 * Compliance Policy Chaincode
 * Enforces GDPR, HIPAA, and POPIA compliance rules
 *
 * NOTE ON DETERMINISM:
 * All timestamps and "current time" comparisons are derived from the
 * transaction timestamp, and report identifiers from the transaction ID, so
 * that execution is identical on every endorsing peer.
 */

'use strict';

const { Contract } = require('fabric-contract-api');

class CompliancePolicyContract extends Contract {

    /**
     * Deterministic ISO-8601 timestamp from the transaction timestamp.
     * @param {Context} ctx - Transaction context
     * @returns {string} ISO-8601 timestamp
     */
    _txTimestamp(ctx) {
        const ts = ctx.stub.getTxTimestamp();
        let seconds;
        if (ts.seconds && typeof ts.seconds.toNumber === 'function') {
            seconds = ts.seconds.toNumber();
        } else if (ts.seconds && typeof ts.seconds === 'object') {
            seconds = (ts.seconds.low >>> 0) + (ts.seconds.high || 0) * 4294967296;
        } else {
            seconds = Number(ts.seconds);
        }
        const millis = seconds * 1000 + Math.floor((ts.nanos || 0) / 1e6);
        return new Date(millis).toISOString();
    }

    /**
     * Initialize compliance policies
     */
    async initLedger(ctx) {
        console.info('============= START : Initialize Compliance Policies ===========');

        const now = this._txTimestamp(ctx);

        const gdprPolicy = {
            policyId: 'GDPR_DEFAULT',
            policyType: 'GDPR',
            rules: [
                { ruleId: 'GDPR_1', name: 'Right to Access', description: 'Data subjects can request access to their personal data' },
                { ruleId: 'GDPR_2', name: 'Right to Erasure', description: 'Data subjects can request deletion of their personal data' },
                { ruleId: 'GDPR_3', name: 'Data Minimization', description: 'Only necessary data should be collected and processed' },
                { ruleId: 'GDPR_4', name: 'Purpose Limitation', description: 'Data must be used only for specified purposes' }
            ],
            createdAt: now,
            docType: 'compliancePolicy'
        };

        await ctx.stub.putState('GDPR_DEFAULT', Buffer.from(JSON.stringify(gdprPolicy)));

        const hipaaPolicy = {
            policyId: 'HIPAA_DEFAULT',
            policyType: 'HIPAA',
            rules: [
                { ruleId: 'HIPAA_1', name: 'Patient Authorization', description: 'Explicit patient authorization required for PHI disclosure' },
                { ruleId: 'HIPAA_2', name: 'Minimum Necessary', description: 'Disclose only minimum necessary PHI' },
                { ruleId: 'HIPAA_3', name: 'Audit Controls', description: 'Record and examine access to PHI' }
            ],
            createdAt: now,
            docType: 'compliancePolicy'
        };

        await ctx.stub.putState('HIPAA_DEFAULT', Buffer.from(JSON.stringify(hipaaPolicy)));

        const popiaPolicy = {
            policyId: 'POPIA_DEFAULT',
            policyType: 'POPIA',
            rules: [
                { ruleId: 'POPIA_1', name: 'Accountability', description: 'The data subject and the responsible party must be identified (section 8)' },
                { ruleId: 'POPIA_2', name: 'Consent', description: 'Processing requires consent for a specified purpose and data scope (section 11)' }
            ],
            createdAt: now,
            docType: 'compliancePolicy'
        };

        await ctx.stub.putState('POPIA_DEFAULT', Buffer.from(JSON.stringify(popiaPolicy)));

        console.info('============= END : Initialize Compliance Policies ===========');
    }

    /**
     * Validate consent against compliance policies
     * @param {Context} ctx - Transaction context
     * @param {string} consentData - JSON string of consent data
     * @param {string} policyType - Policy type (GDPR, HIPAA, POPIA)
     */
    async validateConsent(ctx, consentData, policyType) {
        console.info('============= START : Validate Consent ===========');

        let consent;
        try {
            consent = JSON.parse(consentData);
        } catch (error) {
            throw new Error('Invalid consent data format');
        }

        const policyId = `${policyType}_DEFAULT`;
        const policyAsBytes = await ctx.stub.getState(policyId);

        if (!policyAsBytes || policyAsBytes.length === 0) {
            throw new Error(`Compliance policy ${policyType} not found`);
        }

        const violations = [];

        if (policyType === 'GDPR') {
            if (!consent.purpose || consent.purpose.trim() === '') {
                violations.push({ ruleId: 'GDPR_4', violation: 'Purpose not specified' });
            }
            if (!consent.dataTypes || consent.dataTypes.length === 0) {
                violations.push({ ruleId: 'GDPR_3', violation: 'Data types not specified' });
            }
            if (!consent.expiryDate) {
                violations.push({ ruleId: 'GDPR_TIME', violation: 'Consent expiry date not specified' });
            }
        } else if (policyType === 'POPIA') {
            if (!consent.patientId || !consent.providerId) {
                violations.push({ ruleId: 'POPIA_1', violation: 'Data subject or responsible party not identified (section 8)' });
            }
            if (!consent.purpose || consent.purpose.trim() === '' || !consent.dataTypes || consent.dataTypes.length === 0) {
                violations.push({ ruleId: 'POPIA_2', violation: 'Consent must specify a purpose and data scope (section 11)' });
            }
        } else if (policyType === 'HIPAA') {
            if (!consent.patientId || !consent.providerId) {
                violations.push({ ruleId: 'HIPAA_1', violation: 'Patient or provider identification missing' });
            }
            if (consent.dataTypes && consent.dataTypes.includes('*')) {
                violations.push({ ruleId: 'HIPAA_2', violation: 'Wildcard data access violates minimum necessary rule' });
            }
        }

        const isCompliant = violations.length === 0;

        const validationResult = {
            isCompliant,
            policyType,
            violations,
            timestamp: this._txTimestamp(ctx)
        };

        console.info('============= END : Validate Consent ===========');
        return JSON.stringify(validationResult);
    }

    /**
     * Check if access request complies with purpose limitation
     * @param {Context} ctx - Transaction context
     * @param {string} accessRequestData - JSON string of access request
     */
    async validateAccessRequest(ctx, accessRequestData) {
        let accessRequest;
        try {
            accessRequest = JSON.parse(accessRequestData);
        } catch (error) {
            throw new Error('Invalid access request data format');
        }

        const violations = [];

        if (!accessRequest.purpose) {
            violations.push('Purpose not specified');
        }
        if (!accessRequest.justification || accessRequest.justification.trim().length < 10) {
            violations.push('Insufficient justification provided');
        }
        if (!accessRequest.dataTypes || accessRequest.dataTypes.length === 0) {
            violations.push('Requested data types not specified');
        }

        const isCompliant = violations.length === 0;

        return JSON.stringify({
            isCompliant,
            violations,
            timestamp: this._txTimestamp(ctx)
        });
    }

    /**
     * Evaluate data retention compliance
     * @param {Context} ctx - Transaction context
     * @param {string} consentId - Consent ID to evaluate
     */
    async evaluateDataRetention(ctx, consentId) {
        const consentAsBytes = await ctx.stub.getState(consentId);

        if (!consentAsBytes || consentAsBytes.length === 0) {
            throw new Error(`Consent ${consentId} does not exist`);
        }

        const consent = JSON.parse(consentAsBytes.toString());
        const currentDate = new Date(this._txTimestamp(ctx));
        const expiryDate = new Date(consent.expiryDate);

        const violations = [];

        if (expiryDate < currentDate && consent.status === 'active') {
            violations.push({
                severity: 'high',
                issue: 'Consent expired but still marked as active',
                consentId,
                expiryDate: consent.expiryDate
            });
        }

        const createdDate = new Date(consent.createdAt);
        const twoYearsAgo = new Date(currentDate);
        twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);

        if (createdDate < twoYearsAgo && consent.status !== 'revoked') {
            violations.push({
                severity: 'medium',
                issue: 'Consent older than retention policy (2 years)',
                consentId,
                createdAt: consent.createdAt
            });
        }

        const isCompliant = violations.length === 0;

        return JSON.stringify({
            consentId,
            isCompliant,
            violations,
            evaluatedAt: this._txTimestamp(ctx)
        });
    }

    /**
     * Generate compliance report for a specific regulation
     * @param {Context} ctx - Transaction context
     * @param {string} regulationType - GDPR, HIPAA, or POPIA
     * @param {string} startDate - Report start date
     * @param {string} endDate - Report end date
     */
    async generateComplianceReport(ctx, regulationType, startDate, endDate) {
        console.info('============= START : Generate Compliance Report ===========');

        const query = {
            selector: {
                docType: 'consent',
                createdAt: { $gte: startDate, $lte: endDate }
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const consents = await this._getAllResults(iterator);

        let compliantCount = 0;
        let nonCompliantCount = 0;
        const issues = [];

        for (const consentRecord of consents) {
            const consent = consentRecord.Record;
            const validationResult = await this.validateConsent(ctx, JSON.stringify(consent), regulationType);
            const result = JSON.parse(validationResult);

            if (result.isCompliant) {
                compliantCount++;
            } else {
                nonCompliantCount++;
                issues.push({ consentId: consent.consentId, violations: result.violations });
            }
        }

        const complianceRate = consents.length > 0
            ? ((compliantCount / consents.length) * 100).toFixed(2)
            : 0;

        const report = {
            regulationType,
            reportPeriod: { startDate, endDate },
            summary: {
                totalConsents: consents.length,
                compliantConsents: compliantCount,
                nonCompliantConsents: nonCompliantCount,
                complianceRate: `${complianceRate}%`
            },
            issues,
            generatedAt: this._txTimestamp(ctx),
            reportId: `COMPLIANCE_${regulationType}_${ctx.stub.getTxID()}`
        };

        console.info('============= END : Generate Compliance Report ===========');
        return JSON.stringify(report);
    }

    /**
     * Create custom compliance policy
     * @param {Context} ctx - Transaction context
     * @param {string} policyId - Policy identifier
     * @param {string} policyType - Policy type
     * @param {string} rules - JSON array of rules
     */
    async createCompliancePolicy(ctx, policyId, policyType, rules) {
        const policyAsBytes = await ctx.stub.getState(policyId);
        if (policyAsBytes && policyAsBytes.length > 0) {
            throw new Error(`Policy ${policyId} already exists`);
        }

        let parsedRules;
        try {
            parsedRules = JSON.parse(rules);
        } catch (error) {
            throw new Error('Invalid rules format');
        }

        const policy = {
            policyId,
            policyType,
            rules: parsedRules,
            createdAt: this._txTimestamp(ctx),
            docType: 'compliancePolicy'
        };

        await ctx.stub.putState(policyId, Buffer.from(JSON.stringify(policy)));

        return JSON.stringify(policy);
    }

    /**
     * Query compliance policy
     * @param {Context} ctx - Transaction context
     * @param {string} policyId - Policy identifier
     */
    async queryCompliancePolicy(ctx, policyId) {
        const policyAsBytes = await ctx.stub.getState(policyId);

        if (!policyAsBytes || policyAsBytes.length === 0) {
            throw new Error(`Policy ${policyId} does not exist`);
        }

        return policyAsBytes.toString();
    }

    /**
     * Helper function to iterate through query results
     */
    async _getAllResults(iterator) {
        const allResults = [];
        let res = await iterator.next();

        while (!res.done) {
            if (res.value && res.value.value.toString()) {
                const jsonRes = {};
                jsonRes.Key = res.value.key;

                try {
                    jsonRes.Record = JSON.parse(res.value.value.toString('utf8'));
                } catch (err) {
                    console.log(err);
                    jsonRes.Record = res.value.value.toString('utf8');
                }

                allResults.push(jsonRes);
            }
            res = await iterator.next();
        }

        await iterator.close();
        return allResults;
    }
}

module.exports = CompliancePolicyContract;
