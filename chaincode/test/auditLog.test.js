'use strict';

const AuditLogContract = require('../auditLog');
const { newContext, putRecord } = require('./mockStub');

describe('AuditLogContract', () => {
    let cc, ctx;
    beforeEach(() => { cc = new AuditLogContract(); ctx = newContext(); });

    describe('createAuditLog', () => {
        it('creates an audit entry with a deterministic id and hash', async () => {
            const res = JSON.parse(await cc.createAuditLog(ctx, 'CONSENT_CREATED', 'C1', 'P1', JSON.stringify({ patientId: 'P1' })));
            expect(res.logId).toBe('AUDIT_' + ctx.stub.getTxID());
            expect(res.eventType).toBe('CONSENT_CREATED');
            expect(typeof res.hash).toBe('string');
            expect(res.hash.length).toBe(64); // SHA-256 hex
            expect(ctx.stub.events.some(e => e.name === 'AuditLogCreated')).toBe(true);
        });
        it('works without metadata', async () => {
            const res = JSON.parse(await cc.createAuditLog(ctx, 'ACTION', 'E1', 'A1', ''));
            expect(res.metadata).toEqual({});
        });
        it('rejects missing parameters', async () => {
            await expect(cc.createAuditLog(ctx, '', 'E1', 'A1', '')).rejects.toThrow('Missing required parameters');
        });
        it('rejects invalid metadata JSON', async () => {
            await expect(cc.createAuditLog(ctx, 'ACTION', 'E1', 'A1', 'bad')).rejects.toThrow('Invalid metadata format');
        });
    });

    describe('verifyAuditLog', () => {
        it('verifies an untampered entry as valid', async () => {
            const created = JSON.parse(await cc.createAuditLog(ctx, 'ACTION', 'E1', 'A1', ''));
            const res = JSON.parse(await cc.verifyAuditLog(ctx, created.logId));
            expect(res.isValid).toBe(true);
        });
        it('detects a tampered entry', async () => {
            const created = JSON.parse(await cc.createAuditLog(ctx, 'ACTION', 'E1', 'A1', ''));
            const tampered = Object.assign({}, created, { actorId: 'HACKER' }); // hash now stale
            putRecord(ctx, created.logId, tampered);
            const res = JSON.parse(await cc.verifyAuditLog(ctx, created.logId));
            expect(res.isValid).toBe(false);
        });
        it('throws for a missing entry', async () => {
            await expect(cc.verifyAuditLog(ctx, 'NOPE')).rejects.toThrow('does not exist');
        });
    });

    describe('queries', () => {
        beforeEach(() => {
            putRecord(ctx, 'AUDIT_1', { logId: 'AUDIT_1', eventType: 'CONSENT_CREATED', entityId: 'C1', actorId: 'P1', timestamp: '2026-06-01T00:00:00.000Z', metadata: { patientId: 'P1' }, docType: 'auditLog' });
            putRecord(ctx, 'AUDIT_2', { logId: 'AUDIT_2', eventType: 'DATA_ACCESSED', entityId: 'C1', actorId: 'D1', timestamp: '2026-06-02T00:00:00.000Z', metadata: { patientId: 'P1' }, docType: 'auditLog' });
        });
        it('queryAuditLogsByEntity', async () => {
            const list = JSON.parse(await cc.queryAuditLogsByEntity(ctx, 'C1'));
            expect(list.length).toBe(2);
        });
        it('queryAuditLogsByActor', async () => {
            const list = JSON.parse(await cc.queryAuditLogsByActor(ctx, 'P1'));
            expect(list.length).toBe(1);
        });
        it('queryAuditLogsByEventType', async () => {
            const list = JSON.parse(await cc.queryAuditLogsByEventType(ctx, 'DATA_ACCESSED'));
            expect(list.length).toBe(1);
        });
        it('queryAuditLogsByDateRange', async () => {
            const list = JSON.parse(await cc.queryAuditLogsByDateRange(ctx, '2026-06-01T00:00:00.000Z', '2026-06-01T23:59:59.000Z'));
            expect(list.length).toBe(1);
        });
        it('getComplianceReport aggregates events for a patient', async () => {
            const report = JSON.parse(await cc.getComplianceReport(ctx, 'P1', '2026-01-01T00:00:00.000Z', '2026-12-31T00:00:00.000Z'));
            expect(report.totalEvents).toBeGreaterThanOrEqual(1);
            expect(report.reportId).toBe('REPORT_' + ctx.stub.getTxID());
            expect(report.eventBreakdown).toBeDefined();
        });
        it('searchAuditLogs filters by criteria', async () => {
            const list = JSON.parse(await cc.searchAuditLogs(ctx, JSON.stringify({ actorId: 'D1' })));
            expect(list.length).toBe(1);
        });
        it('searchAuditLogs rejects invalid criteria JSON', async () => {
            await expect(cc.searchAuditLogs(ctx, 'bad')).rejects.toThrow('Invalid search criteria format');
        });
    });
});
