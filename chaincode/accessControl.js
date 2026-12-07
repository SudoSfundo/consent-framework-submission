/**
 * Access Control Chaincode
 * Validates access requests against consent policies
 *
 * NOTE ON DETERMINISM:
 * Timestamps are derived from the transaction timestamp and identifiers from
 * the transaction ID so that every endorsing peer produces an identical
 * read-write set. new Date(), Date.now() and Math.random() are never used
 * inside transaction logic.
 */

'use strict';

const { Contract } = require('fabric-contract-api');
const crypto = require('crypto');

class AccessControlContract extends Contract {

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
     * Validate if a provider has valid consent to access patient data
     * @param {Context} ctx - Transaction context
     * @param {string} patientId - Patient DID
     * @param {string} providerId - Provider DID
     * @param {string} purpose - Requested access purpose
     * @param {string} requestedDataTypes - JSON array of requested data types
     */
    async validateAccess(ctx, patientId, providerId, purpose, requestedDataTypes) {
        console.info('============= START : Validate Access ===========');

        // Input validation
        if (!patientId || !providerId || !purpose || !requestedDataTypes) {
            throw new Error('Missing required parameters');
        }

        // Parse requested data types
        let dataTypes;
        try {
            dataTypes = JSON.parse(requestedDataTypes);
        } catch (error) {
            throw new Error('Invalid requestedDataTypes format');
        }

        const now = this._txTimestamp(ctx);
        const nowDate = new Date(now);

        // Query all active consents for this patient-provider pair
        const query = {
            selector: {
                docType: 'consent',
                patientId: patientId,
                providerId: providerId,
                status: 'active'
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const consents = await this._getAllResults(iterator);

        if (consents.length === 0) {
            // Log access denial
            await this.logAccessAttempt(ctx, patientId, providerId, purpose, 'denied', 'No active consent found');
            return JSON.stringify({
                accessGranted: false,
                reason: 'No active consent found',
                timestamp: now
            });
        }

        // Check each consent for matching purpose and data types
        for (const consentRecord of consents) {
            const consent = consentRecord.Record;

            // Reject if the patient's data has been erased (GDPR Article 17)
            if (consent.dataErased === true) {
                await this.logAccessAttempt(ctx, patientId, providerId, purpose, 'denied', 'Patient data erased per GDPR Article 17');
                return JSON.stringify({
                    accessGranted: false,
                    reason: 'Patient data has been erased per GDPR Article 17',
                    timestamp: now
                });
            }

            // Check if consent has expired (compared against the tx timestamp)
            if (consent.expiryDate && new Date(consent.expiryDate) < nowDate) {
                continue;
            }

            // Check if purpose matches exactly (strict equality, not substring)
            if (consent.purpose !== purpose) {
                continue;
            }

            // Check if all requested data types are covered
            const allowedDataTypes = consent.dataTypes || [];
            const allTypesAllowed = dataTypes.every(type => allowedDataTypes.includes(type));

            if (allTypesAllowed) {
                // Access granted
                await this.logAccessAttempt(ctx, patientId, providerId, purpose, 'granted', `Consent ID: ${consent.consentId}`);
                
                return JSON.stringify({
                    accessGranted: true,
                    consentId: consent.consentId,
                    allowedDataTypes: allowedDataTypes,
                    expiryDate: consent.expiryDate,
                    timestamp: now
                });
            }
        }

        // No matching consent found
        await this.logAccessAttempt(ctx, patientId, providerId, purpose, 'denied', 'No consent matching purpose and data types');
        
        return JSON.stringify({
            accessGranted: false,
            reason: 'No consent matching purpose and data types',
            timestamp: now
        });
    }

    /**
     * Log an access attempt for audit trail
     * @param {Context} ctx - Transaction context
     * @param {string} patientId - Patient DID
     * @param {string} providerId - Provider DID
     * @param {string} purpose - Access purpose
     * @param {string} result - 'granted' or 'denied'
     * @param {string} details - Additional details
     */
    async logAccessAttempt(ctx, patientId, providerId, purpose, result, details) {
        // Deterministic, collision-free key: one access decision per transaction
        const logId = `ACCESS_${ctx.stub.getTxID()}`;
        
        const accessLog = {
            logId,
            patientId,
            providerId,
            purpose,
            result,
            details,
            timestamp: this._txTimestamp(ctx),
            txId: ctx.stub.getTxID(),
            docType: 'accessLog'
        };

        await ctx.stub.putState(logId, Buffer.from(JSON.stringify(accessLog)));

        // Emit event
        ctx.stub.setEvent('AccessAttempt', Buffer.from(JSON.stringify({
            logId,
            patientId,
            providerId,
            result
        })));

        return logId;
    }

    /**
     * Request access to patient data
     * @param {Context} ctx - Transaction context
     * @param {string} accessRequestId - Unique request identifier
     * @param {string} patientId - Patient DID
     * @param {string} providerId - Provider DID
     * @param {string} purpose - Access purpose
     * @param {string} dataTypes - JSON array of data types
     * @param {string} justification - Reason for access
     */
    async requestAccess(ctx, accessRequestId, patientId, providerId, purpose, dataTypes, justification) {
        console.info('============= START : Request Access ===========');

        // Check if request already exists
        const requestAsBytes = await ctx.stub.getState(accessRequestId);
        if (requestAsBytes && requestAsBytes.length > 0) {
            throw new Error(`Access request ${accessRequestId} already exists`);
        }

        // Parse data types
        let parsedDataTypes;
        try {
            parsedDataTypes = JSON.parse(dataTypes);
        } catch (error) {
            throw new Error('Invalid dataTypes format');
        }

        // Create access request
        const accessRequest = {
            accessRequestId,
            patientId,
            providerId,
            purpose,
            dataTypes: parsedDataTypes,
            justification,
            status: 'pending',
            createdAt: this._txTimestamp(ctx),
            docType: 'accessRequest'
        };

        await ctx.stub.putState(accessRequestId, Buffer.from(JSON.stringify(accessRequest)));

        // Emit event to notify patient
        ctx.stub.setEvent('AccessRequested', Buffer.from(JSON.stringify({
            accessRequestId,
            patientId,
            providerId,
            purpose
        })));

        console.info('============= END : Request Access ===========');
        return JSON.stringify(accessRequest);
    }

    /**
     * Query access logs for a patient
     * @param {Context} ctx - Transaction context
     * @param {string} patientId - Patient DID
     * @param {string} startDate - Start date filter (ISO string)
     * @param {string} endDate - End date filter (ISO string)
     */
    async queryAccessLogs(ctx, patientId, startDate, endDate) {
        const query = {
            selector: {
                docType: 'accessLog',
                patientId: patientId
            }
        };

        // Add date range if provided
        if (startDate && endDate) {
            query.selector.timestamp = {
                $gte: startDate,
                $lte: endDate
            };
        }

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const results = await this._getAllResults(iterator);
        
        return JSON.stringify(results);
    }

    /**
     * Query access logs by provider
     * @param {Context} ctx - Transaction context
     * @param {string} providerId - Provider DID
     */
    async queryAccessLogsByProvider(ctx, providerId) {
        const query = {
            selector: {
                docType: 'accessLog',
                providerId: providerId
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const results = await this._getAllResults(iterator);
        
        return JSON.stringify(results);
    }

    /**
     * Deterministic future date: transaction timestamp plus a number of days.
     * @param {Context} ctx - Transaction context
     * @param {number} days - Number of days to add
     * @returns {string} ISO-8601 timestamp
     */
    _futureDate(ctx, days) {
        const nowMs = Date.parse(this._txTimestamp(ctx));
        return new Date(nowMs + days * 86400000).toISOString();
    }

    /**
     * Grant a third party (e.g. a researcher) explicit, purpose-specific,
     * time-limited consent, separate from any treatment consent.
     * @param {Context} ctx - Transaction context
     * @param {string} consentId - Unique consent identifier
     * @param {string} patientId - Patient DID
     * @param {string} thirdPartyId - Third-party DID
     * @param {string} purpose - Specific purpose (min 20 characters)
     * @param {string} dataTypes - JSON array of permitted data types
     * @param {string} durationDays - Validity in days (1-365)
     */
    async grantThirdPartyAccess(ctx, consentId, patientId, thirdPartyId, purpose, dataTypes, durationDays) {
        if (!consentId || !patientId || !thirdPartyId || !purpose) {
            throw new Error('Missing required parameters');
        }
        if (purpose.length < 20) {
            throw new Error('Third-party purpose must be specific (at least 20 characters)');
        }
        const days = Number.parseInt(durationDays, 10);
        if (Number.isNaN(days) || days < 1 || days > 365) {
            throw new Error('Duration must be between 1 and 365 days');
        }
        const exists = await ctx.stub.getState(consentId);
        if (exists && exists.length > 0) {
            throw new Error(`Consent ${consentId} already exists`);
        }
        let parsedDataTypes;
        try {
            parsedDataTypes = JSON.parse(dataTypes);
        } catch (error) {
            throw new Error('Invalid dataTypes format');
        }

        const now = this._txTimestamp(ctx);
        const record = {
            consentId, patientId, providerId: thirdPartyId, thirdPartyId,
            consentType: 'THIRD_PARTY', purpose, dataTypes: parsedDataTypes,
            status: 'active', autoRevoke: true, durationDays: days,
            grantedAt: now, expiryDate: this._futureDate(ctx, days),
            createdAt: now, updatedAt: now, docType: 'consent'
        };
        await ctx.stub.putState(consentId, Buffer.from(JSON.stringify(record)));
        ctx.stub.setEvent('ThirdPartyAccessGranted', Buffer.from(JSON.stringify({ consentId, patientId, thirdPartyId })));
        return JSON.stringify(record);
    }

    /**
     * Validate a third party's access request against its consent. Purpose must
     * match exactly, the consent must be active and unexpired, and every
     * requested data type must be covered.
     * @param {Context} ctx - Transaction context
     * @param {string} patientId - Patient DID
     * @param {string} thirdPartyId - Third-party DID
     * @param {string} purpose - Requested purpose
     * @param {string} requestedDataTypes - JSON array of requested data types
     */
    async validateThirdPartyAccess(ctx, patientId, thirdPartyId, purpose, requestedDataTypes) {
        if (!patientId || !thirdPartyId || !purpose || !requestedDataTypes) {
            throw new Error('Missing required parameters');
        }
        let dataTypes;
        try {
            dataTypes = JSON.parse(requestedDataTypes);
        } catch (error) {
            throw new Error('Invalid requestedDataTypes format');
        }
        const now = this._txTimestamp(ctx);
        const nowDate = new Date(now);
        const query = {
            selector: { docType: 'consent', consentType: 'THIRD_PARTY', patientId, providerId: thirdPartyId, status: 'active' }
        };
        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const consents = await this._getAllResults(iterator);

        if (consents.length === 0) {
            await this.logAccessAttempt(ctx, patientId, thirdPartyId, purpose, 'denied', 'No active third-party consent found');
            return JSON.stringify({ accessGranted: false, reason: 'No active third-party consent found', timestamp: now });
        }
        for (const rec of consents) {
            const consent = rec.Record;
            if (consent.dataErased === true) { continue; }
            if (consent.expiryDate && new Date(consent.expiryDate) < nowDate) { continue; }
            if (consent.purpose !== purpose) { continue; }
            const allowed = consent.dataTypes || [];
            if (dataTypes.every(t => allowed.includes(t))) {
                await this.logAccessAttempt(ctx, patientId, thirdPartyId, purpose, 'granted', `Third-party consent ID: ${consent.consentId}`);
                return JSON.stringify({ accessGranted: true, consentId: consent.consentId, allowedDataTypes: allowed, expiryDate: consent.expiryDate, timestamp: now });
            }
        }
        await this.logAccessAttempt(ctx, patientId, thirdPartyId, purpose, 'denied', 'Purpose does not match consent');
        return JSON.stringify({ accessGranted: false, reason: 'Purpose does not match consent', timestamp: now });
    }

    /**
     * Grant an AI system consent, with two controls specific to AI: the consent
     * is bound to a model version, and AI output is held for human review.
     * @param {Context} ctx - Transaction context
     * @param {string} consentId - Unique consent identifier
     * @param {string} patientId - Patient DID
     * @param {string} aiSystemId - AI system DID
     * @param {string} purpose - Specific purpose
     * @param {string} dataTypes - JSON array of permitted data types
     * @param {string} modelVersion - Bound model version (e.g. "v2.3.1")
     * @param {string} durationDays - Validity in days (1-365)
     */
    async grantAIAccess(ctx, consentId, patientId, aiSystemId, purpose, dataTypes, modelVersion, durationDays) {
        if (!consentId || !patientId || !aiSystemId || !purpose || !modelVersion) {
            throw new Error('Missing required parameters');
        }
        const days = Number.parseInt(durationDays, 10);
        if (Number.isNaN(days) || days < 1 || days > 365) {
            throw new Error('Duration must be between 1 and 365 days');
        }
        const exists = await ctx.stub.getState(consentId);
        if (exists && exists.length > 0) {
            throw new Error(`Consent ${consentId} already exists`);
        }
        let parsedDataTypes;
        try {
            parsedDataTypes = JSON.parse(dataTypes);
        } catch (error) {
            throw new Error('Invalid dataTypes format');
        }

        const now = this._txTimestamp(ctx);
        const record = {
            consentId, patientId, providerId: aiSystemId, aiSystemId,
            consentType: 'AI', purpose, dataTypes: parsedDataTypes,
            modelVersion, humanReviewRequired: true,
            status: 'active', autoRevoke: true, durationDays: days,
            grantedAt: now, expiryDate: this._futureDate(ctx, days),
            createdAt: now, updatedAt: now, docType: 'consent'
        };
        await ctx.stub.putState(consentId, Buffer.from(JSON.stringify(record)));
        ctx.stub.setEvent('AIAccessGranted', Buffer.from(JSON.stringify({ consentId, patientId, aiSystemId, modelVersion })));
        return JSON.stringify(record);
    }

    /**
     * Validate an AI system's access request. In addition to the third-party
     * checks, the requesting model version must match the bound version exactly;
     * a grant carries the human-review requirement.
     * @param {Context} ctx - Transaction context
     * @param {string} patientId - Patient DID
     * @param {string} aiSystemId - AI system DID
     * @param {string} purpose - Requested purpose
     * @param {string} requestedDataTypes - JSON array of requested data types
     * @param {string} modelVersion - Requesting model version
     */
    async validateAIAccess(ctx, patientId, aiSystemId, purpose, requestedDataTypes, modelVersion) {
        if (!patientId || !aiSystemId || !purpose || !requestedDataTypes || !modelVersion) {
            throw new Error('Missing required parameters');
        }
        let dataTypes;
        try {
            dataTypes = JSON.parse(requestedDataTypes);
        } catch (error) {
            throw new Error('Invalid requestedDataTypes format');
        }
        const now = this._txTimestamp(ctx);
        const nowDate = new Date(now);
        const query = {
            selector: { docType: 'consent', consentType: 'AI', patientId, providerId: aiSystemId, status: 'active' }
        };
        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const consents = await this._getAllResults(iterator);

        if (consents.length === 0) {
            await this.logAccessAttempt(ctx, patientId, aiSystemId, purpose, 'denied', 'No active AI consent found');
            return JSON.stringify({ accessGranted: false, reason: 'No active AI consent found', timestamp: now });
        }
        for (const rec of consents) {
            const consent = rec.Record;
            if (consent.dataErased === true) { continue; }
            if (consent.expiryDate && new Date(consent.expiryDate) < nowDate) { continue; }
            if (consent.purpose !== purpose) { continue; }
            if (consent.modelVersion !== modelVersion) {
                await this.logAccessAttempt(ctx, patientId, aiSystemId, purpose, 'denied', `Model version mismatch: consent bound to ${consent.modelVersion}`);
                return JSON.stringify({ accessGranted: false, reason: `Model version mismatch: consent is bound to ${consent.modelVersion}`, timestamp: now });
            }
            const allowed = consent.dataTypes || [];
            if (dataTypes.every(t => allowed.includes(t))) {
                await this.logAccessAttempt(ctx, patientId, aiSystemId, purpose, 'granted', `AI consent ID: ${consent.consentId}`);
                return JSON.stringify({ accessGranted: true, consentId: consent.consentId, allowedDataTypes: allowed, humanReviewRequired: consent.humanReviewRequired === true, expiryDate: consent.expiryDate, timestamp: now });
            }
        }
        await this.logAccessAttempt(ctx, patientId, aiSystemId, purpose, 'denied', 'No AI consent matching purpose and data types');
        return JSON.stringify({ accessGranted: false, reason: 'No AI consent matching purpose and data types', timestamp: now });
    }

    /**
     * Auto-revoke third-party and AI consents whose expiry has passed. Compares
     * each consent's expiry against the transaction timestamp (deterministic).
     * @param {Context} ctx - Transaction context
     * @returns {string} JSON summary with the revoked consent IDs
     */
    async autoRevokeExpiredConsents(ctx) {
        const now = this._txTimestamp(ctx);
        const nowDate = new Date(now);
        const query = { selector: { docType: 'consent', autoRevoke: true, status: 'active' } };
        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const consents = await this._getAllResults(iterator);

        const revoked = [];
        for (const rec of consents) {
            const consent = rec.Record;
            if (consent.expiryDate && new Date(consent.expiryDate) < nowDate) {
                consent.status = 'auto-revoked';
                consent.revokedAt = now;
                consent.revokeReason = 'Expired - automatically revoked';
                consent.updatedAt = now;
                await ctx.stub.putState(consent.consentId, Buffer.from(JSON.stringify(consent)));

                // Audit record for each automatic revocation (same shape and hash as AuditLogContract)
                const txId = ctx.stub.getTxID();
                const logId = `AUDIT_${txId}_${consent.consentId}`;
                const entry = {
                    logId,
                    eventType: 'ConsentAutoRevoked',
                    entityId: consent.consentId,
                    actorId: 'SYSTEM',
                    metadata: { reason: 'expired', expiryDate: consent.expiryDate, consentType: consent.consentType },
                    timestamp: now,
                    txId,
                    docType: 'auditLog'
                };
                entry.hash = crypto.createHash('sha256').update(JSON.stringify({
                    eventType: entry.eventType,
                    entityId: entry.entityId,
                    actorId: entry.actorId,
                    timestamp: entry.timestamp,
                    txId: entry.txId
                })).digest('hex');
                await ctx.stub.putState(logId, Buffer.from(JSON.stringify(entry)));
                revoked.push(consent.consentId);
            }
        }
        if (revoked.length > 0) {
            ctx.stub.setEvent('ConsentsAutoRevoked', Buffer.from(JSON.stringify({ revoked, timestamp: now })));
        }
        return JSON.stringify({ revokedCount: revoked.length, revoked, timestamp: now });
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

module.exports = AccessControlContract;
