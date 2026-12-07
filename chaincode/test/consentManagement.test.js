'use strict';

const ConsentManagementContract = require('../consentManagement');
const { newContext, putRecord } = require('./mockStub');

const DT = JSON.stringify(['bloodTest', 'prescription']);
const FUTURE = '2030-01-01T00:00:00.000Z';
const PTR = 'couchdb://offchain/patient-P1-record-001';
const HASH = 'abc123def456';

function activeConsent(overrides = {}) {
    return Object.assign({
        consentId: 'C1',
        patientId: 'P1',
        providerId: 'D1',
        purpose: 'Diabetes treatment',
        dataTypes: ['bloodTest', 'prescription'],
        expiryDate: FUTURE,
        offChainPointer: PTR,
        dataHash: HASH,
        version: 1,
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        docType: 'consent'
    }, overrides);
}

describe('ConsentManagementContract', () => {
    let cc, ctx;
    beforeEach(() => { cc = new ConsentManagementContract(); ctx = newContext(); });

    describe('initLedger', () => {
        it('runs without error', async () => {
            await expect(cc.initLedger(ctx)).resolves.toBeUndefined();
        });
    });

    describe('createConsent', () => {
        it('creates an active consent with offChainPointer, dataHash, version and emits an event', async () => {
            const res = await cc.createConsent(ctx, 'C1', 'P1', 'D1', 'Diabetes treatment', DT, FUTURE, PTR, HASH);
            const obj = JSON.parse(res);
            expect(obj.status).toBe('active');
            expect(obj.docType).toBe('consent');
            expect(obj.dataTypes).toEqual(['bloodTest', 'prescription']);
            expect(obj.offChainPointer).toBe(PTR);
            expect(obj.dataHash).toBe(HASH);
            expect(obj.version).toBe(1);
            expect(ctx.stub.state.has('C1')).toBe(true);
            expect(ctx.stub.events.some(e => e.name === 'ConsentCreated')).toBe(true);
        });

        it('writes an on-chain audit record in the same transaction', async () => {
            await cc.createConsent(ctx, 'C1', 'P1', 'D1', 'Diabetes treatment', DT, FUTURE, PTR, HASH);
            const auditKey = `AUDIT_${ctx.stub.getTxID()}`;
            expect(ctx.stub.state.has(auditKey)).toBe(true);
            const audit = JSON.parse(ctx.stub.state.get(auditKey).toString());
            expect(audit.eventType).toBe('ConsentCreated');
            expect(audit.entityId).toBe('C1');
            expect(audit.actorId).toBe('P1');
            expect(audit.docType).toBe('auditLog');
        });

        it('writes an audit record that AuditLogContract.verifyAuditLog accepts', async () => {
            const AuditLogContract = require('../auditLog');
            await cc.createConsent(ctx, 'C1', 'P1', 'D1', 'Diabetes treatment', DT, FUTURE, PTR, HASH);
            const res = JSON.parse(await new AuditLogContract().verifyAuditLog(ctx, `AUDIT_${ctx.stub.getTxID()}`));
            expect(res.isValid).toBe(true);
        });

        it('uses the transaction timestamp (deterministic createdAt)', async () => {
            const a = JSON.parse(await cc.createConsent(ctx, 'C1', 'P1', 'D1', 'Treat', DT, FUTURE));
            const ctx2 = newContext();
            const b = JSON.parse(await cc.createConsent(ctx2, 'C2', 'P1', 'D1', 'Treat', DT, FUTURE));
            expect(a.createdAt).toBe(b.createdAt);
            expect(a.createdAt).toBe(a.updatedAt);
        });

        it('stores empty string for offChainPointer and dataHash when omitted', async () => {
            const obj = JSON.parse(await cc.createConsent(ctx, 'C1', 'P1', 'D1', 'Diabetes treatment', DT, FUTURE));
            expect(obj.offChainPointer).toBe('');
            expect(obj.dataHash).toBe('');
        });

        it('rejects missing required parameters', async () => {
            await expect(cc.createConsent(ctx, 'C1', '', 'D1', 'Treat', DT, FUTURE))
                .rejects.toThrow('Missing required parameters');
        });

        it('rejects a duplicate consent id', async () => {
            await cc.createConsent(ctx, 'C1', 'P1', 'D1', 'Diabetes treatment', DT, FUTURE);
            await expect(cc.createConsent(ctx, 'C1', 'P1', 'D1', 'Diabetes treatment', DT, FUTURE))
                .rejects.toThrow('already exists');
        });

        it('rejects invalid dataTypes JSON', async () => {
            await expect(cc.createConsent(ctx, 'C1', 'P1', 'D1', 'Treat', 'not-json', FUTURE))
                .rejects.toThrow('Invalid dataTypes format');
        });

        it('rejects consent with empty purpose (GDPR compliance pre-check)', async () => {
            await expect(cc.createConsent(ctx, 'C1', 'P1', 'D1', '   ', DT, FUTURE))
                .rejects.toThrow('Compliance violation (GDPR)');
        });

        it('rejects consent with empty dataTypes (GDPR compliance pre-check)', async () => {
            await expect(cc.createConsent(ctx, 'C1', 'P1', 'D1', 'Diabetes treatment', '[]', FUTURE))
                .rejects.toThrow('Compliance violation (GDPR)');
        });

        it('rejects consent with no expiryDate (GDPR compliance pre-check)', async () => {
            await expect(cc.createConsent(ctx, 'C1', 'P1', 'D1', 'Diabetes treatment', DT, ''))
                .rejects.toThrow('Compliance violation (GDPR)');
        });
    });

    describe('queryConsent / consentExists', () => {
        it('returns a stored consent', async () => {
            putRecord(ctx, 'C1', activeConsent());
            const obj = JSON.parse(await cc.queryConsent(ctx, 'C1'));
            expect(obj.patientId).toBe('P1');
        });
        it('throws for a missing consent', async () => {
            await expect(cc.queryConsent(ctx, 'NOPE')).rejects.toThrow('does not exist');
        });
        it('reports existence correctly', async () => {
            putRecord(ctx, 'C1', activeConsent());
            expect(await cc.consentExists(ctx, 'C1')).toBeTruthy();
            expect(await cc.consentExists(ctx, 'X')).toBeFalsy();
        });
    });

    describe('revokeConsent', () => {
        it('revokes an active consent by the owning patient', async () => {
            putRecord(ctx, 'C1', activeConsent());
            const obj = JSON.parse(await cc.revokeConsent(ctx, 'C1', 'P1'));
            expect(obj.status).toBe('revoked');
            expect(obj.revokedAt).toBeTruthy();
            expect(ctx.stub.events.some(e => e.name === 'ConsentRevoked')).toBe(true);
            const audit = JSON.parse(ctx.stub.state.get(`AUDIT_${ctx.stub.getTxID()}`).toString());
            expect(audit.eventType).toBe('ConsentRevoked');
            expect(audit.actorId).toBe('P1');
        });
        it('rejects a non-owner', async () => {
            putRecord(ctx, 'C1', activeConsent());
            await expect(cc.revokeConsent(ctx, 'C1', 'OTHER')).rejects.toThrow('Unauthorized');
        });
        it('rejects an already-revoked consent', async () => {
            putRecord(ctx, 'C1', activeConsent({ status: 'revoked' }));
            await expect(cc.revokeConsent(ctx, 'C1', 'P1')).rejects.toThrow('already revoked');
        });
        it('throws for a missing consent', async () => {
            await expect(cc.revokeConsent(ctx, 'X', 'P1')).rejects.toThrow('does not exist');
        });
    });

    describe('updateConsent', () => {
        it('updates allowed fields', async () => {
            putRecord(ctx, 'C1', activeConsent());
            const updates = JSON.stringify({ purpose: 'Updated purpose', expiryDate: '2031-01-01T00:00:00.000Z' });
            const obj = JSON.parse(await cc.updateConsent(ctx, 'C1', 'P1', updates));
            expect(obj.purpose).toBe('Updated purpose');
            expect(obj.expiryDate).toBe('2031-01-01T00:00:00.000Z');
        });
        it('increments the version, updates data types and writes an audit record', async () => {
            putRecord(ctx, 'C1', activeConsent());
            const updates = JSON.stringify({ dataTypes: ['xray'] });
            const obj = JSON.parse(await cc.updateConsent(ctx, 'C1', 'P1', updates));
            expect(obj.version).toBe(2);
            expect(obj.dataTypes).toEqual(['xray']);
            const audit = JSON.parse(ctx.stub.state.get(`AUDIT_${ctx.stub.getTxID()}`).toString());
            expect(audit.eventType).toBe('ConsentUpdated');
            expect(audit.metadata.changedFields).toEqual(['dataTypes']);
            expect(audit.metadata.version).toBe(2);
        });
        it('treats a record with no version as version 1 and moves it to 2', async () => {
            const legacy = activeConsent(); delete legacy.version;
            putRecord(ctx, 'C1', legacy);
            const obj = JSON.parse(await cc.updateConsent(ctx, 'C1', 'P1', JSON.stringify({ purpose: 'New purpose' })));
            expect(obj.version).toBe(2);
        });
        it('rejects a non-owner', async () => {
            putRecord(ctx, 'C1', activeConsent());
            await expect(cc.updateConsent(ctx, 'C1', 'OTHER', '{}')).rejects.toThrow('Unauthorized');
        });
        it('rejects updating a revoked consent', async () => {
            putRecord(ctx, 'C1', activeConsent({ status: 'revoked' }));
            await expect(cc.updateConsent(ctx, 'C1', 'P1', '{}')).rejects.toThrow('Cannot update revoked consent');
        });
        it('rejects invalid updates JSON', async () => {
            putRecord(ctx, 'C1', activeConsent());
            await expect(cc.updateConsent(ctx, 'C1', 'P1', 'bad')).rejects.toThrow('Invalid updates format');
        });
        it('throws for a missing consent', async () => {
            await expect(cc.updateConsent(ctx, 'X', 'P1', '{}')).rejects.toThrow('does not exist');
        });
    });

    describe('markDataErased (GDPR Article 17)', () => {
        it('marks erased, revokes, and writes an on-chain audit record', async () => {
            putRecord(ctx, 'C1', activeConsent());
            const obj = JSON.parse(await cc.markDataErased(ctx, 'C1', 'P1'));
            expect(obj.dataErased).toBe(true);
            expect(obj.erasureDate).toBeTruthy();
            expect(obj.status).toBe('revoked');
            expect(ctx.stub.events.some(e => e.name === 'DataErased')).toBe(true);
            // On-chain audit record
            const auditKey = `AUDIT_${ctx.stub.getTxID()}`;
            expect(ctx.stub.state.has(auditKey)).toBe(true);
            const audit = JSON.parse(ctx.stub.state.get(auditKey).toString());
            expect(audit.eventType).toBe('DATA_ERASED');
            expect(audit.metadata.legalBasis).toMatch(/Article 17/);
            expect(audit.docType).toBe('auditLog');
        });
        it('rejects a non-owner', async () => {
            putRecord(ctx, 'C1', activeConsent());
            await expect(cc.markDataErased(ctx, 'C1', 'OTHER')).rejects.toThrow('Unauthorized');
        });
        it('throws for a missing consent', async () => {
            await expect(cc.markDataErased(ctx, 'X', 'P1')).rejects.toThrow('does not exist');
        });
    });

    describe('queries', () => {
        it('queryConsentsByPatient returns only that patient', async () => {
            putRecord(ctx, 'C1', activeConsent({ consentId: 'C1', patientId: 'P1' }));
            putRecord(ctx, 'C2', activeConsent({ consentId: 'C2', patientId: 'P2' }));
            const list = JSON.parse(await cc.queryConsentsByPatient(ctx, 'P1'));
            expect(list.length).toBe(1);
            expect(list[0].Record.patientId).toBe('P1');
        });
        it('queryActiveConsentsByProvider returns only active for the provider', async () => {
            putRecord(ctx, 'C1', activeConsent({ consentId: 'C1', providerId: 'D1', status: 'active' }));
            putRecord(ctx, 'C2', activeConsent({ consentId: 'C2', providerId: 'D1', status: 'revoked' }));
            const list = JSON.parse(await cc.queryActiveConsentsByProvider(ctx, 'D1'));
            expect(list.length).toBe(1);
        });
        it('getConsentHistory returns the stored record history', async () => {
            putRecord(ctx, 'C1', activeConsent());
            const hist = JSON.parse(await cc.getConsentHistory(ctx, 'C1'));
            expect(Array.isArray(hist)).toBe(true);
            expect(hist.length).toBe(1);
        });
    });
});
