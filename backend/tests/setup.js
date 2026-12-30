// Explicit test-only configuration. Never imported by the application runtime.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ||= 'isolated-test-secret-only-do-not-use-outside-tests-2026';
if (process.env.RUN_LIVE_BLOCKCHAIN_E2E !== 'true') {
  // Keep the default suite away from configured databases and running local chains.
  process.env.DATABASE_URL = '';
  process.env.BLOCKCHAIN_RPC_URL = 'http://127.0.0.1:1';
  process.env.BLOCKCHAIN_PRIVATE_KEY = '';
}
