/* eslint-env mocha */
/* eslint no-console: ["error", { allow: ["warn", "error"] }] */
// Regression tests for GHSA-xxqp-5qx8-gj5q / CVE-2026-63341: a topic with
// thousands of '/' levels must not crash the broker (qlobber "too many words").
const helper = require('node-red-node-test-helper');
const aedesNode = require('../aedes.js');
const mqtt = require('mqtt/mqtt.js');
const should = require('should');

helper.init(require.resolve('node-red'));

const URL = 'mqtt://localhost:1883';
const DEEP_PUB = 'a/'.repeat(30000) + 'target'; // advisory PUB_DEEP vector
const DEEP_SUB = '+/'.repeat(150) + '#'; // advisory SUB_WILD vector

const flow = [{
  id: 'n1',
  type: 'c2nred broker',
  mqtt_port: '1883',
  name: 'Aedes 1883',
  wires: [[], []]
}];

function levels (n) {
  const parts = [];
  for (let i = 0; i < n; i++) parts.push('l' + i);
  return parts.join('/');
}

// After an attack, prove the broker is still alive with a normal round trip.
function assertBrokerAlive (done) {
  const c = mqtt.connect(URL, { clientId: 'healthcheck', reconnectPeriod: 0 });
  c.on('error', done);
  c.on('connect', function () {
    c.subscribe('health/check', function () {
      c.publish('health/check', 'ok');
    });
  });
  c.on('message', function (topic, message) {
    should(message.toString()).equal('ok');
    c.end(true, function () { done(); });
  });
}

describe('Aedes Broker topic-depth DoS guard', function () {
  beforeEach(function (done) {
    helper.startServer(done);
  });
  afterEach(function (done) {
    helper.unload().then(function () {
      helper.stopServer(done);
    });
  });

  it('survives a PUBLISH to a 30,000-level topic', function (done) {
    this.timeout(10000);
    helper.load(aedesNode, flow, function () {
      const attacker = mqtt.connect(URL, { clientId: 'attacker', reconnectPeriod: 0 });
      attacker.on('error', function () {});
      attacker.on('connect', function () {
        attacker.publish(DEEP_PUB, 'DoS_Attack', { qos: 0 });
        setTimeout(function () {
          attacker.end(true, function () { assertBrokerAlive(done); });
        }, 300);
      });
    });
  });

  it('denies a SUBSCRIBE to a 151-level filter (SUBACK 0x80) and survives', function (done) {
    this.timeout(10000);
    helper.load(aedesNode, flow, function () {
      const attacker = mqtt.connect(URL, { clientId: 'attacker', reconnectPeriod: 0 });
      attacker.on('error', function () {});
      attacker.on('connect', function () {
        attacker.subscribe(DEEP_SUB, function (err, granted) {
          should(err).be.null();
          should(granted[0].qos).equal(128);
          // the advisory follows up with a matching publish
          attacker.publish('A/'.repeat(150) + 'target', 'DoS_Attack');
          setTimeout(function () {
            attacker.end(true, function () { assertBrokerAlive(done); });
          }, 300);
        });
      });
    });
  });

  it('survives an UNSUBSCRIBE from a 151-level filter', function (done) {
    this.timeout(10000);
    helper.load(aedesNode, flow, function () {
      const attacker = mqtt.connect(URL, { clientId: 'attacker', reconnectPeriod: 0 });
      attacker.on('error', function () {});
      attacker.on('connect', function () {
        attacker.unsubscribe(DEEP_SUB, function () {
          attacker.end(true, function () { assertBrokerAlive(done); });
        });
      });
    });
  });

  it('refuses a connection whose Will topic is too deep, and survives', function (done) {
    this.timeout(10000);
    helper.load(aedesNode, flow, function () {
      const attacker = mqtt.connect(URL, {
        clientId: 'attacker',
        reconnectPeriod: 0,
        will: { topic: DEEP_PUB, payload: 'DoS_Attack', qos: 0, retain: false }
      });
      let connected = false;
      attacker.on('error', function () {});
      attacker.on('connect', function () { connected = true; });
      setTimeout(function () {
        should(connected).equal(false);
        attacker.end(true, function () { assertBrokerAlive(done); });
      }, 500);
    });
  });

  it('still delivers on a 100-level topic (the limit) and rejects 101', function (done) {
    this.timeout(10000);
    const ok = levels(100);
    const tooDeep = levels(101);
    helper.load(aedesNode, flow, function () {
      const c = mqtt.connect(URL, { clientId: 'boundary', reconnectPeriod: 0 });
      c.on('error', function () {});
      c.on('connect', function () {
        c.subscribe([ok, tooDeep], function (err, granted) {
          should(err).be.null();
          should(granted[0].qos).equal(0); // 100 levels accepted
          should(granted[1].qos).equal(128); // 101 levels denied
          c.publish(ok, 'at-limit');
        });
      });
      c.on('message', function (topic, message) {
        should(topic).equal(ok);
        should(message.toString()).equal('at-limit');
        c.end(true, function () { done(); });
      });
    });
  });
});
