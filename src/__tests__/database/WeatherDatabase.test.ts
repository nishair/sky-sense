import { WeatherDatabase } from '../../database/WeatherDatabase';
import { StandardizedWeatherData, Location } from '../../models/WeatherData';
import fs from 'fs';

describe('WeatherDatabase', () => {
  let database: WeatherDatabase;
  const testDbPath = './test-weather.db';

  beforeEach(() => {
    // Use a test database
    process.env.DATABASE_PATH = testDbPath;
    database = new WeatherDatabase();
  });

  afterEach(() => {
    database.close();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  const createTestWeatherData = (overrides: Partial<StandardizedWeatherData> = {}): StandardizedWeatherData => ({
    id: 'test-id-' + Date.now(),
    location: { latitude: 40.7128, longitude: -74.0060, name: 'Test Location' },
    timestamp: new Date(),
    source: 'openweather',
    temperature: 20.5,
    humidity: 65,
    pressure: 1013.25,
    windSpeed: 5.2,
    windDirection: 180,
    visibility: 10000,
    cloudCover: 25,
    uvIndex: 3,
    description: 'Partly cloudy',
    precipitationProbability: 10,
    precipitationAmount: 0,
    rawData: { test: 'data' },
    ...overrides
  });

  describe('insertWeatherData', () => {
    it('should insert weather data successfully', async () => {
      const testData = createTestWeatherData();

      await expect(database.insertWeatherData(testData)).resolves.not.toThrow();
    });

    it('should handle duplicate data (upsert)', async () => {
      const testData = createTestWeatherData();

      await database.insertWeatherData(testData);
      await expect(database.insertWeatherData(testData)).resolves.not.toThrow();
    });
  });

  describe('getWeatherData', () => {
    it('should retrieve weather data for a location', async () => {
      const location: Location = { latitude: 40.7128, longitude: -74.0060 };
      const testData = createTestWeatherData({ location });

      await database.insertWeatherData(testData);
      const results = await database.getWeatherData(location);

      expect(results).toHaveLength(1);
      expect(results[0].id).toBe(testData.id);
      expect(results[0].temperature).toBe(testData.temperature);
    });

    it('should filter by date range', async () => {
      const location: Location = { latitude: 40.7128, longitude: -74.0060 };
      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const oldData = createTestWeatherData({
        id: 'old-data',
        location,
        timestamp: yesterday
      });

      const newData = createTestWeatherData({
        id: 'new-data',
        location,
        timestamp: tomorrow
      });

      await database.insertWeatherData(oldData);
      await database.insertWeatherData(newData);

      const results = await database.getWeatherData(location, now, new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000));

      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('new-data');
    });

    it('should filter by source', async () => {
      const location: Location = { latitude: 40.7128, longitude: -74.0060 };

      const openWeatherData = createTestWeatherData({
        id: 'openweather-data',
        location,
        source: 'openweather'
      });

      const noaaData = createTestWeatherData({
        id: 'noaa-data',
        location,
        source: 'noaa'
      });

      await database.insertWeatherData(openWeatherData);
      await database.insertWeatherData(noaaData);

      const results = await database.getWeatherData(location, undefined, undefined, 'openweather');

      expect(results).toHaveLength(1);
      expect(results[0].source).toBe('openweather');
    });
  });

  describe('calculateTrends', () => {
    it('should calculate trends for a location and time period', async () => {
      const location: Location = { latitude: 40.7128, longitude: -74.0060 };
      const startTime = new Date('2023-01-01');
      const endTime = new Date('2023-01-02');

      // Insert test data with varying temperatures
      const temperatures = [15, 18, 22, 20, 16];
      for (let i = 0; i < temperatures.length; i++) {
        const timestamp = new Date(startTime.getTime() + i * 6 * 60 * 60 * 1000); // Every 6 hours
        await database.insertWeatherData(createTestWeatherData({
          id: `trend-test-${i}`,
          location,
          timestamp,
          temperature: temperatures[i],
          precipitationAmount: i % 2 === 0 ? 2.5 : 0 // Some precipitation
        }));
      }

      const trend = await database.calculateTrends(location, startTime, endTime);

      expect(trend).not.toBeNull();
      expect(trend!.averageTemperature).toBeCloseTo(18.2, 1);
      expect(trend!.temperatureRange.min).toBe(15);
      expect(trend!.temperatureRange.max).toBe(22);
      expect(trend!.dataPoints).toBe(5);
      expect(trend!.totalPrecipitation).toBe(7.5); // 3 data points with 2.5mm each
    });

    it('should return null when no data is available', async () => {
      const location: Location = { latitude: 0, longitude: 0 };
      const startTime = new Date('2023-01-01');
      const endTime = new Date('2023-01-02');

      const trend = await database.calculateTrends(location, startTime, endTime);

      expect(trend).toBeNull();
    });
  });
});