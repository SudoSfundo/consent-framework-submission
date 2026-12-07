'use strict';

const AccessControlContract = require('../accessControl');
const { newContext, putRecord } = require('./mockStub');

const FUTURE = '2030-01-01T00:00:00.000Z';
const PAST = '2000-01-01T00:00:00.000Z';

function consent(overrides = {}) {
    return Object.assign({
        consentId: 'C1',
        patientId: 'P1',
        providerId: 'D1',
        purpose: 'Diabetes treatment',
        dataTypes: ['bloodTest', 'prescription'],
        expiryDate: FUTURE,
        status: 'active',
        docType: 'consent'
    }, overrides);
}

describe('AccessControlContract', () => {
    let cc, ctx;
    beforeEach(() => { cc = new AccessControlContract(); ctx = newContext(); });

    describe('validateAccess', () => {
        it('grants access when an active, matching consent exists', async () => {
            putRecord(ctx, 'C1', consent());
            const res = JSON.parse(await cc.validateAccess(ctx, 'P1', 'D1', 'Diabetes treatment', JSON.stringify(['bloodTest'])));
            expect(res.accessGranted).toBe(true);
            expect(res.consentId).toBe('C1');
            expect(ctx.stub.events.some(e => e.name === 'AccessAttempt')).toBe(true);
        });

        it('denies when no active consent exists', async () => {
            const res = JSON.parse(await cc.validateAccess(ctx, 'P1', 'D1', 'Treat', JSON.stringify(['bloodTest'])));
            expect(res.accessGranted).toBe(false);
            expect(res.reason).toMatch(/No active consent/);
        });

        it('denies when the purpose does not match', async () => {
            putRecord(ctx, 'C1', consent());
            const res = JSON.parse(await cc.validateAccess(ctx, 'P1', 'D1', 'Research study', JSON.stringify(['bloodTest'])));
            expect(res.accessGranted).toBe(false);
            expect(res.reason).toMatch(/No consent matching/);
        });

        it('denies when a requested data type is not covered', async () => {
            putRecord(ctx, 'C1', consent({ dataTypes: ['bloodTest'] }));
            const res = JSON.parse(await cc.validateAccess(ctx, 'P1', 'D1', 'Diabetes treatment', JSON.stringify(['xray'])));
            expect(res.accessGranted).toBe(false);
        });

        it('skips an expired consent', async () => {
            putRecord(ctx, 'C1', consent({ expiryDate: PAST }));
            const res = JSON.parse(await cc.validateAccess(ctx, 'P1', 'D1', 'Diabetes treatment', JSON.stringify(['bloodTest'])));
            expect(res.accessGranted).toBe(false);
        });

        it('denies access to erased data (GDPR Article 17)', async () => {
            putRecord(ctx, 'C1', consent({ dataErased: true }));
            const res = JSON.parse(await cc.validateAccess(ctx, 'P1', 'D1', 'Diabetes treatment', JSON.stringify(['bloodTest'])));
            expect(res.accessGranted).toBe(false);
            expect(res.reason).toMatch(/erased/);
        });

        it('rejects missing parameters', async () => {
            await expect(cc.validateAccess(ctx, 'P1', '', 'Treat', '[]')).rejects.toThrow('Missing required parameters');
        });

        it('rejects invalid requestedDataTypes JSON', async () => {
            await expect(cc.validateAccess(ctx, 'P1', 'D1', 'Treat', 'bad')).rejects.toThrow('Invalid requestedDataTypes format');
        });
    });

    describe('logAccessAttempt', () => {
        it('writes a deterministic, tx-scoped access log entry', async () => {
            const logId = await cc.logAccessAttempt(ctx, 'P1', 'D1', 'Treat', 'granted', 'test');
            expect(logId).toBe('ACCESS_' + ctx.stub.getTxID());
            const stored = JSON.parse(ctx.stub.state.get(logId).toString());
            expect(stored.result).toBe('granted');
            expect(stored.txId).toBe(ctx.stub.getTxID());
            expect(stored.docType).toBe('accessLog');
        });
    });

    describe('requestAccess', () => {
        it('creates a pending access request', async () => {
            const res = JSON.parse(await cc.requestAccess(ctx, 'AR1', 'P1', 'D1', 'Treat', JSON.stringify(['bloodTest']), 'clinical need'));
            expect(res.status).toBe('pending');
            expect(ctx.stub.events.some(e => e.name === 'AccessRequested')).toBe(true);
        });
        it('rejects a duplicate request id', async () => {
            await cc.requestAccess(ctx, 'AR1', 'P1', 'D1', 'Treat', JSON.stringify(['bloodTest']), 'need');
            await expect(cc.requestAccess(ctx, 'AR1', 'P1', 'D1', 'Treat', JSON.stringify(['bloodTest']), 'need'))
                .rejects.toThrow('already exists');
        });
        it('rejects invalid dataTypes JSON', async () => {
            await expect(cc.requestAccess(ctx, 'AR2', 'P1', 'D1', 'Treat', 'bad', 'need'))
                .rejects.toThrow('Invalid dataTypes format');
        });
    });

    describe('access log queries', () => {
        it('queryAccessLogs returns a patient\'s logs', async () => {
            await cc.logAccessAttempt(ctx, 'P1', 'D1', 'Treat', 'granted', 'x');
            const list = JSON.parse(await cc.queryAccessLogs(ctx, 'P1'));
            expect(list.length).toBe(1);
        });
        it('queryAccessLogs honours a date range', async () => {
            putRecord(ctx, 'ACCESS_1', { logId: 'ACCESS_1', patientId: 'P1', timestamp: '2026-06-01T00:00:00.000Z', docType: 'accessLog' });
            const inRange = JSON.parse(await cc.queryAccessLogs(ctx, 'P1', '2026-01-01T00:00:00.000Z', '2026-12-31T00:00:00.000Z'));
            expect(inRange.length).toBe(1);
            const outRange = JSON.parse(await cc.queryAccessLogs(ctx, 'P1', '2027-01-01T00:00:00.000Z', '2027-12-31T00:00:00.000Z'));
            expect(outRange.length).toBe(0);
        });
        it('queryAccessLogsByProvider returns a provider\'s logs', async () => {
            await cc.logAccessAttempt(ctx, 'P1', 'D1', 'Treat', 'granted', 'x');
            const list = JSON.parse(await cc.queryAccessLogsByProvider(ctx, 'D1'));
            expect(list.length).toBe(1);
        });
    });

    describe('third-party access (O5)', () => {
        const TP_PURPOSE = 'Diabetes Clinical Trial NCT12345';
        it('grants purpose-specific, time-limited third-party consent', async () => {
            const res = JSON.parse(await cc.grantThirdPartyAccess(ctx, 'TP1', 'P1', 'R1', TP_PURPOSE, JSON.stringify(['bloodTest']), '30'));
            expect(res.consentType).toBe('THIRD_PARTY');
            expect(res.autoRevoke).toBe(true);
            expect(new Date(res.expiryDate) > new Date(res.grantedAt)).toBe(true);
            expect(ctx.stub.events.some(e => e.name === 'ThirdPartyAccessGranted')).toBe(true);
        });
        it('rejects a non-specific (short) purpose', async () => {
            await expect(cc.grantThirdPartyAccess(ctx, 'TP2', 'P1', 'R1', 'research', JSON.stringify(['bloodTest']), '30'))
                .rejects.toThrow('at least 20 characters');
        });
        it('rejects an out-of-range duration', async () => {
            await expect(cc.grantThirdPartyAccess(ctx, 'TP3', 'P1', 'R1', TP_PURPOSE, JSON.stringify(['bloodTest']), '500'))
                .rejects.toThrow('between 1 and 365');
        });
        it('validates a matching third-party request (scenario 1)', async () => {
            await cc.grantThirdPartyAccess(ctx, 'TP1', 'P1', 'R1', TP_PURPOSE, JSON.stringify(['bloodTest']), '30');
            const res = JSON.parse(await cc.validateThirdPartyAccess(ctx, 'P1', 'R1', TP_PURPOSE, JSON.stringify(['bloodTest'])));
            expect(res.accessGranted).toBe(true);
        });
        it('denies a different purpose (scenario 2)', async () => {
            await cc.grantThirdPartyAccess(ctx, 'TP1', 'P1', 'R1', TP_PURPOSE, JSON.stringify(['bloodTest']), '30');
            const res = JSON.parse(await cc.validateThirdPartyAccess(ctx, 'P1', 'R1', 'A Completely Different Clinical Trial XYZ', JSON.stringify(['bloodTest'])));
            expect(res.accessGranted).toBe(false);
            expect(res.reason).toMatch(/Purpose does not match/);
        });
    });

    describe('AI access (O5)', () => {
        const AI_PURPOSE = 'Diabetic retinopathy screening assistance';
        it('grants AI consent bound to a model version with human review', async () => {
            const res = JSON.parse(await cc.grantAIAccess(ctx, 'AI1', 'P1', 'AISYS1', AI_PURPOSE, JSON.stringify(['imaging']), 'v2.3.1', '7'));
            expect(res.consentType).toBe('AI');
            expect(res.modelVersion).toBe('v2.3.1');
            expect(res.humanReviewRequired).toBe(true);
        });
        it('grants AI access with the human-review flag (scenario 4)', async () => {
            await cc.grantAIAccess(ctx, 'AI1', 'P1', 'AISYS1', AI_PURPOSE, JSON.stringify(['imaging']), 'v2.3.1', '7');
            const res = JSON.parse(await cc.validateAIAccess(ctx, 'P1', 'AISYS1', AI_PURPOSE, JSON.stringify(['imaging']), 'v2.3.1'));
            expect(res.accessGranted).toBe(true);
            expect(res.humanReviewRequired).toBe(true);
        });
        it('denies when the model version does not match', async () => {
            await cc.grantAIAccess(ctx, 'AI1', 'P1', 'AISYS1', AI_PURPOSE, JSON.stringify(['imaging']), 'v2.3.1', '7');
            const res = JSON.parse(await cc.validateAIAccess(ctx, 'P1', 'AISYS1', AI_PURPOSE, JSON.stringify(['imaging']), 'v3.0.0'));
            expect(res.accessGranted).toBe(false);
            expect(res.reason).toMatch(/Model version mismatch/);
        });
    });

    describe('autoRevokeExpiredConsents (O5)', () => {
        it('auto-revokes an expired consent, then access is denied (scenario 3)', async () => {
            putRecord(ctx, 'TPX', { consentId: 'TPX', patientId: 'P1', providerId: 'R1', consentType: 'THIRD_PARTY', purpose: 'Expired Clinical Trial Study ABC', dataTypes: ['bloodTest'], status: 'active', autoRevoke: true, expiryDate: PAST, docType: 'consent' });
            const summary = JSON.parse(await cc.autoRevokeExpiredConsents(ctx));
            expect(summary.revokedCount).toBe(1);
            expect(summary.revoked).toContain('TPX');
            expect(JSON.parse(ctx.stub.state.get('TPX').toString()).status).toBe('auto-revoked');
            const audit = JSON.parse(ctx.stub.state.get(`AUDIT_${ctx.stub.getTxID()}_TPX`).toString());
            expect(audit.eventType).toBe('ConsentAutoRevoked');
            expect(audit.hash).toHaveLength(64);
            const res = JSON.parse(await cc.validateThirdPartyAccess(ctx, 'P1', 'R1', 'Expired Clinical Trial Study ABC', JSON.stringify(['bloodTest'])));
            expect(res.accessGranted).toBe(false);
        });
        it('leaves an unexpired consent active', async () => {
            await cc.grantThirdPartyAccess(ctx, 'TP1', 'P1', 'R1', 'Diabetes Clinical Trial NCT12345', JSON.stringify(['bloodTest']), '30');
            const summary = JSON.parse(await cc.autoRevokeExpiredConsents(ctx));
            expect(summary.revokedCount).toBe(0);
        });
    });

    describe('O5 error paths', () => {
        const TP = 'Diabetes Clinical Trial NCT12345';
        const AIP = 'Diabetic retinopathy screening assistance';
        it('grantThirdPartyAccess rejects missing params', async () => {
            await expect(cc.grantThirdPartyAccess(ctx, '', 'P1', 'R1', TP, '[]', '30')).rejects.toThrow('Missing required parameters');
        });
        it('grantThirdPartyAccess rejects invalid dataTypes JSON', async () => {
            await expect(cc.grantThirdPartyAccess(ctx, 'TPj', 'P1', 'R1', TP, 'bad', '30')).rejects.toThrow('Invalid dataTypes format');
        });
        it('grantThirdPartyAccess rejects a duplicate id', async () => {
            await cc.grantThirdPartyAccess(ctx, 'TPd', 'P1', 'R1', TP, JSON.stringify(['bloodTest']), '30');
            await expect(cc.grantThirdPartyAccess(ctx, 'TPd', 'P1', 'R1', TP, JSON.stringify(['bloodTest']), '30')).rejects.toThrow('already exists');
        });
        it('validateThirdPartyAccess rejects missing params and invalid JSON', async () => {
            await expect(cc.validateThirdPartyAccess(ctx, 'P1', '', TP, '[]')).rejects.toThrow('Missing required parameters');
            await expect(cc.validateThirdPartyAccess(ctx, 'P1', 'R1', TP, 'bad')).rejects.toThrow('Invalid requestedDataTypes format');
        });
        it('validateThirdPartyAccess denies with no consent and when a data type is not covered', async () => {
            const none = JSON.parse(await cc.validateThirdPartyAccess(ctx, 'P1', 'R1', TP, JSON.stringify(['bloodTest'])));
            expect(none.accessGranted).toBe(false);
            await cc.grantThirdPartyAccess(ctx, 'TPc', 'P1', 'R1', TP, JSON.stringify(['bloodTest']), '30');
            const res = JSON.parse(await cc.validateThirdPartyAccess(ctx, 'P1', 'R1', TP, JSON.stringify(['xray'])));
            expect(res.accessGranted).toBe(false);
        });
        it('grantAIAccess rejects missing params, bad duration, invalid JSON and duplicates', async () => {
            await expect(cc.grantAIAccess(ctx, 'AIe', 'P1', 'AISYS1', AIP, '[]', '', '7')).rejects.toThrow('Missing required parameters');
            await expect(cc.grantAIAccess(ctx, 'AIe', 'P1', 'AISYS1', AIP, '[]', 'v1', '0')).rejects.toThrow('between 1 and 365');
            await expect(cc.grantAIAccess(ctx, 'AIe', 'P1', 'AISYS1', AIP, 'bad', 'v1', '7')).rejects.toThrow('Invalid dataTypes format');
            await cc.grantAIAccess(ctx, 'AId', 'P1', 'AISYS1', AIP, JSON.stringify(['imaging']), 'v1', '7');
            await expect(cc.grantAIAccess(ctx, 'AId', 'P1', 'AISYS1', AIP, JSON.stringify(['imaging']), 'v1', '7')).rejects.toThrow('already exists');
        });
        it('validateAIAccess rejects bad input and denies with no consent or uncovered data type', async () => {
            await expect(cc.validateAIAccess(ctx, 'P1', 'AISYS1', AIP, '[]', '')).rejects.toThrow('Missing required parameters');
            await expect(cc.validateAIAccess(ctx, 'P1', 'AISYS1', AIP, 'bad', 'v1')).rejects.toThrow('Invalid requestedDataTypes format');
            const none = JSON.parse(await cc.validateAIAccess(ctx, 'P1', 'AISYS1', AIP, JSON.stringify(['imaging']), 'v1'));
            expect(none.accessGranted).toBe(false);
            await cc.grantAIAccess(ctx, 'AIc', 'P1', 'AISYS1', AIP, JSON.stringify(['imaging']), 'v1', '7');
            const res = JSON.parse(await cc.validateAIAccess(ctx, 'P1', 'AISYS1', AIP, JSON.stringify(['labresults']), 'v1'));
            expect(res.accessGranted).toBe(false);
        });
    });
});
