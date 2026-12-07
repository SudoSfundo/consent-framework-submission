/**
 * Lightweight local stand-in for the fabric-contract-api package used only for
 * unit testing. The real Contract base class simply stores an optional name;
 * the chaincode under test extends it and does not rely on any other behaviour.
 * Using this stub avoids pulling the full Fabric runtime into the test setup.
 */
'use strict';

class Contract {
    constructor(name) {
        this.name = name || '';
    }
}

module.exports = { Contract };
