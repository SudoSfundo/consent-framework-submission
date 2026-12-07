# SonarQube Results (real scan — final)

**Project:** consent-chaincode
**Date:** December 2026 (final version with audit records)
**SonarQube:** Community Build 26.11.0.134175 (Docker)
**Tests:** Jest 29 — 107 tests, 5 suites, all passing

## Coverage (Jest, fed to SonarQube via LCOV)

| Metric | Value |
|---|---|
| Line coverage | 94.9% |
| Branch coverage | 89.3% |
| SonarQube combined coverage | 92.9% |

## SonarQube quality measures

| Metric | Value |
|---|---|
| Lines of code (ncloc) | 1,114 |
| Bugs | 0 |
| Vulnerabilities | 0 |
| Security hotspots | 0 |
| Code smells | 0 |
| Duplicated lines density | 11.9% |
| Reliability rating | A |
| Security rating | A |
| Maintainability rating (SQALE) | A |

## Notes

- **Duplication 11.9%:** the four chaincodes each carry the identical `_txTimestamp(ctx)` and
  `_getAllResults(iterator)` helpers. Each contract is a self-contained deployable unit, so the
  duplication is deliberate and explained in Appendix C.
- **ncloc 1,114:** SonarQube counts non-comment, non-blank lines. Physical line total is ~1,735.
- **0 bugs / 0 vulnerabilities / 0 hotspots / 0 smells:** clean across all four contracts and
  the Chaincode-as-a-Service Dockerfile.
