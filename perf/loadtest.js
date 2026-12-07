/**
 * Load test for the consent chaincode (real throughput/latency measurement).
 *
 * Submits createConsent transactions against a deployed Hyperledger Fabric network
 * using the Fabric Gateway SDK, with a fixed concurrency, and reports throughput
 * (TPS) and latency percentiles. submitTransaction waits for the transaction to be
 * committed, so the numbers are end-to-end (endorse + order + commit).
 *
 * Configuration is read from environment variables (see README). Run:
 *   npm install
 *   node loadtest.js
 */
'use strict';

const grpc = require('@grpc/grpc-js');
const { connect, signers } = require('@hyperledger/fabric-gateway');
const crypto = require('crypto');
const fs = require('fs');

const cfg = {
    endpoint:     process.env.PEER_ENDPOINT   || 'localhost:7051',
    hostAlias:    process.env.PEER_HOST_ALIAS || 'peer0.org1.example.com',
    tlsCertPath:  process.env.TLS_CERT_PATH,     // peer TLS CA cert (tlsca .pem)
    certPath:     process.env.CERT_PATH,         // user signcert .pem
    keyPath:      process.env.KEY_PATH,          // user private key .pem
    mspId:        process.env.MSP_ID   || 'Org1MSP',
    channel:      process.env.CHANNEL  || 'mychannel',
    chaincode:    process.env.CHAINCODE || 'consent',
    contract:     process.env.CONTRACT || 'ConsentManagementContract',
    total:        parseInt(process.env.TOTAL || '1000', 10),
    concurrency:  parseInt(process.env.CONCURRENCY || '20', 10),
    warmup:       parseInt(process.env.WARMUP || '20', 10)
};

function requirePath(label, p) {
    if (!p || !fs.existsSync(p)) {
        console.error(`ERROR: ${label} not found. Set the env var to a valid file path. Got: ${p}`);
        process.exit(1);
    }
}

function newGateway() {
    requirePath('TLS_CERT_PATH', cfg.tlsCertPath);
    requirePath('CERT_PATH', cfg.certPath);
    requirePath('KEY_PATH', cfg.keyPath);

    const tlsRootCert = fs.readFileSync(cfg.tlsCertPath);
    const tlsCredentials = grpc.credentials.createSsl(tlsRootCert);
    const client = new grpc.Client(cfg.endpoint, tlsCredentials, {
        'grpc.ssl_target_name_override': cfg.hostAlias,
        'grpc.max_receive_message_length': 20 * 1024 * 1024
    });

    const identity = { mspId: cfg.mspId, credentials: fs.readFileSync(cfg.certPath) };
    const privateKey = crypto.createPrivateKey(fs.readFileSync(cfg.keyPath));
    const signer = signers.newPrivateKeySigner(privateKey);

    const gateway = connect({
        client,
        identity,
        signer,
        evaluateOptions:    () => ({ deadline: Date.now() + 15000 }),
        endorseOptions:     () => ({ deadline: Date.now() + 30000 }),
        submitOptions:      () => ({ deadline: Date.now() + 30000 }),
        commitStatusOptions:() => ({ deadline: Date.now() + 60000 })
    });
    return { gateway, client };
}

function percentile(sorted, p) {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
    return sorted[idx];
}

async function submitOne(contract, n) {
    const id = `C_${process.pid}_${n}_${Date.now()}`;
    await contract.submitTransaction(
        'createConsent',
        id,
        `P${n % 100}`,
        `D${n % 10}`,
        'Diabetes treatment programme',
        JSON.stringify(['bloodTest', 'prescription']),
        '2030-01-01T00:00:00.000Z',
        `couchdb://offchain/${id}`,
        crypto.createHash('sha256').update(id).digest('hex')
    );
}

async function main() {
    console.log('Config:', JSON.stringify({ ...cfg, tlsCertPath: '…', certPath: '…', keyPath: '…' }));
    const { gateway, client } = newGateway();
    try {
        const network = gateway.getNetwork(cfg.channel);
        const contract = network.getContract(cfg.chaincode, cfg.contract);

        // Warm-up (not counted)
        console.log(`Warm-up: ${cfg.warmup} transactions…`);
        for (let w = 0; w < cfg.warmup; w++) {
            try { await submitOne(contract, -1 - w); } catch (e) { /* ignore warmup errors */ }
        }

        console.log(`Load: ${cfg.total} transactions at concurrency ${cfg.concurrency}…`);
        const latencies = [];
        let errors = 0;
        let next = 0;
        const start = Date.now();

        async function worker() {
            for (;;) {
                const n = next++;
                if (n >= cfg.total) return;
                const t0 = Date.now();
                try {
                    await submitOne(contract, n);
                    latencies.push(Date.now() - t0);
                } catch (e) {
                    errors++;
                    if (errors <= 3) console.error('tx error:', e.message || e);
                }
            }
        }
        await Promise.all(Array.from({ length: cfg.concurrency }, () => worker()));
        const durationMs = Date.now() - start;

        latencies.sort((a, b) => a - b);
        const ok = latencies.length;
        const sum = latencies.reduce((a, b) => a + b, 0);
        const tps = ok / (durationMs / 1000);

        console.log('\n================ RESULTS ================');
        console.log(`Submitted (committed ok): ${ok}`);
        console.log(`Errors:                   ${errors}`);
        console.log(`Duration:                 ${(durationMs / 1000).toFixed(2)} s`);
        console.log(`Throughput:               ${tps.toFixed(2)} TPS`);
        console.log(`Latency mean:             ${(sum / ok).toFixed(2)} ms`);
        console.log(`Latency median (p50):     ${percentile(latencies, 50)} ms`);
        console.log(`Latency p95:              ${percentile(latencies, 95)} ms`);
        console.log(`Latency p99:              ${percentile(latencies, 99)} ms`);
        console.log(`Latency min / max:        ${latencies[0]} / ${latencies[ok - 1]} ms`);
        console.log('=========================================');
    } finally {
        gateway.close();
        client.close();
    }
}

main().catch(e => { console.error(e); process.exit(1); });
