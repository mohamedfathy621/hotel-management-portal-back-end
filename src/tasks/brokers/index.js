const config = require('../config');

const BROKERS = ['memory', 'prisma', 'eager'];

let broker = null;

const assertValidBroker = () => {
  if (!BROKERS.includes(config.broker)) {
    throw new Error(`Invalid TASKS_BROKER "${config.broker}" (expected ${BROKERS.join(', ')})`);
  }
};

/**
 * Returns the broker for TASKS_BROKER, creating it on first use. `eager` mode
 * never stores jobs, so it has no broker. To add one (e.g. Redis), implement the
 * interface documented in memory.broker.js and select it here.
 *
 * Broker modules are required lazily so the memory broker never loads Prisma.
 */
const getBroker = () => {
  if (broker) return broker;
  assertValidBroker();
  if (config.broker === 'eager') throw new Error('TASKS_BROKER=eager does not use a broker');
  const Broker = config.broker === 'prisma' ? require('./prisma.broker') : require('./memory.broker');
  broker = new Broker();
  return broker;
};

module.exports = { getBroker, assertValidBroker };
