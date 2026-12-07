/**
 * TypeScript type definitions for the consent management system
 * Based on FHIR R4 Consent resource specification
 */

export type ConsentStatus = 'ACTIVE' | 'REVOKED' | 'EXPIRED' | 'DRAFT';

export type ConsentPurpose = 
  | 'TREAT'        // Treatment
  | 'RESEARCH'     // Clinical research
  | 'AI_TRAINING'  // AI model training
  | 'INSURANCE'    // Insurance claims
  | 'PUBLIC_HEALTH'; // Public health reporting

export interface Consent {
  consentId: string;
  patientId: string;
  patientName: string;
  providerId: string;
  providerName: string;
  status: ConsentStatus;
  purposes: ConsentPurpose[];
  dataCategories: string[];
  grantedAt: string; // ISO 8601
  expiresAt: string; // ISO 8601
  revokedAt?: string;
  blockchainTxId: string;
  version: number;
}

export interface AuditLogEntry {
  logId: string;
  timestamp: string;
  actor: string;
  actorName: string;
  action: 'GRANT' | 'VALIDATE' | 'REVOKE' | 'ACCESS';
  consentId: string;
  details: string;
  ipAddress: string;
  blockchainTxId: string;
}

export interface ComplianceMetrics {
  hipaaCompliance: {
    uniqueUserID: boolean;
    automaticLogoff: boolean;
    encryption: boolean;
    auditControls: boolean;
  };
  gdprCompliance: {
    consentExpiration: boolean;
    purposeLimitation: boolean;
    dataMinimization: boolean;
    erasureHandling: boolean;
  };
  overallScore: number;
  validationTime: number; // seconds
  lastChecked: string;
}
