/**
 * Mock data for demonstration purposes
 * In production, this would come from the blockchain via API
 */

import { Consent, AuditLogEntry, ComplianceMetrics } from '../types/Consent';

export const mockConsents: Consent[] = [
  {
    consentId: 'consent-001',
    patientId: 'patient-123',
    patientName: 'John Doe',
    providerId: 'provider-001',
    providerName: 'Dr. Sarah Smith - Cardiology',
    status: 'ACTIVE',
    purposes: ['TREAT'],
    dataCategories: ['Vitals', 'Lab Results', 'Medications'],
    grantedAt: '2026-11-01T10:00:00Z',
    expiresAt: '2027-11-01T10:00:00Z',
    blockchainTxId: '0xabc123def456789012345678901234567890123456789012345678901234',
    version: 1
  },
  {
    consentId: 'consent-002',
    patientId: 'patient-123',
    patientName: 'John Doe',
    providerId: 'provider-002',
    providerName: 'Dr. Michael Johnson - Research Lab',
    status: 'ACTIVE',
    purposes: ['RESEARCH'],
    dataCategories: ['Anonymized Lab Results', 'Demographics'],
    grantedAt: '2026-10-15T14:30:00Z',
    expiresAt: '2027-10-15T14:30:00Z',
    blockchainTxId: '0xdef789abc012345678901234567890123456789012345678901234567890',
    version: 1
  },
  {
    consentId: 'consent-003',
    patientId: 'patient-123',
    patientName: 'John Doe',
    providerId: 'provider-003',
    providerName: 'HealthAI Systems',
    status: 'ACTIVE',
    purposes: ['AI_TRAINING'],
    dataCategories: ['De-identified Medical Records'],
    grantedAt: '2026-09-20T09:00:00Z',
    expiresAt: '2027-09-20T09:00:00Z',
    blockchainTxId: '0x123456789abcdef0123456789abcdef0123456789abcdef0123456789abc',
    version: 1
  },
  {
    consentId: 'consent-004',
    patientId: 'patient-123',
    patientName: 'John Doe',
    providerId: 'provider-004',
    providerName: 'Dr. Emily Chen - Neurology',
    status: 'REVOKED',
    purposes: ['TREAT'],
    dataCategories: ['All Medical Records'],
    grantedAt: '2025-06-10T11:20:00Z',
    expiresAt: '2026-06-10T11:20:00Z',
    revokedAt: '2026-11-03T16:45:00Z',
    blockchainTxId: '0x456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    version: 2
  }
];

export const mockAuditLog: AuditLogEntry[] = [
  {
    logId: 'log-001',
    timestamp: '2026-11-04T09:15:00Z',
    actor: 'provider-001',
    actorName: 'Dr. Sarah Smith',
    action: 'ACCESS',
    consentId: 'consent-001',
    details: 'Viewed patient vitals and lab results',
    ipAddress: '192.168.1.100',
    blockchainTxId: '0x789abcdef0123456789abcdef0123456789abcdef0123456789abcdef012'
  },
  {
    logId: 'log-002',
    timestamp: '2026-11-03T16:45:00Z',
    actor: 'patient-123',
    actorName: 'John Doe',
    action: 'REVOKE',
    consentId: 'consent-004',
    details: 'Consent revoked by patient',
    ipAddress: '192.168.1.50',
    blockchainTxId: '0xabcdef0123456789abcdef0123456789abcdef0123456789abcdef012345'
  },
  {
    logId: 'log-003',
    timestamp: '2026-11-01T10:00:00Z',
    actor: 'patient-123',
    actorName: 'John Doe',
    action: 'GRANT',
    consentId: 'consent-001',
    details: 'New consent granted to Dr. Sarah Smith',
    ipAddress: '192.168.1.50',
    blockchainTxId: '0xabc123def456789012345678901234567890123456789012345678901234'
  },
  {
    logId: 'log-004',
    timestamp: '2026-10-28T14:20:00Z',
    actor: 'provider-001',
    actorName: 'Dr. Sarah Smith',
    action: 'VALIDATE',
    consentId: 'consent-001',
    details: 'Validated consent before accessing records',
    ipAddress: '192.168.1.100',
    blockchainTxId: '0xdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789'
  }
];

export const mockComplianceMetrics: ComplianceMetrics = {
  hipaaCompliance: {
    uniqueUserID: true,
    automaticLogoff: true,
    encryption: true,
    auditControls: true
  },
  gdprCompliance: {
    consentExpiration: true,
    purposeLimitation: true,
    dataMinimization: true,
    erasureHandling: true
  },
  overallScore: 100,
  validationTime: 12, // seconds
  lastChecked: '2026-11-04T10:30:00Z'
};

// Helper function to simulate API delay
export const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
