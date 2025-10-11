import * as cron from 'node-cron';
import { WeatherAggregator } from './services/WeatherAggregator';
import { HistoricalDataService } from './services/HistoricalDataService';
import { TrendAnalysisService } from './services/TrendAnalysisService';
import { logger } from './utils/logger';
import { config, validateConfig } from './utils/config';

class SkyeWeatherApp {
  private weatherAggregator: WeatherAggregator;
  private historicalDataService: HistoricalDataService;
  private trendAnalysisService: TrendAnalysisService;
  private cronJob?: cron.ScheduledTask;

  constructor() {
    this.weatherAggregator = new WeatherAggregator();
    this.historicalDataService = new HistoricalDataService();
    this.trendAnalysisService = new TrendAnalysisService();
  }

  async initialize(): Promise<void> {
    try {
      logger.info('Initializing Skye Weather Data Aggregator...');

      // Validate configuration
      validateConfig();
      logger.info('Configuration validated successfully');

      // Test API connections
      const connectionResults = await this.weatherAggregator.testConnections();
      logger.info('API connection test results:', connectionResults);

      if (!connectionResults.openweather && !connectionResults.noaa) {
        throw new Error('No weather APIs are accessible. Please check your API keys and network connection.');
      }

      if (!connectionResults.openweather) {
        logger.warn('OpenWeather API is not accessible. Only NOAA data will be available.');
      }

      if (!connectionResults.noaa) {
        logger.warn('NOAA API is not accessible. Only OpenWeather data will be available.');
      }

      logger.info('Skye Weather Data Aggregator initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize application:', error);
      throw error;
    }
  }

  async startScheduledDataCollection(): Promise<void> {
    logger.info(`Starting scheduled data collection every ${config.dataFetchIntervalMinutes} minutes`);

    // Schedule regular data collection
    this.cronJob = cron.schedule(`*/${config.dataFetchIntervalMinutes} * * * *`, async () => {
      try {
        logger.info('Starting scheduled weather data collection...');
        await this.weatherAggregator.aggregateAllLocations();
        logger.info('Scheduled weather data collection completed');
      } catch (error) {
        logger.error('Error during scheduled data collection:', error);
      }
    });

    this.cronJob.start();
    logger.info('Scheduled data collection started');

    // Run initial data collection
    await this.weatherAggregator.aggregateAllLocations();
  }

  async performInitialBackfill(daysBack: number = 7): Promise<void> {
    logger.info(`Performing initial backfill of ${daysBack} days of historical data...`);

    try {
      for (const location of config.locations) {
        logger.info(`Backfilling data for location: ${location.name || `${location.latitude},${location.longitude}`}`);
        await this.historicalDataService.backfillHistoricalData(location, daysBack);
      }
      logger.info('Initial backfill completed successfully');
    } catch (error) {
      logger.error('Error during initial backfill:', error);
      throw error;
    }
  }

  async generateDailyTrendReport(): Promise<void> {
    logger.info('Generating daily trend reports...');

    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - (7 * 24 * 60 * 60 * 1000)); // Last 7 days

    try {
      for (const location of config.locations) {
        const trendResult = await this.trendAnalysisService.analyzeTrends(
          location,
          startDate,
          endDate,
          {
            period: 'weekly',
            metrics: ['temperature', 'humidity', 'pressure', 'wind', 'precipitation'],
            includeComparison: true,
            anomalyDetection: true
          }
        );

        logger.info(`Trend report for ${location.name || `${location.latitude},${location.longitude}`}:`, {
          summary: trendResult.summary,
          anomalies: trendResult.anomalies?.length || 0,
          significantChanges: trendResult.comparison?.significantChanges?.length || 0
        });
      }
    } catch (error) {
      logger.error('Error generating trend reports:', error);
    }
  }

  async stop(): Promise<void> {
    logger.info('Stopping Skye Weather Data Aggregator...');

    if (this.cronJob) {
      this.cronJob.stop();
      logger.info('Stopped scheduled data collection');
    }

    this.weatherAggregator.close();
    this.historicalDataService.close();
    this.trendAnalysisService.close();

    logger.info('Skye Weather Data Aggregator stopped');
  }

  async runCommand(command: string, args: string[] = []): Promise<void> {
    switch (command) {
      case 'collect':
        await this.weatherAggregator.aggregateAllLocations();
        break;

      case 'backfill':
        const days = args[0] ? parseInt(args[0]) : 30;
        await this.performInitialBackfill(days);
        break;

      case 'trends':
        await this.generateDailyTrendReport();
        break;

      case 'test':
        const results = await this.weatherAggregator.testConnections();
        console.log('API Connection Test Results:');
        Object.entries(results).forEach(([api, status]) => {
          console.log(`  ${api}: ${status ? '✅ Connected' : '❌ Failed'}`);
        });
        break;

      case 'export':
        if (args.length < 3) {
          throw new Error('Export command requires: <latitude> <longitude> <days_back> [format]');
        }
        const [lat, lng, daysBackStr, format = 'json'] = args;
        const location = {
          latitude: parseFloat(lat),
          longitude: parseFloat(lng),
          name: `${lat},${lng}`
        };
        const daysBackNum = parseInt(daysBackStr);
        const exportEndDate = new Date();
        const exportStartDate = new Date(exportEndDate.getTime() - (daysBackNum * 24 * 60 * 60 * 1000));

        const exportData = await this.historicalDataService.exportHistoricalData(
          {
            location,
            startDate: exportStartDate,
            endDate: exportEndDate,
            includeRawData: format === 'json'
          },
          format as 'json' | 'csv'
        );

        console.log(exportData);
        break;

      default:
        throw new Error(`Unknown command: ${command}`);
    }
  }
}

async function main(): Promise<void> {
  const app = new SkyeWeatherApp();

  // Handle command line arguments
  const command = process.argv[2];
  const args = process.argv.slice(3);

  try {
    await app.initialize();

    if (command) {
      // Run specific command
      await app.runCommand(command, args);
      await app.stop();
    } else {
      // Run in daemon mode
      logger.info('Starting in daemon mode...');

      // Perform initial backfill if requested
      if (process.env.INITIAL_BACKFILL_DAYS) {
        const backfillDays = parseInt(process.env.INITIAL_BACKFILL_DAYS);
        await app.performInitialBackfill(backfillDays);
      }

      // Start scheduled data collection
      await app.startScheduledDataCollection();

      // Schedule daily trend reports
      cron.schedule('0 6 * * *', async () => { // Every day at 6 AM
        await app.generateDailyTrendReport();
      });

      // Graceful shutdown
      process.on('SIGINT', async () => {
        logger.info('Received SIGINT, shutting down gracefully...');
        await app.stop();
        process.exit(0);
      });

      process.on('SIGTERM', async () => {
        logger.info('Received SIGTERM, shutting down gracefully...');
        await app.stop();
        process.exit(0);
      });

      logger.info('Skye Weather Data Aggregator is running...');
    }
  } catch (error) {
    logger.error('Application error:', error);
    await app.stop();
    process.exit(1);
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

if (require.main === module) {
  main();
}

export { SkyeWeatherApp };