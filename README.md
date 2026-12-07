# Blockchain-Based Patient Consent Management Framework

## Overview
This repository contains the implementation of a blockchain-based patient consent management framework using **Hyperledger Fabric**. The system addresses healthcare compliance challenges (GDPR, HIPAA, POPIA) through immutable consent records, cryptographic patient control, and automated audit trails.

**Dissertation:** Bachelor of Computing Research NQF8 
**Author:** Sfundo Khumalo  
**Institution:** Belgium Campus iTversity  
**Year:** 2026

## Key Features
- **Patient-Centric Control**: Cryptographic consent operations (grant, revoke, erasure)
- **Third-Party Access Management**: Traceable audit logs for all data access
- **AI Model Integration**: Consent binding for machine learning workflows
- **Compliance Automation**: Pre-transaction validation against GDPR/HIPAA/POPIA
- **Immutable Audit Trail**: Tamper-proof consent history

## Repository Structure
```
.
├── chaincode/                  # Smart contract implementation
│   ├── consent.js             # Main chaincode logic
│   ├── consent.test.js        # Jest test suite (107 tests)
│   └── SONARQUBE_RESULTS.md   # Code quality metrics
├── perf/                       # Performance testing
│   ├── loadtest.js            # Load testing script
│   ├── PERFORMANCE_RESULTS.txt # Benchmark results
│   └── SCENARIO_EVIDENCE.txt  # Functional test logs
├── diagrams/                   # Architecture diagrams
│   └── ALL_DIAGRAMS_MERMAID.md
├── docker-compose.yml          # Fabric network configuration
├── RUNBOOK.md                  # Deployment instructions
└── README.md                   # This file
```

## Technical Implementation

### Smart Contract (chaincode/consent.js)
- **Language**: JavaScript (Node.js)
- **Platform**: Hyperledger Fabric 2.5
- **Test Coverage**: 94.9% line coverage, 89.3% branch coverage
- **Lines of Code**: 1,114 LOC
- **Test Suite**: 107 unit tests (Jest)

### Network Architecture
- **Consensus**: Raft ordering service
- **Organizations**: 2 (Org1: Hospital, Org2: Research Institute)
- **Peers**: 1 peer per organization
- **State Database**: CouchDB for rich queries
- **Deployment Model**: Chaincode-as-a-Service (CCAAS)

### Performance Characteristics
- **Throughput**: 22-45 TPS (varies with concurrency)
- **Latency**: 899ms - 2,837ms (p50, varies with load)
- **Resource Profile**: <3% CPU, <122 MiB memory (peer process)
- **Test Scale**: 9,000+ transactions across 3 configurations
- **Error Rate**: 0% (all transactions succeeded)

## Getting Started

### Prerequisites
- Docker & Docker Compose
- Node.js 20+ (for chaincode runtime)
- Hyperledger Fabric 2.5 binaries
- WSL2 (if running on Windows)

### Deployment
See `RUNBOOK.md` for detailed deployment instructions.

Quick start:
```bash
# Start Fabric network
docker-compose up -d

# Deploy chaincode (CCAAS model)
# Follow steps in RUNBOOK.md

# Run performance tests
cd perf
node loadtest.js
```

### Running Tests
```bash
cd chaincode
npm install
npm test                # Run all 107 tests
npm run test:coverage   # Generate coverage report
```

## Evidence Files

### PERFORMANCE_RESULTS.txt
Benchmark results from load testing:
- 3 concurrency levels (20, 50, 100)
- 1,000 transactions per configuration
- Resource monitoring (CPU, memory)
- Latency percentiles (p50, p95, p99)

### SCENARIO_EVIDENCE.txt
Functional test execution logs demonstrating:
- Consent erasure workflow (GDPR Article 17)
- Third-party access with audit trails
- AI model consent binding
- Compliance pre-checks (rejection scenarios)

### SONARQUBE_RESULTS.md
Static code analysis metrics:
- 107 unit tests (all passing)
- 94.9% line coverage, 89.3% branch coverage
- Code quality assessment

## Research Context
This implementation supports a dissertation investigating:
- **RQ1**: How can blockchain ensure tamper-proof consent records?
- **RQ2**: What are the performance trade-offs in blockchain-based consent systems?
- **RQ3**: How can smart contracts automate compliance validation?

**Key Findings:**
- Achieved 22-45 TPS with sub-3-second latency
- Demonstrated zero data loss through 9,000+ transactions
- Validated compliance automation for GDPR/HIPAA/POPIA
- Resource footprint suitable for healthcare settings (<3% CPU)

## Compliance Features

### GDPR Implementation
- **Article 7**: Cryptographic consent records
- **Article 17**: Right to erasure (tombstone mechanism)
- **Article 15**: Audit trail queries for data subject access

### HIPAA Alignment
- Access control through MSP (Membership Service Provider)
- Audit logs for all PHI access
- Tamper-evident consent history

### POPIA Compliance
- Purpose limitation through consent scopes
- Processing conditions validation
- Data subject rights enforcement

## Limitations
- Single-channel deployment (not multi-channel tested)
- Simulated workload (not production patient data)
- Performance measured in controlled environment
- Off-chain storage integration designed but not implemented

## Future Work
- Integration with FHIR-compliant EHR systems
- Multi-channel architecture for organizational boundaries
- Advanced cryptographic schemes (ZKP, homomorphic encryption)
- Mobile patient portal development

## License
MIT License

Copyright (c) 2026 Sfundo Khumalo, Belgium Campus iTversity

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Citation
If you use this work, please cite:
```
Khumalo, S. (2026). Blockchain-Based Patient Consent Management Framework.
Bachelor of Computing NQF8 Research Dissertation, Belgium Campus iTversity.
```

## Contact
**Author**: Sfundo Khumalo  
**Institution**: Belgium Campus iTversity  
**GitHub**: https://github.com/SudoSfundo/Portfolio

## Acknowledgments
- Hyperledger Fabric community
- Hellen Machingauta, Dissertation Supervisor
- Belgium Campus iTversity Department of Computer Science
