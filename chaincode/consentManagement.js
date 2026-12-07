/**
 * Consent Management Chaincode
 * Handles patient consent creation, updates, and revocation
 *
 * NOTE ON DETERMINISM:
 * Fabric executes chaincode on every endorsing peer and compares the results.
 * Any non-deterministic value (Date.now(), new Date(), Math.random(), random
 * bytes) would differ between peers and cause endorsement/read-write-set
 * mismatches. All timestamps are therefore derived from the transaction
 * timestamp via _txTimestamp(ctx), and all identifiers are supplied by the
 * client or derived from the deterministic transaction ID (ctx.stub.getTxID()).
 */

'use strict';

const { Contract } = require('fabric-contract-api');
const crypto = require('crypto');

class ConsentManagementContract extends Contract {

    /**
     * Initialize the ledger with default data
     */
    async initLedger(ctx) {
        console.info('============= START : Initialize Ledger ===========');
        console.info('============= END : Initialize Ledger ===========');
    }

    /**
     * Return a deterministic ISO-8601 timestamp derived from the transaction
     * timestamp. Every endorsing peer sees the same transaction timestamp, so
     * this value is identical across peers (unlike new Date()/Date.now()).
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
     * Write an append-only audit record in the same transaction as the consent
     * change, so the consent change and its audit record are committed (or
     * rejected) together. The record has the same shape and SHA-256 integrity
     * hash as AuditLogContract.createAuditLog, so verifyAuditLog accepts it.
     * @param {Context} ctx - Transaction context
     * @param {string} eventType - e.g. ConsentCreated, ConsentUpdated, ConsentRevoked, DATA_ERASED
     * @param {string} entityId - Consent identifier
     * @param {string} actorId - Patient DID performing the action
     * @param {object} metadata - Event details
     * @param {string} timestamp - Deterministic transaction timestamp
     */
    async _writeAudit(ctx, eventType, entityId, actorId, metadata, timestamp) {
        const txId = ctx.stub.getTxID();
        const logId = `AUDIT_${txId}`;
        const entry = {
            logId,
            eventType,
            entityId,
            actorId,
            metadata,
            timestamp,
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
        return logId;
    }

    /**
     * Create a new consent record
     * @param {Context} ctx - Transaction context
     * @param {string} consentId - Unique consent identifier
     * @param {string} patientId - Patient DID
     * @param {string} providerId - Healthcare provider DID
     * @param {string} purpose - Purpose of data access
     * @param {string} dataTypes - JSON string of data types
     * @param {string} expiryDate - Consent expiry date
     * @param {string} offChainPointer - (optional) key of the personal-data record held off-chain
     * @param {string} dataHash - (optional) SHA-256 hash of the off-chain record
     */
    async createConsent(ctx, consentId, patientId, providerId, purpose, dataTypes, expiryDate, offChainPointer, dataHash) {
        console.info('============= START : Create Consent ===========');

        // Input validation
        if (!consentId || !patientId || !providerId || !purpose) {
            throw new Error('Missing required parameters');
        }

        // Check if consent already exists
        const exists = await this.consentExists(ctx, consentId);
        if (exists) {
            throw new Error(`Consent ${consentId} already exists`);
        }

        // Parse and validate data types
        let parsedDataTypes;
        try {
            parsedDataTypes = JSON.parse(dataTypes);
        } catch (error) {
            throw new Error('Invalid dataTypes format. Must be valid JSON');
        }

        // Mandatory-element check (GDPR Art. 6/7 and HIPAA 164.508(c)): a consent without a
        // specific purpose, at least one data type and an expiry date is rejected before storage.
        if (!purpose.trim()) {
            throw new Error('Compliance violation (GDPR): purpose must be specified');
        }
        if (!Array.isArray(parsedDataTypes) || parsedDataTypes.length === 0) {
            throw new Error('Compliance violation (GDPR): at least one data type must be specified');
        }
        if (!expiryDate) {
            throw new Error('Compliance violation (GDPR): consent expiry date must be specified');
        }

        // Deterministic timestamp (identical on every endorsing peer)
        const now = this._txTimestamp(ctx);

        // offChainPointer and dataHash are supplied by the application layer, which holds the
        // personal data off-chain and computes the SHA-256 hash; empty when not supplied.
        const consent = {
            consentId,
            patientId,
            providerId,
            purpose,
            dataTypes: parsedDataTypes,
            expiryDate,
            offChainPointer: offChainPointer || '',
            dataHash: dataHash || '',
            version: 1,
            status: 'active',
            createdAt: now,
            updatedAt: now,
            docType: 'consent'
        };

        // Store consent on ledger, with its audit record in the same transaction
        await ctx.stub.putState(consentId, Buffer.from(JSON.stringify(consent)));
        await this._writeAudit(ctx, 'ConsentCreated', consentId, patientId,
            { providerId, purpose, dataTypes: parsedDataTypes, expiryDate }, now);

        // Emit event for consent creation
        ctx.stub.setEvent('ConsentCreated', Buffer.from(JSON.stringify({
            consentId,
            patientId,
            providerId
        })));

        console.info('============= END : Create Consent ===========');
        return JSON.stringify(consent);
    }

    /**
     * Query a specific consent by ID
     * @param {Context} ctx - Transaction context
     * @param {string} consentId - Consent identifier
     */
    async queryConsent(ctx, consentId) {
        const consentAsBytes = await ctx.stub.getState(consentId);

        if (!consentAsBytes || consentAsBytes.length === 0) {
            throw new Error(`Consent ${consentId} does not exist`);
        }

        return consentAsBytes.toString();
    }

    /**
     * Check if consent exists
     * @param {Context} ctx - Transaction context
     * @param {string} consentId - Consent identifier
     */
    async consentExists(ctx, consentId) {
        const consentAsBytes = await ctx.stub.getState(consentId);
        return consentAsBytes && consentAsBytes.length > 0;
    }

    /**
     * Revoke an existing consent
     * @param {Context} ctx - Transaction context
     * @param {string} consentId - Consent identifier
     * @param {string} patientId - Patient DID (for authorization)
     */
    async revokeConsent(ctx, consentId, patientId) {
        console.info('============= START : Revoke Consent ===========');

        const consentAsBytes = await ctx.stub.getState(consentId);

        if (!consentAsBytes || consentAsBytes.length === 0) {
            throw new Error(`Consent ${consentId} does not exist`);
        }

        const consent = JSON.parse(consentAsBytes.toString());

        // Authorization check - only patient can revoke their own consent
        if (consent.patientId !== patientId) {
            throw new Error('Unauthorized: Only the patient can revoke their consent');
        }

        // Check if already revoked
        if (consent.status === 'revoked') {
            throw new Error(`Consent ${consentId} is already revoked`);
        }

        // Update consent status (deterministic timestamp)
        const now = this._txTimestamp(ctx);
        consent.status = 'revoked';
        consent.revokedAt = now;
        consent.updatedAt = now;

        // Store updated consent, with its audit record in the same transaction
        await ctx.stub.putState(consentId, Buffer.from(JSON.stringify(consent)));
        await this._writeAudit(ctx, 'ConsentRevoked', consentId, patientId,
            { providerId: consent.providerId, revokedAt: now }, now);

        // Emit event for consent revocation
        ctx.stub.setEvent('ConsentRevoked', Buffer.from(JSON.stringify({
            consentId,
            patientId,
            revokedAt: consent.revokedAt
        })));

        console.info('============= END : Revoke Consent ===========');
        return JSON.stringify(consent);
    }

    /**
     * Update consent (e.g., extend expiry, add data types). Each update increments
     * the consent version; earlier versions remain readable through getConsentHistory.
     * @param {Context} ctx - Transaction context
     * @param {string} consentId - Consent identifier
     * @param {string} patientId - Patient DID (for authorization)
     * @param {string} updates - JSON string of updates
     */
    async updateConsent(ctx, consentId, patientId, updates) {
        console.info('============= START : Update Consent ===========');

        const consentAsBytes = await ctx.stub.getState(consentId);

        if (!consentAsBytes || consentAsBytes.length === 0) {
            throw new Error(`Consent ${consentId} does not exist`);
        }

        const consent = JSON.parse(consentAsBytes.toString());

        // Authorization check
        if (consent.patientId !== patientId) {
            throw new Error('Unauthorized: Only the patient can update their consent');
        }

        // Cannot update revoked consent
        if (consent.status === 'revoked') {
            throw new Error('Cannot update revoked consent');
        }

        // Parse updates
        let parsedUpdates;
        try {
            parsedUpdates = JSON.parse(updates);
        } catch (error) {
            throw new Error('Invalid updates format. Must be valid JSON');
        }

        // Apply updates (only allow specific fields)
        const changed = [];
        if (parsedUpdates.expiryDate) {
            consent.expiryDate = parsedUpdates.expiryDate;
            changed.push('expiryDate');
        }
        if (parsedUpdates.dataTypes) {
            consent.dataTypes = parsedUpdates.dataTypes;
            changed.push('dataTypes');
        }
        if (parsedUpdates.purpose) {
            consent.purpose = parsedUpdates.purpose;
            changed.push('purpose');
        }

        const now = this._txTimestamp(ctx);
        consent.version = (consent.version || 1) + 1;
        consent.updatedAt = now;

        // Store updated consent, with its audit record in the same transaction
        await ctx.stub.putState(consentId, Buffer.from(JSON.stringify(consent)));
        await this._writeAudit(ctx, 'ConsentUpdated', consentId, patientId,
            { changedFields: changed, version: consent.version }, now);

        console.info('============= END : Update Consent ===========');
        return JSON.stringify(consent);
    }

    /**
     * Mark a patient's consent records as erased (GDPR Article 17).
     * The off-chain personal data is deleted by the application layer; this
     * function sets the on-chain erasure markers and revokes active consents
     * while preserving the pseudonymous audit record. The patient identifier is
     * a parameter compared with the consent; it is not derived from the caller's
     * certificate (caller binding is enforced at the API layer).
     * @param {Context} ctx - Transaction context
     * @param {string} consentId - Consent identifier
     * @param {string} patientId - Patient DID (for authorization)
     */
    async markDataErased(ctx, consentId, patientId) {
        console.info('============= START : Mark Data Erased ===========');

        const consentAsBytes = await ctx.stub.getState(consentId);

        if (!consentAsBytes || consentAsBytes.length === 0) {
            throw new Error(`Consent ${consentId} does not exist`);
        }

        const consent = JSON.parse(consentAsBytes.toString());

        // Authorization check - only the patient can request erasure
        if (consent.patientId !== patientId) {
            throw new Error('Unauthorized: Only the patient can request data erasure');
        }

        const now = this._txTimestamp(ctx);
        consent.dataErased = true;
        consent.erasureDate = now;
        consent.updatedAt = now;

        // Revoke if still active
        if (consent.status === 'active') {
            consent.status = 'revoked';
            consent.revokedAt = now;
            consent.revokeReason = 'GDPR Article 17 erasure request';
        }

        await ctx.stub.putState(consentId, Buffer.from(JSON.stringify(consent)));

        // DATA_ERASED audit record: kept on-chain after the off-chain data is deleted
        await this._writeAudit(ctx, 'DATA_ERASED', consentId, patientId, {
            erasureDate: now,
            legalBasis: 'GDPR Article 17(3): minimal record retained to demonstrate consent and for legal claims'
        }, now);

        ctx.stub.setEvent('DataErased', Buffer.from(JSON.stringify({
            consentId,
            patientId,
            erasureDate: now
        })));

        console.info('============= END : Mark Data Erased ===========');
        return JSON.stringify(consent);
    }

    /**
     * Query all consents for a specific patient
     * @param {Context} ctx - Transaction context
     * @param {string} patientId - Patient DID
     */
    async queryConsentsByPatient(ctx, patientId) {
        const query = {
            selector: {
                docType: 'consent',
                patientId: patientId
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const results = await this._getAllResults(iterator);

        return JSON.stringify(results);
    }

    /**
     * Query all active consents for a provider
     * @param {Context} ctx - Transaction context
     * @param {string} providerId - Provider DID
     */
    async queryActiveConsentsByProvider(ctx, providerId) {
        const query = {
            selector: {
                docType: 'consent',
                providerId: providerId,
                status: 'active'
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const results = await this._getAllResults(iterator);

        return JSON.stringify(results);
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

    /**
     * Get consent history (all transactions for a consent)
     * @param {Context} ctx - Transaction context
     * @param {string} consentId - Consent identifier
     */
    async getConsentHistory(ctx, consentId) {
        const iterator = await ctx.stub.getHistoryForKey(consentId);
        const history = await this._getAllResults(iterator);

        return JSON.stringify(history);
    }
}

module.exports = ConsentManagementContract;
