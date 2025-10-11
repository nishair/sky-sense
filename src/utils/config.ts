import dotenv from 'dotenv';
import { Location } from '../models/WeatherData';

dotenv.config();

export interface Config {
  openWeatherApiKey: string;
  noaaApiToken: string;
  databasePath: string;
  logLevel: string;
  logFile: string;
  dataFetchIntervalMinutes: number;
  locations: Location[];
}

function parseLocations(locationsString: string): Location[] {
  if (!locationsString) {
    return [
      { latitude: 40.7128, longitude: -74.0060, name: 'New York City' },
      { latitude: 34.0522, longitude: -118.2437, name: 'Los Angeles' },
      { latitude: 41.8781, longitude: -87.6298, name: 'Chicago' }
    ];
  }

  return locationsString.split('|').map(locationStr => {
    const [lat, lng, name] = locationStr.split(',');
    return {
      latitude: parseFloat(lat),
      longitude: parseFloat(lng),
      name: name?.trim()
    };
  });
}

export const config: Config = {
  openWeatherApiKey: process.env.OPENWEATHER_API_KEY || '',
  noaaApiToken: process.env.NOAA_API_TOKEN || '',
  databasePath: process.env.DATABASE_PATH || './data/weather.db',
  logLevel: process.env.LOG_LEVEL || 'info',
  logFile: process.env.LOG_FILE || './logs/weather-aggregator.log',
  dataFetchIntervalMinutes: parseInt(process.env.DATA_FETCH_INTERVAL_MINUTES || '60'),
  locations: parseLocations(process.env.LOCATIONS || '')
};

export function validateConfig(): void {
  const errors: string[] = [];

  if (!config.openWeatherApiKey) {
    errors.push('OPENWEATHER_API_KEY is required');
  }

  if (!config.noaaApiToken) {
    errors.push('NOAA_API_TOKEN is required');
  }

  if (config.dataFetchIntervalMinutes < 1) {
    errors.push('DATA_FETCH_INTERVAL_MINUTES must be at least 1');
  }

  if (config.locations.length === 0) {
    errors.push('At least one location must be configured');
  }

  if (errors.length > 0) {
    throw new Error(`Configuration validation failed: ${errors.join(', ')}`);
  }
}