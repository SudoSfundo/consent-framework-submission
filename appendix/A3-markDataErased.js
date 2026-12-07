// Appendix A.3 - GDPR right-to-erasure (consentManagement.js)
// The application layer deletes the off-chain personal data; this function
// sets the on-chain erasure markers, revokes an active consent, and preserves
// the pseudonymous audit record.

async markDataErased(ctx, consentId, patientId) {
    const consentAsBytes = await ctx.stub.getState(consentId);
    if (!consentAsBytes || consentAsBytes.length === 0) {
        throw new Error(`Consent ${consentId} does not exist`);
    }

    const consent = JSON.parse(consentAsBytes.toString());

    // Only the patient can request erasure
    if (consent.patientId !== patientId) {
        throw new Error('Unauthorized: Only the patient can request data erasure');
    }

    const now = this._txTimestamp(ctx);
    consent.dataErased = true;
    consent.erasureDate = now;
    consent.updatedAt = now;

    if (consent.status === 'active') {
        consent.status = 'revoked';
        consent.revokedAt = now;
        consent.revokeReason = 'GDPR Article 17 erasure request';
    }

    await ctx.stub.putState(consentId, Buffer.from(JSON.stringify(consent)));
    ctx.stub.setEvent('DataErased', Buffer.from(JSON.stringify({ consentId, patientId, erasureDate: now })));
    return JSON.stringify(consent);
}
