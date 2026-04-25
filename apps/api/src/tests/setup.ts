// Provide minimal env vars so config parsing doesn't throw during tests.
// These are never used for real connections — services are mocked.
process.env['NODE_ENV'] = 'test';
process.env['API_PORT'] = '3001';
process.env['API_HOST'] = '0.0.0.0';
process.env['MONGO_URI'] = 'mongodb://localhost:27017/test';
process.env['REDIS_HOST'] = 'localhost';
process.env['REDIS_PORT'] = '6379';
process.env['STORAGE_DRIVER'] = 'local';
process.env['STORAGE_LOCAL_BASE_PATH'] = '/tmp/test-storage';
process.env['API_PUBLIC_URL'] = 'http://localhost:3001';
process.env['DEV_AUTH_TOKEN'] = 'test-secret-token';
