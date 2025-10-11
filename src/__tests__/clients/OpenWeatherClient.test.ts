import { OpenWeatherClient } from '../../clients/OpenWeatherClient';
import { Location } from '../../models/WeatherData';
import axios from 'axios';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('OpenWeatherClient', () => {
  let client: OpenWeatherClient;
  const testLocation: Location = {
    latitude: 40.7128,
    longitude: -74.0060,
    name: 'New York City'
  };

  beforeEach(() => {
    process.env.OPENWEATHER_API_KEY = 'test-api-key';

    mockedAxios.create.mockReturnValue({
      get: jest.fn(),
      interceptors: {
        request: { use: jest.fn() },
        response: { use: jest.fn() }
      }
    } as any);

    client = new OpenWeatherClient();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getCurrentWeather', () => {
    it('should fetch and standardize current weather data', async () => {
      const mockResponse = {
        data: {
          coord: { lat: 40.7128, lon: -74.0060 },
          weather: [{ id: 800, main: 'Clear', description: 'clear sky', icon: '01d' }],
          main: {
            temp: 20.5,
            feels_like: 19.8,
            temp_min: 18.0,
            temp_max: 23.0,
            pressure: 1013,
            humidity: 65
          },
          visibility: 10000,
          wind: { speed: 5.2, deg: 180 },
          clouds: { all: 25 },
          dt: 1640995200,
          sys: { country: 'US', sunrise: 1640961600, sunset: 1640995200 },
          timezone: -18000,
          id: 5128581,
          name: 'New York',
          cod: 200
        }
      };

      const mockAxiosInstance = {
        get: jest.fn().mockResolvedValue(mockResponse)
      };

      (mockedAxios.create as jest.Mock).mockReturnValue(mockAxiosInstance);
      client = new OpenWeatherClient();

      const result = await client.getCurrentWeather(testLocation);

      expect(result).toMatchObject({
        source: 'openweather',
        temperature: 20.5,
        humidity: 65,
        pressure: 1013,
        windSpeed: 5.2,
        windDirection: 180,
        visibility: 10000,
        cloudCover: 25,
        description: 'clear sky'
      });

      expect(result.location.latitude).toBe(testLocation.latitude);
      expect(result.location.longitude).toBe(testLocation.longitude);
      expect(result.timestamp).toBeInstanceOf(Date);
      expect(result.id).toContain('openweather-');
    });

    it('should handle API errors gracefully', async () => {
      const mockAxiosInstance = {
        get: jest.fn().mockRejectedValue(new Error('API Error'))
      };

      (mockedAxios.create as jest.Mock).mockReturnValue(mockAxiosInstance);
      client = new OpenWeatherClient();

      await expect(client.getCurrentWeather(testLocation))
        .rejects.toThrow('OpenWeather API error: Error: API Error');
    });
  });

  describe('testConnection', () => {
    it('should return true for successful connection', async () => {
      const mockAxiosInstance = {
        get: jest.fn().mockResolvedValue({
          data: {
            coord: { lat: 40.7128, lon: -74.0060 },
            weather: [{ description: 'clear sky' }],
            main: { temp: 20, humidity: 50, pressure: 1013 },
            wind: { speed: 5, deg: 180 },
            clouds: { all: 0 },
            dt: 1640995200,
            sys: { country: 'US', sunrise: 1640961600, sunset: 1640995200 },
            id: 5128581,
            name: 'New York'
          }
        })
      };

      (mockedAxios.create as jest.Mock).mockReturnValue(mockAxiosInstance);
      client = new OpenWeatherClient();

      const result = await client.testConnection();
      expect(result).toBe(true);
    });

    it('should return false for failed connection', async () => {
      const mockAxiosInstance = {
        get: jest.fn().mockRejectedValue(new Error('Connection failed'))
      };

      (mockedAxios.create as jest.Mock).mockReturnValue(mockAxiosInstance);
      client = new OpenWeatherClient();

      const result = await client.testConnection();
      expect(result).toBe(false);
    });
  });
});