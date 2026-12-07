// Appendix A.2 - Access validation (accessControl.js)
// Grants access only if an active, unexpired consent matches the purpose
// (exact string comparison) and covers every requested data type.

async validateAccess(ctx, patientId, providerId, purpose, requestedDataTypes) {
    if (!patientId || !providerId || !purpose || !requestedDataTypes) {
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
        selector: { docType: 'consent', patientId, providerId, status: 'active' }
    };
    const iterator = await ctx.stub.getQueryResult(JSON.stringify(query));
    const consents = await this._getAllResults(iterator);

    if (consents.length === 0) {
        await this.logAccessAttempt(ctx, patientId, providerId, purpose, 'denied', 'No active consent found');
        return JSON.stringify({ accessGranted: false, reason: 'No active consent found', timestamp: now });
    }

    for (const consentRecord of consents) {
        const consent = consentRecord.Record;

        // Erased data (GDPR Article 17)
        if (consent.dataErased === true) {
            await this.logAccessAttempt(ctx, patientId, providerId, purpose, 'denied', 'Patient data erased per GDPR Article 17');
            return JSON.stringify({ accessGranted: false, reason: 'Patient data has been erased per GDPR Article 17', timestamp: now });
        }
        // Expiry (compared against the tx timestamp)
        if (consent.expiryDate && new Date(consent.expiryDate) < nowDate) { continue; }
        // Exact-match purpose (not substring)
        if (consent.purpose !== purpose) { continue; }
        // All requested data types must be covered
        const allowedDataTypes = consent.dataTypes || [];
        const allTypesAllowed = dataTypes.every(type => allowedDataTypes.includes(type));
        if (allTypesAllowed) {
            await this.logAccessAttempt(ctx, patientId, providerId, purpose, 'granted', `Consent ID: ${consent.consentId}`);
            return JSON.stringify({ accessGranted: true, consentId: consent.consentId, allowedDataTypes, expiryDate: consent.expiryDate, timestamp: now });
        }
    }

    await this.logAccessAttempt(ctx, patientId, providerId, purpose, 'denied', 'No consent matching purpose and data types');
    return JSON.stringify({ accessGranted: false, reason: 'No consent matching purpose and data types', timestamp: now });
}
