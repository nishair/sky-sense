import { WeatherAggregator } from '../../services/WeatherAggregator';
import { OpenWeatherClient } from '../../clients/OpenWeatherClient';
import { NOAAClient } from '../../clients/NOAAClient';
import { WeatherDatabase } from '../../database/WeatherDatabase';
import { StandardizedWeatherData, Location } from '../../models/WeatherData';

jest.mock('../../clients/OpenWeatherClient');
jest.mock('../../clients/NOAAClient');
jest.mock('../../database/WeatherDatabase');

const MockedOpenWeatherClient = OpenWeatherClient as jest.MockedClass<typeof OpenWeatherClient>;
const MockedNOAAClient = NOAAClient as jest.MockedClass<typeof NOAAClient>;
const MockedWeatherDatabase = WeatherDatabase as jest.MockedClass<typeof WeatherDatabase>;

describe('WeatherAggregator', () => {
  let aggregator: WeatherAggregator;
  let mockOpenWeatherClient: jest.Mocked<OpenWeatherClient>;
  let mockNOAAClient: jest.Mocked<NOAAClient>;
  let mockDatabase: jest.Mocked<WeatherDatabase>;

  const testLocation: Location = {
    latitude: 40.7128,
    longitude: -74.0060,
    name: 'New York City'
  };

  const createMockWeatherData = (source: 'openweather' | 'noaa'): StandardizedWeatherData => ({
    id: `${source}-test-id`,
    location: testLocation,
    timestamp: new Date(),
    source,
    temperature: 20.5,
    humidity: 65,
    pressure: 1013.25,
    windSpeed: 5.2,
    windDirection: 180,
    visibility: 10000,
    cloudCover: 25,
    uvIndex: 3,
    description: 'Test weather',
    precipitationProbability: 10,
    precipitationAmount: 0,
    rawData: { test: 'data' }
  });

  beforeEach(() => {
    mockOpenWeatherClient = new MockedOpenWeatherClient() as jest.Mocked<OpenWeatherClient>;
    mockNOAAClient = new MockedNOAAClient() as jest.Mocked<NOAAClient>;
    mockDatabase = new MockedWeatherDatabase() as jest.Mocked<WeatherDatabase>;

    MockedOpenWeatherClient.mockImplementation(() => mockOpenWeatherClient);
    MockedNOAAClient.mockImplementation(() => mockNOAAClient);
    MockedWeatherDatabase.mockImplementation(() => mockDatabase);

    aggregator = new WeatherAggregator();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('aggregateCurrentWeather', () => {
    it('should aggregate weather data from multiple sources', async () => {
      const openWeatherData = createMockWeatherData('openweather');
      const noaaData = createMockWeatherData('noaa');

      mockOpenWeatherClient.getCurrentWeather.mockResolvedValue(openWeatherData);
      mockNOAAClient.getCurrentWeather.mockResolvedValue(noaaData);
      mockDatabase.insertWeatherData.mockResolvedValue();

      const results = await aggregator.aggregateCurrentWeather(testLocation);

      expect(results).toHaveLength(2);
      expect(results[0].source).toBe('openweather');
      expect(results[1].source).toBe('noaa');
      expect(mockDatabase.insertWeatherData).toHaveBeenCalledTimes(2);
    });

    it('should handle partial failures gracefully', async () => {
      const openWeatherData = createMockWeatherData('openweather');

      mockOpenWeatherClient.getCurrentWeather.mockResolvedValue(openWeatherData);
      mockNOAAClient.getCurrentWeather.mockRejectedValue(new Error('NOAA API error'));
      mockDatabase.insertWeatherData.mockResolvedValue();

      const results = await aggregator.aggregateCurrentWeather(testLocation);

      expect(results).toHaveLength(1);
      expect(results[0].source).toBe('openweather');
      expect(mockDatabase.insertWeatherData).toHaveBeenCalledTimes(1);
    });

    it('should throw error when all sources fail', async () => {
      mockOpenWeatherClient.getCurrentWeather.mockRejectedValue(new Error('OpenWeather error'));
      mockNOAAClient.getCurrentWeather.mockRejectedValue(new Error('NOAA error'));

      await expect(aggregator.aggregateCurrentWeather(testLocation))
        .rejects.toThrow('All weather sources failed');
    });
  });

  describe('validateDataQuality', () => {
    it('should validate normal weather data as good quality', async () => {
      const normalData = createMockWeatherData('openweather');

      const isValid = await aggregator.validateDataQuality(normalData);

      expect(isValid).toBe(true);
    });

    it('should detect temperature out of range', async () => {
      const invalidData = createMockWeatherData('openweather');
      invalidData.temperature = 100; // Extremely high temperature

      const isValid = await aggregator.validateDataQuality(invalidData);

      expect(isValid).toBe(false);
    });

    it('should detect humidity out of range', async () => {
      const invalidData = createMockWeatherData('openweather');
      invalidData.humidity = 150; // Invalid humidity percentage

      const isValid = await aggregator.validateDataQuality(invalidData);

      expect(isValid).toBe(false);
    });

    it('should detect pressure out of range', async () => {
      const invalidData = createMockWeatherData('openweather');
      invalidData.pressure = 500; // Extremely low pressure

      const isValid = await aggregator.validateDataQuality(invalidData);

      expect(isValid).toBe(false);
    });
  });

  describe('testConnections', () => {
    it('should test all API connections', async () => {
      mockOpenWeatherClient.testConnection.mockResolvedValue(true);
      mockNOAAClient.testConnection.mockResolvedValue(true);

      const results = await aggregator.testConnections();

      expect(results).toEqual({
        openweather: true,
        noaa: true
      });
    });

    it('should handle connection failures', async () => {
      mockOpenWeatherClient.testConnection.mockResolvedValue(false);
      mockNOAAClient.testConnection.mockRejectedValue(new Error('Connection failed'));

      const results = await aggregator.testConnections();

      expect(results).toEqual({
        openweather: false,
        noaa: false
      });
    });
  });

  describe('consolidateWeatherData', () => {
    it('should return highest priority data when multiple sources available', async () => {
      const timeWindow = new Date();
      const openWeatherData = createMockWeatherData('openweather');
      const noaaData = createMockWeatherData('noaa');

      mockDatabase.getWeatherData.mockResolvedValue([openWeatherData, noaaData]);

      const result = await aggregator.consolidateWeatherData(testLocation, timeWindow);

      expect(result).not.toBeNull();
      expect(result!.source).toBe('openweather'); // Higher priority
    });

    it('should return null when no data available', async () => {
      const timeWindow = new Date();

      mockDatabase.getWeatherData.mockResolvedValue([]);

      const result = await aggregator.consolidateWeatherData(testLocation, timeWindow);

      expect(result).toBeNull();
    });
  });
});