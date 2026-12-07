/**
 * In-memory mock of the Hyperledger Fabric transaction context and stub, for
 * unit testing chaincode without a running Fabric network. It implements the
 * subset of the shim API the contracts use: getState, putState, getTxID,
 * getTxTimestamp, setEvent, getQueryResult (with a small CouchDB-style selector
 * matcher) and getHistoryForKey.
 */
'use strict';

function getField(rec, path) {
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), rec);
}

// Minimal CouchDB "Mango" selector matcher: equality, $gte/$lte ranges, and $or.
function matchSelector(rec, selector) {
    for (const [field, cond] of Object.entries(selector)) {
        if (field === '$or' && Array.isArray(cond)) {
            if (!cond.some(sub => matchSelector(rec, sub))) return false;
            continue;
        }
        const val = getField(rec, field);
        if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
            if (cond.$gte !== undefined && !(val >= cond.$gte)) return false;
            if (cond.$lte !== undefined && !(val <= cond.$lte)) return false;
        } else if (val !== cond) {
            return false;
        }
    }
    return true;
}

class MockIterator {
    constructor(items) {
        this.items = items;
        this.idx = 0;
    }
    async next() {
        if (this.idx < this.items.length) {
            return { done: false, value: this.items[this.idx++] };
        }
        return { done: true, value: undefined };
    }
    async close() { /* no-op */ }
}

class MockStub {
    constructor() {
        this.state = new Map();      // key -> Buffer
        this.events = [];            // { name, payload }
        this.txId = 'tx-abc123';
        this.tsSeconds = 1763990000; // fixed => deterministic timestamps in tests
    }

    async getState(key) {
        return this.state.has(key) ? this.state.get(key) : Buffer.from('');
    }

    async putState(key, value) {
        this.state.set(key, Buffer.isBuffer(value) ? value : Buffer.from(value));
    }

    async deleteState(key) {
        this.state.delete(key);
    }

    getTxID() {
        return this.txId;
    }

    getTxTimestamp() {
        return { seconds: this.tsSeconds, nanos: 0 };
    }

    setEvent(name, payload) {
        this.events.push({ name, payload });
    }

    createCompositeKey(objectType, attributes) {
        return objectType + '~' + attributes.join('~');
    }

    async getQueryResult(queryStr) {
        const query = JSON.parse(queryStr);
        const selector = query.selector || {};
        const items = [];
        for (const [key, buf] of this.state.entries()) {
            let rec;
            try { rec = JSON.parse(buf.toString('utf8')); } catch (e) { continue; }
            if (matchSelector(rec, selector)) {
                items.push({ key, value: Buffer.from(JSON.stringify(rec)) });
            }
        }
        return new MockIterator(items);
    }

    async getHistoryForKey(key) {
        const buf = this.state.get(key);
        const items = buf ? [{ key, value: buf }] : [];
        return new MockIterator(items);
    }
}

// Build a fresh context for each test.
function newContext() {
    return { stub: new MockStub() };
}

// Convenience: write a record straight into the mock ledger.
function putRecord(ctx, key, obj) {
    ctx.stub.state.set(key, Buffer.from(JSON.stringify(obj)));
}

module.exports = { MockStub, MockIterator, newContext, putRecord, matchSelector };
