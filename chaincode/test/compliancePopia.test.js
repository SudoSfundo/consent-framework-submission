'use strict';

const CompliancePolicyContract = require('../compliancePolicy');
const { newContext } = require('./mockStub');

const GOOD = { patientId: 'P1', providerId: 'D1', purpose: 'Diabetes treatment', dataTypes: ['bloodTest'], expiryDate: '2030-01-01T00:00:00.000Z' };

describe('CompliancePolicyContract - POPIA policy', () => {
    let cc, ctx;
    beforeEach(async () => { cc = new CompliancePolicyContract(); ctx = newContext(); await cc.initLedger(ctx); });

    it('initLedger creates the POPIA default policy alongside GDPR and HIPAA', () => {
        expect(ctx.stub.state.has('POPIA_DEFAULT')).toBe(true);
        expect(ctx.stub.state.has('GDPR_DEFAULT')).toBe(true);
        expect(ctx.stub.state.has('HIPAA_DEFAULT')).toBe(true);
    });

    it('accepts a consent that identifies both parties and specifies purpose and data scope', async () => {
        const res = JSON.parse(await cc.validateConsent(ctx, JSON.stringify(GOOD), 'POPIA'));
        expect(res.isCompliant).toBe(true);
        expect(res.violations).toEqual([]);
    });

    it('flags a missing responsible party (section 8)', async () => {
        const res = JSON.parse(await cc.validateConsent(ctx, JSON.stringify({ ...GOOD, providerId: '' }), 'POPIA'));
        expect(res.isCompliant).toBe(false);
        expect(res.violations.map(v => v.ruleId)).toContain('POPIA_1');
    });

    it('flags a missing purpose or data scope (section 11)', async () => {
        const noPurpose = JSON.parse(await cc.validateConsent(ctx, JSON.stringify({ ...GOOD, purpose: ' ' }), 'POPIA'));
        expect(noPurpose.violations.map(v => v.ruleId)).toContain('POPIA_2');
        const noScope = JSON.parse(await cc.validateConsent(ctx, JSON.stringify({ ...GOOD, dataTypes: [] }), 'POPIA'));
        expect(noScope.violations.map(v => v.ruleId)).toContain('POPIA_2');
    });
});
