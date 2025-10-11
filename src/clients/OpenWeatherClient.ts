import axios, { AxiosInstance } from 'axios';
import { Location, StandardizedWeatherData } from '../models/WeatherData';
import { logger } from '../utils/logger';
import { config } from '../utils/config';

interface OpenWeatherResponse {
  coord: {
    lon: number;
    lat: number;
  };
  weather: Array<{
    id: number;
    main: string;
    description: string;
    icon: string;
  }>;
  base: string;
  main: {
    temp: number;
    feels_like: number;
    temp_min: number;
    temp_max: number;
    pressure: number;
    humidity: number;
    sea_level?: number;
    grnd_level?: number;
  };
  visibility: number;
  wind: {
    speed: number;
    deg: number;
    gust?: number;
  };
  clouds: {
    all: number;
  };
  dt: number;
  sys: {
    type?: number;
    id?: number;
    country: string;
    sunrise: number;
    sunset: number;
  };
  timezone: number;
  id: number;
  name: string;
  cod: number;
}

export class OpenWeatherClient {
  private client: AxiosInstance;
  private readonly baseUrl = 'https://api.openweathermap.org/data/2.5';

  constructor() {
    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: 10000,
      params: {
        appid: config.openWeatherApiKey,
        units: 'metric' // Use metric units (Celsius, m/s)
      }
    });

    this.client.interceptors.request.use(
      (config) => {
        logger.debug(`OpenWeather API request: ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => {
        logger.error('OpenWeather API request error:', error);
        return Promise.reject(error);
      }
    );

    this.client.interceptors.response.use(
      (response) => {
        logger.debug(`OpenWeather API response: ${response.status} ${response.statusText}`);
        return response;
      },
      (error) => {
        logger.error('OpenWeather API response error:', error.response?.data || error.message);
        return Promise.reject(error);
      }
    );
  }

  async getCurrentWeather(location: Location): Promise<StandardizedWeatherData> {
    try {
      const response = await this.client.get<OpenWeatherResponse>('/weather', {
        params: {
          lat: location.latitude,
          lon: location.longitude
        }
      });

      return this.standardizeWeatherData(response.data, location);
    } catch (error) {
      logger.error(`Failed to fetch weather data from OpenWeather for location ${location.latitude},${location.longitude}:`, error);
      throw new Error(`OpenWeather API error: ${error}`);
    }
  }

  async getHistoricalWeather(
    location: Location,
    timestamp: Date
  ): Promise<StandardizedWeatherData> {
    try {
      const unixTimestamp = Math.floor(timestamp.getTime() / 1000);
      const response = await this.client.get<any>('/onecall/timemachine', {
        params: {
          lat: location.latitude,
          lon: location.longitude,
          dt: unixTimestamp
        }
      });

      return this.standardizeHistoricalData(response.data, location);
    } catch (error) {
      logger.error(`Failed to fetch historical weather data from OpenWeather:`, error);
      throw new Error(`OpenWeather Historical API error: ${error}`);
    }
  }

  private standardizeWeatherData(
    data: OpenWeatherResponse,
    location: Location
  ): StandardizedWeatherData {
    const timestamp = new Date(data.dt * 1000);
    const weatherDescription = data.weather[0]?.description || 'Unknown';

    return {
      id: `openweather-${data.id}-${data.dt}`,
      location: {
        latitude: location.latitude,
        longitude: location.longitude,
        name: location.name || data.name
      },
      timestamp,
      source: 'openweather',
      temperature: data.main.temp,
      humidity: data.main.humidity,
      pressure: data.main.pressure,
      windSpeed: data.wind?.speed || 0,
      windDirection: data.wind?.deg || 0,
      visibility: data.visibility || 10000,
      cloudCover: data.clouds?.all || 0,
      uvIndex: undefined, // Not available in current weather endpoint
      description: weatherDescription,
      precipitationProbability: undefined, // Not available in current weather
      precipitationAmount: undefined, // Not available in current weather
      rawData: data
    };
  }

  private standardizeHistoricalData(
    data: any,
    location: Location
  ): StandardizedWeatherData {
    const current = data.current || data.data[0];
    const timestamp = new Date(current.dt * 1000);

    return {
      id: `openweather-historical-${current.dt}`,
      location,
      timestamp,
      source: 'openweather',
      temperature: current.temp,
      humidity: current.humidity,
      pressure: current.pressure,
      windSpeed: current.wind_speed || 0,
      windDirection: current.wind_deg || 0,
      visibility: current.visibility || 10000,
      cloudCover: current.clouds || 0,
      uvIndex: current.uvi,
      description: current.weather[0]?.description || 'Unknown',
      precipitationProbability: undefined,
      precipitationAmount: current.rain?.['1h'] || current.snow?.['1h'] || 0,
      rawData: data
    };
  }

  async testConnection(): Promise<boolean> {
    try {
      await this.getCurrentWeather({ latitude: 40.7128, longitude: -74.0060 });
      logger.info('OpenWeather API connection test successful');
      return true;
    } catch (error) {
      logger.error('OpenWeather API connection test failed:', error);
      return false;
    }
  }
}