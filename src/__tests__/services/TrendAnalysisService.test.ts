import { TrendAnalysisService } from '../../services/TrendAnalysisService';
import { WeatherDatabase } from '../../database/WeatherDatabase';
import { StandardizedWeatherData, Location } from '../../models/WeatherData';

jest.mock('../../database/WeatherDatabase');

const MockedWeatherDatabase = WeatherDatabase as jest.MockedClass<typeof WeatherDatabase>;

describe('TrendAnalysisService', () => {
  let trendService: TrendAnalysisService;
  let mockDatabase: jest.Mocked<WeatherDatabase>;

  const testLocation: Location = {
    latitude: 40.7128,
    longitude: -74.0060,
    name: 'New York City'
  };

  const createMockWeatherData = (overrides: Partial<StandardizedWeatherData> = {}): StandardizedWeatherData => ({
    id: 'test-id-' + Math.random(),
    location: testLocation,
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
    description: 'Test weather',
    precipitationProbability: 10,
    precipitationAmount: 0,
    rawData: { test: 'data' },
    ...overrides
  });

  beforeEach(() => {
    mockDatabase = new MockedWeatherDatabase() as jest.Mocked<WeatherDatabase>;
    MockedWeatherDatabase.mockImplementation(() => mockDatabase);

    trendService = new TrendAnalysisService();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('analyzeTrends', () => {
    it('should analyze temperature trends', async () => {
      const startDate = new Date('2023-01-01');
      const endDate = new Date('2023-01-07');

      // Create mock data with increasing temperature trend
      const mockData: StandardizedWeatherData[] = [];
      for (let i = 0; i < 7; i++) {
        const timestamp = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
        mockData.push(createMockWeatherData({
          timestamp,
          temperature: 15 + i * 2, // Increasing from 15°C to 27°C
          humidity: 60 + i,
          pressure: 1010 + i,
          windSpeed: 3 + i,
          precipitationAmount: i % 2 === 0 ? 1.5 : 0
        }));
      }

      mockDatabase.getWeatherData.mockResolvedValue(mockData);

      const result = await trendService.analyzeTrends(testLocation, startDate, endDate, {
        period: 'weekly',
        metrics: ['temperature', 'humidity', 'pressure', 'wind', 'precipitation']
      });

      expect(result.trends.temperature).toBeDefined();
      expect(result.trends.temperature!.average).toBeCloseTo(21, 0);
      expect(result.trends.temperature!.minimum).toBe(15);
      expect(result.trends.temperature!.maximum).toBe(27);
      expect(result.trends.temperature!.trend).toBe('increasing');

      expect(result.trends.humidity).toBeDefined();
      expect(result.trends.humidity!.trend).toBe('increasing');

      expect(result.trends.pressure).toBeDefined();
      expect(result.trends.pressure!.trend).toBe('increasing');

      expect(result.trends.wind).toBeDefined();
      expect(result.trends.wind!.averageSpeed).toBeCloseTo(6, 0);

      expect(result.trends.precipitation).toBeDefined();
      expect(result.trends.precipitation!.totalAmount).toBe(6); // 4 rainy days with 1.5mm each

      expect(result.summary).toContain('Temperature averaged');
    });

    it('should handle empty data gracefully', async () => {
      const startDate = new Date('2023-01-01');
      const endDate = new Date('2023-01-07');

      mockDatabase.getWeatherData.mockResolvedValue([]);

      await expect(trendService.analyzeTrends(testLocation, startDate, endDate, {
        period: 'weekly',
        metrics: ['temperature']
      })).rejects.toThrow('No weather data available for trend analysis');
    });

    it('should detect anomalies when enabled', async () => {
      const startDate = new Date('2023-01-01');
      const endDate = new Date('2023-01-07');

      // Create data with one extreme temperature
      const mockData: StandardizedWeatherData[] = [];
      for (let i = 0; i < 10; i++) {
        const temperature = i === 5 ? 50 : 20; // One extreme value
        mockData.push(createMockWeatherData({
          timestamp: new Date(startDate.getTime() + i * 12 * 60 * 60 * 1000),
          temperature
        }));
      }

      mockDatabase.getWeatherData.mockResolvedValue(mockData);

      const result = await trendService.analyzeTrends(testLocation, startDate, endDate, {
        period: 'weekly',
        metrics: ['temperature'],
        anomalyDetection: true
      });

      expect(result.anomalies).toBeDefined();
      expect(result.anomalies!.length).toBeGreaterThan(0);
      expect(result.anomalies![0].type).toBe('temperature');
      expect(result.anomalies![0].value).toBe(50);
    });
  });

  describe('getSeasonalTrends', () => {
    it('should analyze trends for all seasons', async () => {
      const mockData = Array.from({ length: 100 }, (_, i) =>
        createMockWeatherData({
          timestamp: new Date(2023, 0, 1 + i * 3), // Every 3 days throughout the year
          temperature: 10 + Math.sin(i * 0.1) * 15 // Seasonal variation
        })
      );

      mockDatabase.getWeatherData.mockResolvedValue(mockData);

      const result = await trendService.getSeasonalTrends(testLocation, 2023);

      expect(Object.keys(result)).toEqual(['spring', 'summer', 'autumn', 'winter']);
      expect(result.spring.trends.temperature).toBeDefined();
      expect(result.summer.trends.temperature).toBeDefined();
      expect(result.autumn.trends.temperature).toBeDefined();
      expect(result.winter.trends.temperature).toBeDefined();
    });
  });
});