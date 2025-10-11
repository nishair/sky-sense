import { OpenWeatherClient } from '../clients/OpenWeatherClient';
import { NOAAClient } from '../clients/NOAAClient';
import { WeatherDatabase } from '../database/WeatherDatabase';
import { StandardizedWeatherData, Location } from '../models/WeatherData';
import { logger } from '../utils/logger';
import { config } from '../utils/config';

export interface WeatherSource {
  name: string;
  enabled: boolean;
  priority: number;
}

export class WeatherAggregator {
  private openWeatherClient: OpenWeatherClient;
  private noaaClient: NOAAClient;
  private database: WeatherDatabase;
  private sources: WeatherSource[] = [
    { name: 'openweather', enabled: true, priority: 1 },
    { name: 'noaa', enabled: true, priority: 2 }
  ];

  constructor() {
    this.openWeatherClient = new OpenWeatherClient();
    this.noaaClient = new NOAAClient();
    this.database = new WeatherDatabase();
  }

  async aggregateCurrentWeather(location: Location): Promise<StandardizedWeatherData[]> {
    const results: StandardizedWeatherData[] = [];
    const errors: string[] = [];

    for (const source of this.sources.filter(s => s.enabled)) {
      try {
        let weatherData: StandardizedWeatherData;

        switch (source.name) {
          case 'openweather':
            weatherData = await this.openWeatherClient.getCurrentWeather(location);
            break;
          case 'noaa':
            weatherData = await this.noaaClient.getCurrentWeather(location);
            break;
          default:
            logger.warn(`Unknown weather source: ${source.name}`);
            continue;
        }

        // Store in database
        await this.database.insertWeatherData(weatherData);
        results.push(weatherData);

        logger.info(`Successfully fetched and stored weather data from ${source.name} for location ${location.latitude},${location.longitude}`);
      } catch (error) {
        const errorMessage = `Failed to fetch weather data from ${source.name}: ${error}`;
        errors.push(errorMessage);
        logger.error(errorMessage);
      }
    }

    if (results.length === 0 && errors.length > 0) {
      throw new Error(`All weather sources failed: ${errors.join('; ')}`);
    }

    return results;
  }

  async aggregateAllLocations(): Promise<void> {
    logger.info(`Starting weather data aggregation for ${config.locations.length} locations`);

    const promises = config.locations.map(async (location) => {
      try {
        await this.aggregateCurrentWeather(location);
        logger.debug(`Completed aggregation for location: ${location.name || `${location.latitude},${location.longitude}`}`);
      } catch (error) {
        logger.error(`Failed to aggregate weather for location ${location.latitude},${location.longitude}:`, error);
      }
    });

    await Promise.allSettled(promises);
    logger.info('Completed weather data aggregation for all locations');
  }

  async getHistoricalWeatherData(
    location: Location,
    startDate: Date,
    endDate: Date,
    sources?: string[]
  ): Promise<StandardizedWeatherData[]> {
    const targetSources = sources || this.sources.filter(s => s.enabled).map(s => s.name);
    const results: StandardizedWeatherData[] = [];

    for (const sourceName of targetSources) {
      try {
        let historicalData: StandardizedWeatherData[] = [];

        switch (sourceName) {
          case 'openweather':
            // OpenWeather historical data requires One Call API subscription
            logger.warn('OpenWeather historical data requires paid subscription');
            break;
          case 'noaa':
            historicalData = await this.noaaClient.getHistoricalWeather(location, startDate, endDate);
            break;
          default:
            logger.warn(`Unknown weather source for historical data: ${sourceName}`);
            continue;
        }

        // Store historical data in database
        for (const weatherData of historicalData) {
          await this.database.insertWeatherData(weatherData);
        }

        results.push(...historicalData);
        logger.info(`Fetched ${historicalData.length} historical records from ${sourceName}`);
      } catch (error) {
        logger.error(`Failed to fetch historical data from ${sourceName}:`, error);
      }
    }

    return results;
  }

  async getStoredWeatherData(
    location: Location,
    startTime?: Date,
    endTime?: Date,
    source?: string
  ): Promise<StandardizedWeatherData[]> {
    return this.database.getWeatherData(location, startTime, endTime, source);
  }

  async consolidateWeatherData(
    location: Location,
    timeWindow: Date
  ): Promise<StandardizedWeatherData | null> {
    const windowStart = new Date(timeWindow.getTime() - 30 * 60 * 1000); // 30 minutes before
    const windowEnd = new Date(timeWindow.getTime() + 30 * 60 * 1000);   // 30 minutes after

    const weatherData = await this.database.getWeatherData(location, windowStart, windowEnd);

    if (weatherData.length === 0) {
      return null;
    }

    // If we have data from multiple sources, prioritize based on source priority
    const prioritizedData = weatherData.sort((a, b) => {
      const sourceA = this.sources.find(s => s.name === a.source);
      const sourceB = this.sources.find(s => s.name === b.source);
      const priorityA = sourceA?.priority || 999;
      const priorityB = sourceB?.priority || 999;
      return priorityA - priorityB;
    });

    // Use the highest priority source data as base
    const baseData = prioritizedData[0];

    // If we have multiple data points, we could potentially merge them
    // For now, we'll just return the highest priority data
    if (prioritizedData.length > 1) {
      logger.debug(`Found ${prioritizedData.length} weather data points for consolidation, using ${baseData.source}`);
    }

    return baseData;
  }

  async validateDataQuality(weatherData: StandardizedWeatherData): Promise<boolean> {
    const issues: string[] = [];

    // Temperature range check (-100°C to 60°C)
    if (weatherData.temperature < -100 || weatherData.temperature > 60) {
      issues.push(`Temperature out of range: ${weatherData.temperature}°C`);
    }

    // Humidity range check (0-100%)
    if (weatherData.humidity < 0 || weatherData.humidity > 100) {
      issues.push(`Humidity out of range: ${weatherData.humidity}%`);
    }

    // Pressure range check (800-1100 hPa)
    if (weatherData.pressure < 800 || weatherData.pressure > 1100) {
      issues.push(`Pressure out of range: ${weatherData.pressure} hPa`);
    }

    // Wind speed check (0-150 m/s)
    if (weatherData.windSpeed < 0 || weatherData.windSpeed > 150) {
      issues.push(`Wind speed out of range: ${weatherData.windSpeed} m/s`);
    }

    // Wind direction check (0-360 degrees)
    if (weatherData.windDirection < 0 || weatherData.windDirection > 360) {
      issues.push(`Wind direction out of range: ${weatherData.windDirection}°`);
    }

    // Cloud cover check (0-100%)
    if (weatherData.cloudCover < 0 || weatherData.cloudCover > 100) {
      issues.push(`Cloud cover out of range: ${weatherData.cloudCover}%`);
    }

    if (issues.length > 0) {
      logger.warn(`Data quality issues for ${weatherData.id}: ${issues.join(', ')}`);
      return false;
    }

    return true;
  }

  async testConnections(): Promise<{ [source: string]: boolean }> {
    const results: { [source: string]: boolean } = {};

    try {
      results.openweather = await this.openWeatherClient.testConnection();
    } catch (error) {
      results.openweather = false;
    }

    try {
      results.noaa = await this.noaaClient.testConnection();
    } catch (error) {
      results.noaa = false;
    }

    return results;
  }

  close(): void {
    this.database.close();
  }
}