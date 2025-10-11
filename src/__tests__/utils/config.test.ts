import { config, validateConfig } from '../../utils/config';

describe('Config', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('validateConfig', () => {
    it('should throw error when OpenWeather API key is missing', () => {
      process.env.OPENWEATHER_API_KEY = '';
      process.env.NOAA_API_TOKEN = '';

      expect(() => validateConfig()).toThrow('Configuration validation failed: OPENWEATHER_API_KEY is required, NOAA_API_TOKEN is required');
    });

    it('should throw error when data fetch interval is invalid', () => {
      process.env.OPENWEATHER_API_KEY = 'test-key';
      process.env.NOAA_API_TOKEN = 'test-token';
      process.env.DATA_FETCH_INTERVAL_MINUTES = '0';

      expect(() => validateConfig()).toThrow('DATA_FETCH_INTERVAL_MINUTES must be at least 1');
    });

    it('should pass validation with valid configuration', () => {
      process.env.OPENWEATHER_API_KEY = 'test-key';
      process.env.NOAA_API_TOKEN = 'test-token';
      process.env.DATA_FETCH_INTERVAL_MINUTES = '60';

      expect(() => validateConfig()).not.toThrow();
    });
  });

  describe('default locations', () => {
    it('should have default locations when LOCATIONS env var is not set', () => {
      delete process.env.LOCATIONS;

      expect(config.locations).toHaveLength(3);
      expect(config.locations[0]).toEqual({
        latitude: 40.7128,
        longitude: -74.0060,
        name: 'New York City'
      });
    });

    it('should parse custom locations from environment variable', () => {
      process.env.LOCATIONS = '37.7749,-122.4194,San Francisco|51.5074,-0.1278,London';

      const { config: testConfig } = require('../../utils/config');

      expect(testConfig.locations).toHaveLength(2);
      expect(testConfig.locations[0]).toEqual({
        latitude: 37.7749,
        longitude: -122.4194,
        name: 'San Francisco'
      });
    });
  });
});