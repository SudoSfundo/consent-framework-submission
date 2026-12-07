/**
 * Audit Log Chaincode
 * Maintains immutable audit trail of all consent and access activities
 *
 * NOTE ON DETERMINISM:
 * All timestamps come from the transaction timestamp and all identifiers from
 * the transaction ID. crypto is used only for SHA-256 hashing (deterministic);
 * crypto.randomBytes() and Date.now() are not used, because random or
 * wall-clock values would differ across endorsing peers and break endorsement.
 */

'use strict';

const { Contract } = require('fabric-contract-api');
const crypto = require('crypto');

class AuditLogContract extends Contract {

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
     * Create an audit log entry
     * @param {Context} ctx - Transaction context
     * @param {string} eventType - Type of event (e.g., 'ConsentCreated', 'ConsentRevoked', 'AccessGranted')
     * @param {string} entityId - ID of the entity (consent ID, access request ID, etc.)
     * @param {string} actorId - DID of the actor performing the action
     * @param {string} metadata - JSON string of additional metadata
     */
    async createAuditLog(ctx, eventType, entityId, actorId, metadata) {
        console.info('============= START : Create Audit Log ===========');

        // Input validation
        if (!eventType || !entityId || !actorId) {
            throw new Error('Missing required parameters');
        }

        // Deterministic timestamp and identifier
        const timestamp = this._txTimestamp(ctx);
        const txId = ctx.stub.getTxID();
        const logId = `AUDIT_${txId}`;

        // Parse metadata
        let parsedMetadata = {};
        if (metadata) {
            try {
                parsedMetadata = JSON.parse(metadata);
            } catch (error) {
                throw new Error('Invalid metadata format');
            }
        }

        // Create audit log entry
        const auditLog = {
            logId,
            eventType,
            entityId,
            actorId,
            metadata: parsedMetadata,
            timestamp,
            txId,
            docType: 'auditLog'
        };

        // Calculate hash for integrity verification (SHA-256 is deterministic)
        const logHash = this._calculateHash(auditLog);
        auditLog.hash = logHash;

        // Store audit log
        await ctx.stub.putState(logId, Buffer.from(JSON.stringify(auditLog)));

        // Emit event
        ctx.stub.setEvent('AuditLogCreated', Buffer.from(JSON.stringify({
            logId,
            eventType,
            entityId,
            actorId
        })));

        console.info('============= END : Create Audit Log ===========');
        return JSON.stringify(auditLog);
    }

    /**
     * Calculate hash for audit log integrity
     */
    _calculateHash(auditLog) {
        const dataToHash = JSON.stringify({
            eventType: auditLog.eventType,
            entityId: auditLog.entityId,
            actorId: auditLog.actorId,
            timestamp: auditLog.timestamp,
            txId: auditLog.txId
        });
        
        return crypto.createHash('sha256').update(dataToHash).digest('hex');
    }

    /**
     * Verify audit log integrity
     * @param {Context} ctx - Transaction context
     * @param {string} logId - Audit log ID
     */
    async verifyAuditLog(ctx, logId) {
        const logAsBytes = await ctx.stub.getState(logId);
        
        if (!logAsBytes || logAsBytes.length === 0) {
            throw new Error(`Audit log ${logId} does not exist`);
        }

        const auditLog = JSON.parse(logAsBytes.toString());
        const storedHash = auditLog.hash;

        // Recalculate hash
        const calculatedHash = this._calculateHash(auditLog);

        const isValid = storedHash === calculatedHash;

        return JSON.stringify({
            logId,
            isValid,
            storedHash,
            calculatedHash,
            verifiedAt: this._txTimestamp(ctx)
        });
    }

    /**
     * Query audit logs by entity ID
     * @param {Context} ctx - Transaction context
     * @param {string} entityId - Entity ID (consent ID, patient ID, etc.)
     */
    async queryAuditLogsByEntity(ctx, entityId) {
        const query = {
            selector: {
                docType: 'auditLog',
                entityId: entityId
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const results = await this._getAllResults(iterator);
        
        return JSON.stringify(results);
    }

    /**
     * Query audit logs by actor (user DID)
     * @param {Context} ctx - Transaction context
     * @param {string} actorId - Actor DID
     */
    async queryAuditLogsByActor(ctx, actorId) {
        const query = {
            selector: {
                docType: 'auditLog',
                actorId: actorId
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const results = await this._getAllResults(iterator);
        
        return JSON.stringify(results);
    }

    /**
     * Query audit logs by event type
     * @param {Context} ctx - Transaction context
     * @param {string} eventType - Event type filter
     */
    async queryAuditLogsByEventType(ctx, eventType) {
        const query = {
            selector: {
                docType: 'auditLog',
                eventType: eventType
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const results = await this._getAllResults(iterator);
        
        return JSON.stringify(results);
    }

    /**
     * Query audit logs by date range
     * @param {Context} ctx - Transaction context
     * @param {string} startDate - Start date (ISO string)
     * @param {string} endDate - End date (ISO string)
     */
    async queryAuditLogsByDateRange(ctx, startDate, endDate) {
        const query = {
            selector: {
                docType: 'auditLog',
                timestamp: {
                    $gte: startDate,
                    $lte: endDate
                }
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const results = await this._getAllResults(iterator);
        
        return JSON.stringify(results);
    }

    /**
     * Get compliance report for a patient
     * @param {Context} ctx - Transaction context
     * @param {string} patientId - Patient DID
     * @param {string} startDate - Report start date
     * @param {string} endDate - Report end date
     */
    async getComplianceReport(ctx, patientId, startDate, endDate) {
        // Query all audit logs related to the patient
        const query = {
            selector: {
                docType: 'auditLog',
                $or: [
                    { actorId: patientId },
                    { 'metadata.patientId': patientId }
                ],
                timestamp: {
                    $gte: startDate,
                    $lte: endDate
                }
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const logs = await this._getAllResults(iterator);

        // Analyze logs
        const eventCounts = {};
        logs.forEach(logRecord => {
            const log = logRecord.Record;
            eventCounts[log.eventType] = (eventCounts[log.eventType] || 0) + 1;
        });

        const report = {
            patientId,
            startDate,
            endDate,
            totalEvents: logs.length,
            eventBreakdown: eventCounts,
            generatedAt: this._txTimestamp(ctx),
            reportId: `REPORT_${ctx.stub.getTxID()}`
        };

        return JSON.stringify(report);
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
     * Search audit logs with complex criteria
     * @param {Context} ctx - Transaction context
     * @param {string} searchCriteria - JSON search criteria
     */
    async searchAuditLogs(ctx, searchCriteria) {
        let criteria;
        try {
            criteria = JSON.parse(searchCriteria);
        } catch (error) {
            throw new Error('Invalid search criteria format');
        }

        // Build query
        const query = {
            selector: {
                docType: 'auditLog',
                ...criteria
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
        const results = await this._getAllResults(iterator);
        
        return JSON.stringify(results);
    }
}

module.exports = AuditLogContract;
