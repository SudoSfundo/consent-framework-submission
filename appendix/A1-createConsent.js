// Appendix A.1 - Consent creation (consentManagement.js), as submitted.
// Shows: deterministic timestamp helper, the same-transaction audit writer,
// and createConsent with the off-chain pointer, data hash, version field and
// the GDPR mandatory-element pre-check.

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

// Writes an append-only audit record in the SAME transaction as the consent
// change, with the same SHA-256 integrity hash as AuditLogContract.
async _writeAudit(ctx, eventType, entityId, actorId, metadata, timestamp) {
    const txId = ctx.stub.getTxID();
    const logId = `AUDIT_${txId}`;
    const entry = {
        logId, eventType, entityId, actorId, metadata, timestamp, txId,
        docType: 'auditLog'
    };
    entry.hash = crypto.createHash('sha256').update(JSON.stringify({
        eventType: entry.eventType, entityId: entry.entityId,
        actorId: entry.actorId, timestamp: entry.timestamp, txId: entry.txId
    })).digest('hex');
    await ctx.stub.putState(logId, Buffer.from(JSON.stringify(entry)));
    return logId;
}

// offChainPointer and dataHash are optional and supplied by the application
// layer, which holds the personal data off-chain and computes the SHA-256 hash.
async createConsent(ctx, consentId, patientId, providerId, purpose, dataTypes,
                    expiryDate, offChainPointer, dataHash) {
    // Input validation
    if (!consentId || !patientId || !providerId || !purpose) {
        throw new Error('Missing required parameters');
    }

    // Reject duplicates
    const exists = await this.consentExists(ctx, consentId);
    if (exists) {
        throw new Error(`Consent ${consentId} already exists`);
    }

    // dataTypes must be valid JSON
    let parsedDataTypes;
    try {
        parsedDataTypes = JSON.parse(dataTypes);
    } catch (error) {
        throw new Error('Invalid dataTypes format. Must be valid JSON');
    }

    // GDPR Art. 6/7 mandatory-element pre-check: a consent without a specific
    // purpose, at least one data type and an expiry date is rejected BEFORE storage.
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

    const consent = {
        consentId, patientId, providerId, purpose,
        dataTypes: parsedDataTypes, expiryDate,
        offChainPointer: offChainPointer || '',
        dataHash: dataHash || '',
        version: 1,
        status: 'active', createdAt: now, updatedAt: now, docType: 'consent'
    };

    // Store the consent and its audit record in the same transaction.
    await ctx.stub.putState(consentId, Buffer.from(JSON.stringify(consent)));
    await this._writeAudit(ctx, 'ConsentCreated', consentId, patientId,
        { providerId, purpose, dataTypes: parsedDataTypes, expiryDate }, now);

    ctx.stub.setEvent('ConsentCreated',
        Buffer.from(JSON.stringify({ consentId, patientId, providerId })));
    return JSON.stringify(consent);
}
