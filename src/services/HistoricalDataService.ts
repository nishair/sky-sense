import { WeatherDatabase } from '../database/WeatherDatabase';
import { WeatherAggregator } from './WeatherAggregator';
import { StandardizedWeatherData, Location } from '../models/WeatherData';
import { logger } from '../utils/logger';

export interface HistoricalDataRequest {
  location: Location;
  startDate: Date;
  endDate: Date;
  sources?: string[];
  includeRawData?: boolean;
}

export interface HistoricalDataSummary {
  location: Location;
  timeRange: {
    start: Date;
    end: Date;
  };
  totalDataPoints: number;
  sourcesUsed: string[];
  dataGaps: Array<{
    start: Date;
    end: Date;
    durationHours: number;
  }>;
  averageDataInterval: number; // minutes
  qualityScore: number; // 0-100
}

export class HistoricalDataService {
  private database: WeatherDatabase;
  private aggregator: WeatherAggregator;

  constructor() {
    this.database = new WeatherDatabase();
    this.aggregator = new WeatherAggregator();
  }

  async fetchAndStoreHistoricalData(request: HistoricalDataRequest): Promise<StandardizedWeatherData[]> {
    logger.info(`Fetching historical weather data for ${request.location.latitude},${request.location.longitude} from ${request.startDate.toISOString()} to ${request.endDate.toISOString()}`);

    try {
      // Check if we already have this data
      const existingData = await this.database.getWeatherData(
        request.location,
        request.startDate,
        request.endDate
      );

      if (existingData.length > 0) {
        logger.info(`Found ${existingData.length} existing historical records`);

        // Check for gaps in the data
        const gaps = this.identifyDataGaps(existingData, request.startDate, request.endDate);

        if (gaps.length === 0) {
          logger.info('Historical data is complete, no additional fetching required');
          return existingData;
        } else {
          logger.info(`Found ${gaps.length} data gaps, fetching missing data`);
        }
      }

      // Fetch historical data from external sources
      const newData = await this.aggregator.getHistoricalWeatherData(
        request.location,
        request.startDate,
        request.endDate,
        request.sources
      );

      logger.info(`Fetched ${newData.length} new historical records`);

      // Combine existing and new data
      const allData = [...existingData, ...newData];

      // Remove duplicates based on timestamp and source
      const uniqueData = this.removeDuplicates(allData);

      logger.info(`Total unique historical records: ${uniqueData.length}`);

      return uniqueData.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    } catch (error) {
      logger.error('Error fetching historical weather data:', error);
      throw error;
    }
  }

  async getHistoricalDataSummary(request: HistoricalDataRequest): Promise<HistoricalDataSummary> {
    const data = await this.database.getWeatherData(
      request.location,
      request.startDate,
      request.endDate
    );

    if (data.length === 0) {
      return {
        location: request.location,
        timeRange: { start: request.startDate, end: request.endDate },
        totalDataPoints: 0,
        sourcesUsed: [],
        dataGaps: [{
          start: request.startDate,
          end: request.endDate,
          durationHours: (request.endDate.getTime() - request.startDate.getTime()) / (1000 * 60 * 60)
        }],
        averageDataInterval: 0,
        qualityScore: 0
      };
    }

    const sourcesUsed = [...new Set(data.map(d => d.source))];
    const dataGaps = this.identifyDataGaps(data, request.startDate, request.endDate);
    const averageInterval = this.calculateAverageDataInterval(data);
    const qualityScore = this.calculateQualityScore(data, request.startDate, request.endDate);

    return {
      location: request.location,
      timeRange: { start: request.startDate, end: request.endDate },
      totalDataPoints: data.length,
      sourcesUsed,
      dataGaps,
      averageDataInterval: averageInterval,
      qualityScore
    };
  }

  async backfillHistoricalData(
    location: Location,
    daysBack: number = 30,
    sources?: string[]
  ): Promise<void> {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - (daysBack * 24 * 60 * 60 * 1000));

    logger.info(`Starting backfill of ${daysBack} days of historical data for location ${location.latitude},${location.longitude}`);

    try {
      // Split the time range into smaller chunks to avoid API rate limits
      const chunkSizeDays = 7; // Process one week at a time
      let currentStart = new Date(startDate);

      while (currentStart < endDate) {
        const currentEnd = new Date(Math.min(
          currentStart.getTime() + (chunkSizeDays * 24 * 60 * 60 * 1000),
          endDate.getTime()
        ));

        logger.debug(`Backfilling data from ${currentStart.toISOString()} to ${currentEnd.toISOString()}`);

        await this.fetchAndStoreHistoricalData({
          location,
          startDate: currentStart,
          endDate: currentEnd,
          sources
        });

        // Add delay to respect API rate limits
        await this.delay(1000);

        currentStart = new Date(currentEnd.getTime() + 1000); // Move to next chunk
      }

      logger.info(`Completed backfill of historical data for location ${location.latitude},${location.longitude}`);
    } catch (error) {
      logger.error('Error during historical data backfill:', error);
      throw error;
    }
  }

  async exportHistoricalData(
    request: HistoricalDataRequest,
    format: 'json' | 'csv' = 'json'
  ): Promise<string> {
    const data = await this.database.getWeatherData(
      request.location,
      request.startDate,
      request.endDate
    );

    if (format === 'csv') {
      return this.convertToCSV(data, request.includeRawData || false);
    } else {
      return JSON.stringify(data, null, 2);
    }
  }

  private identifyDataGaps(
    data: StandardizedWeatherData[],
    startDate: Date,
    endDate: Date,
    expectedIntervalMinutes: number = 60
  ): Array<{ start: Date; end: Date; durationHours: number }> {
    if (data.length === 0) {
      return [{
        start: startDate,
        end: endDate,
        durationHours: (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60)
      }];
    }

    const sortedData = data.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const gaps: Array<{ start: Date; end: Date; durationHours: number }> = [];
    const expectedInterval = expectedIntervalMinutes * 60 * 1000; // Convert to milliseconds

    // Check gap before first data point
    if (sortedData[0].timestamp.getTime() - startDate.getTime() > expectedInterval) {
      gaps.push({
        start: startDate,
        end: sortedData[0].timestamp,
        durationHours: (sortedData[0].timestamp.getTime() - startDate.getTime()) / (1000 * 60 * 60)
      });
    }

    // Check gaps between data points
    for (let i = 0; i < sortedData.length - 1; i++) {
      const currentTime = sortedData[i].timestamp.getTime();
      const nextTime = sortedData[i + 1].timestamp.getTime();
      const gap = nextTime - currentTime;

      if (gap > expectedInterval * 2) { // Allow for some variance
        gaps.push({
          start: sortedData[i].timestamp,
          end: sortedData[i + 1].timestamp,
          durationHours: gap / (1000 * 60 * 60)
        });
      }
    }

    // Check gap after last data point
    const lastTimestamp = sortedData[sortedData.length - 1].timestamp.getTime();
    if (endDate.getTime() - lastTimestamp > expectedInterval) {
      gaps.push({
        start: sortedData[sortedData.length - 1].timestamp,
        end: endDate,
        durationHours: (endDate.getTime() - lastTimestamp) / (1000 * 60 * 60)
      });
    }

    return gaps;
  }

  private removeDuplicates(data: StandardizedWeatherData[]): StandardizedWeatherData[] {
    const seen = new Set<string>();
    return data.filter(item => {
      const key = `${item.location.latitude}_${item.location.longitude}_${item.timestamp.getTime()}_${item.source}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  private calculateAverageDataInterval(data: StandardizedWeatherData[]): number {
    if (data.length < 2) return 0;

    const sortedData = data.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    let totalInterval = 0;
    let intervalCount = 0;

    for (let i = 0; i < sortedData.length - 1; i++) {
      const interval = sortedData[i + 1].timestamp.getTime() - sortedData[i].timestamp.getTime();
      if (interval < 24 * 60 * 60 * 1000) { // Only count intervals less than 24 hours
        totalInterval += interval;
        intervalCount++;
      }
    }

    return intervalCount > 0 ? (totalInterval / intervalCount) / (1000 * 60) : 0; // Return in minutes
  }

  private calculateQualityScore(
    data: StandardizedWeatherData[],
    startDate: Date,
    endDate: Date
  ): number {
    if (data.length === 0) return 0;

    const totalTimespan = endDate.getTime() - startDate.getTime();
    const expectedDataPoints = totalTimespan / (60 * 60 * 1000); // Hourly data
    const dataCompleteness = Math.min(data.length / expectedDataPoints, 1.0) * 100;

    // Additional quality factors could include:
    // - Data validation results
    // - Consistency between sources
    // - Temporal consistency

    return Math.round(dataCompleteness);
  }

  private convertToCSV(data: StandardizedWeatherData[], includeRawData: boolean): string {
    if (data.length === 0) return '';

    const headers = [
      'id', 'latitude', 'longitude', 'location_name', 'timestamp', 'source',
      'temperature', 'humidity', 'pressure', 'wind_speed', 'wind_direction',
      'visibility', 'cloud_cover', 'uv_index', 'description',
      'precipitation_probability', 'precipitation_amount'
    ];

    if (includeRawData) {
      headers.push('raw_data');
    }

    const csvRows = [headers.join(',')];

    for (const item of data) {
      const row = [
        item.id,
        item.location.latitude,
        item.location.longitude,
        item.location.name || '',
        item.timestamp.toISOString(),
        item.source,
        item.temperature,
        item.humidity,
        item.pressure,
        item.windSpeed,
        item.windDirection,
        item.visibility,
        item.cloudCover,
        item.uvIndex || '',
        `"${item.description}"`,
        item.precipitationProbability || '',
        item.precipitationAmount || ''
      ];

      if (includeRawData) {
        row.push(`"${JSON.stringify(item.rawData).replace(/"/g, '""')}"`);
      }

      csvRows.push(row.join(','));
    }

    return csvRows.join('\n');
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  close(): void {
    this.database.close();
    this.aggregator.close();
  }
}