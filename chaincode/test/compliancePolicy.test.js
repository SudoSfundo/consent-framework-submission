'use strict';

const CompliancePolicyContract = require('../compliancePolicy');
const { newContext, putRecord } = require('./mockStub');

const FUTURE = '2030-01-01T00:00:00.000Z';
const PAST = '2000-01-01T00:00:00.000Z';

function consent(overrides = {}) {
    return Object.assign({
        consentId: 'C1',
        patientId: 'P1',
        providerId: 'D1',
        purpose: 'Diabetes treatment',
        dataTypes: ['bloodTest'],
        expiryDate: FUTURE,
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z',
        docType: 'consent'
    }, overrides);
}

describe('CompliancePolicyContract', () => {
    let cc, ctx;
    beforeEach(async () => {
        cc = new CompliancePolicyContract();
        ctx = newContext();
        await cc.initLedger(ctx); // seeds GDPR_DEFAULT and HIPAA_DEFAULT
    });

    describe('initLedger', () => {
        it('seeds default GDPR and HIPAA policies', () => {
            expect(ctx.stub.state.has('GDPR_DEFAULT')).toBe(true);
            expect(ctx.stub.state.has('HIPAA_DEFAULT')).toBe(true);
        });
    });

    describe('validateConsent (GDPR)', () => {
        it('passes a complete consent', async () => {
            const res = JSON.parse(await cc.validateConsent(ctx, JSON.stringify(consent()), 'GDPR'));
            expect(res.isCompliant).toBe(true);
            expect(res.violations).toHaveLength(0);
        });
        it('flags a missing purpose', async () => {
            const res = JSON.parse(await cc.validateConsent(ctx, JSON.stringify(consent({ purpose: '' })), 'GDPR'));
            expect(res.isCompliant).toBe(false);
            expect(res.violations.some(v => v.ruleId === 'GDPR_4')).toBe(true);
        });
        it('flags missing data types', async () => {
            const res = JSON.parse(await cc.validateConsent(ctx, JSON.stringify(consent({ dataTypes: [] })), 'GDPR'));
            expect(res.violations.some(v => v.ruleId === 'GDPR_3')).toBe(true);
        });
        it('flags a missing expiry date', async () => {
            const c = consent(); delete c.expiryDate;
            const res = JSON.parse(await cc.validateConsent(ctx, JSON.stringify(c), 'GDPR'));
            expect(res.violations.some(v => v.ruleId === 'GDPR_TIME')).toBe(true);
        });
    });

    describe('validateConsent (HIPAA)', () => {
        it('flags missing patient/provider identity', async () => {
            const res = JSON.parse(await cc.validateConsent(ctx, JSON.stringify(consent({ providerId: '' })), 'HIPAA'));
            expect(res.violations.some(v => v.ruleId === 'HIPAA_1')).toBe(true);
        });
        it('flags wildcard data access (minimum necessary)', async () => {
            const res = JSON.parse(await cc.validateConsent(ctx, JSON.stringify(consent({ dataTypes: ['*'] })), 'HIPAA'));
            expect(res.violations.some(v => v.ruleId === 'HIPAA_2')).toBe(true);
        });
    });

    describe('validateConsent (errors)', () => {
        it('throws for an unknown policy type', async () => {
            await expect(cc.validateConsent(ctx, JSON.stringify(consent()), 'UNKNOWN'))
                .rejects.toThrow('Compliance policy UNKNOWN not found');
        });
        it('throws for invalid consent JSON', async () => {
            await expect(cc.validateConsent(ctx, 'bad', 'GDPR')).rejects.toThrow('Invalid consent data format');
        });
    });

    describe('validateAccessRequest', () => {
        it('passes a complete request', async () => {
            const req = { purpose: 'Treatment', justification: 'clinical need for care', dataTypes: ['bloodTest'] };
            const res = JSON.parse(await cc.validateAccessRequest(ctx, JSON.stringify(req)));
            expect(res.isCompliant).toBe(true);
        });
        it('flags a short justification and missing fields', async () => {
            const req = { purpose: '', justification: 'short', dataTypes: [] };
            const res = JSON.parse(await cc.validateAccessRequest(ctx, JSON.stringify(req)));
            expect(res.isCompliant).toBe(false);
            expect(res.violations.length).toBeGreaterThanOrEqual(3);
        });
        it('rejects invalid JSON', async () => {
            await expect(cc.validateAccessRequest(ctx, 'bad')).rejects.toThrow('Invalid access request data format');
        });
    });

    describe('evaluateDataRetention', () => {
        it('flags an expired but still-active consent', async () => {
            putRecord(ctx, 'C1', consent({ expiryDate: PAST, status: 'active' }));
            const res = JSON.parse(await cc.evaluateDataRetention(ctx, 'C1'));
            expect(res.isCompliant).toBe(false);
            expect(res.violations.some(v => v.severity === 'high')).toBe(true);
        });
        it('flags a consent older than the retention policy', async () => {
            putRecord(ctx, 'C1', consent({ createdAt: '2010-01-01T00:00:00.000Z', status: 'active' }));
            const res = JSON.parse(await cc.evaluateDataRetention(ctx, 'C1'));
            expect(res.violations.some(v => v.severity === 'medium')).toBe(true);
        });
        it('passes a current consent', async () => {
            putRecord(ctx, 'C1', consent({ createdAt: '2026-06-01T00:00:00.000Z', status: 'active' }));
            const res = JSON.parse(await cc.evaluateDataRetention(ctx, 'C1'));
            expect(res.isCompliant).toBe(true);
        });
        it('throws for a missing consent', async () => {
            await expect(cc.evaluateDataRetention(ctx, 'X')).rejects.toThrow('does not exist');
        });
    });

    describe('generateComplianceReport', () => {
        it('counts compliant and non-compliant consents', async () => {
            putRecord(ctx, 'C1', consent({ consentId: 'C1', createdAt: '2026-06-01T00:00:00.000Z' }));
            putRecord(ctx, 'C2', consent({ consentId: 'C2', purpose: '', createdAt: '2026-06-02T00:00:00.000Z' }));
            const report = JSON.parse(await cc.generateComplianceReport(ctx, 'GDPR', '2026-01-01T00:00:00.000Z', '2026-12-31T00:00:00.000Z'));
            expect(report.summary.totalConsents).toBe(2);
            expect(report.summary.compliantConsents).toBe(1);
            expect(report.summary.nonCompliantConsents).toBe(1);
        });
    });

    describe('createCompliancePolicy / queryCompliancePolicy', () => {
        it('creates and reads back a custom policy', async () => {
            await cc.createCompliancePolicy(ctx, 'CUSTOM_1', 'CUSTOM', JSON.stringify([{ ruleId: 'R1', name: 'x' }]));
            const p = JSON.parse(await cc.queryCompliancePolicy(ctx, 'CUSTOM_1'));
            expect(p.policyType).toBe('CUSTOM');
        });
        it('rejects a duplicate policy id', async () => {
            await expect(cc.createCompliancePolicy(ctx, 'GDPR_DEFAULT', 'GDPR', '[]')).rejects.toThrow('already exists');
        });
        it('rejects invalid rules JSON', async () => {
            await expect(cc.createCompliancePolicy(ctx, 'CUSTOM_2', 'CUSTOM', 'bad')).rejects.toThrow('Invalid rules format');
        });
        it('throws when reading a missing policy', async () => {
            await expect(cc.queryCompliancePolicy(ctx, 'NOPE')).rejects.toThrow('does not exist');
        });
    });
});
