# Sky-Sense API Documentation

## Overview

Sky-Sense provides both programmatic and command-line interfaces for weather data aggregation, storage, and analysis.

## Command Line Interface

### Usage Patterns

```bash
# Daemon mode (continuous operation)
npm start

# Single commands
npm start <command> [arguments]
```

### Available Commands

#### `collect`
Collect current weather data for all configured locations.

```bash
npm start collect
```

**Output:**
- Fetches data from OpenWeather and NOAA APIs
- Stores standardized data in database
- Logs collection results

#### `backfill <days>`
Backfill historical weather data.

```bash
npm start backfill 30    # Backfill 30 days
npm start backfill       # Default: 30 days
```

**Parameters:**
- `days` (optional): Number of days to backfill (default: 30)

**Output:**
- Fetches historical data in chunks
- Fills data gaps automatically
- Respects API rate limits

#### `trends`
Generate trend analysis reports for all locations.

```bash
npm start trends
```

**Output:**
- Weekly trend analysis
- Anomaly detection results
- Comparison with previous periods

#### `test`
Test connections to all weather APIs.

```bash
npm start test
```

**Output:**
```
API Connection Test Results:
  openweather: ✅ Connected
  noaa: ✅ Connected
```

#### `export <latitude> <longitude> <days_back> [format]`
Export weather data for a specific location.

```bash
npm start export 40.7128 -74.0060 7 csv
npm start export 40.7128 -74.0060 7 json
```

**Parameters:**
- `latitude`: Decimal latitude
- `longitude`: Decimal longitude
- `days_back`: Number of days of data to export
- `format` (optional): Export format (`json` | `csv`, default: `json`)

**Output:**
- Formatted weather data to stdout
- Can be redirected to file: `npm start export ... > weather_data.csv`

## Programmatic API

### Core Classes

#### SkyeWeatherApp

Main application class for programmatic usage.

```typescript
import { SkyeWeatherApp } from './src/index';

const app = new SkyeWeatherApp();

// Initialize the application
await app.initialize();

// Run specific commands
await app.runCommand('collect');
await app.runCommand('trends');

// Clean shutdown
await app.stop();
```

**Methods:**

- `initialize()`: Initialize database, validate config, test connections
- `runCommand(command, args)`: Execute specific command
- `startScheduledDataCollection()`: Begin continuous data collection
- `performInitialBackfill(days)`: Backfill historical data
- `generateDailyTrendReport()`: Create trend analysis
- `stop()`: Graceful shutdown

#### WeatherAggregator

Core data aggregation service.

```typescript
import { WeatherAggregator } from './src/services/WeatherAggregator';

const aggregator = new WeatherAggregator();

// Collect data for specific location
const location = { latitude: 40.7128, longitude: -74.0060 };
const weatherData = await aggregator.aggregateCurrentWeather(location);

// Collect for all configured locations
await aggregator.aggregateAllLocations();

// Test API connections
const connectionStatus = await aggregator.testConnections();
```

**Methods:**

- `aggregateCurrentWeather(location)`: Fetch current weather from all sources
- `aggregateAllLocations()`: Fetch for all configured locations
- `getHistoricalWeatherData(location, start, end)`: Fetch historical data
- `consolidateWeatherData(location, timeWindow)`: Merge data from multiple sources
- `validateDataQuality(weatherData)`: Validate data ranges and consistency
- `testConnections()`: Test all API connections

#### HistoricalDataService

Historical data management and analysis.

```typescript
import { HistoricalDataService } from './src/services/HistoricalDataService';

const historicalService = new HistoricalDataService();

// Fetch and store historical data
const request = {
  location: { latitude: 40.7128, longitude: -74.0060 },
  startDate: new Date('2023-01-01'),
  endDate: new Date('2023-01-31'),
  sources: ['openweather', 'noaa']
};

const data = await historicalService.fetchAndStoreHistoricalData(request);

// Get data summary
const summary = await historicalService.getHistoricalDataSummary(request);

// Export data
const csvData = await historicalService.exportHistoricalData(request, 'csv');
```

**Methods:**

- `fetchAndStoreHistoricalData(request)`: Fetch and store historical data
- `getHistoricalDataSummary(request)`: Get metadata about stored data
- `backfillHistoricalData(location, days)`: Automated backfill process
- `exportHistoricalData(request, format)`: Export data in specified format

#### TrendAnalysisService

Advanced weather pattern analysis.

```typescript
import { TrendAnalysisService } from './src/services/TrendAnalysisService';

const trendService = new TrendAnalysisService();

// Analyze trends
const trendResult = await trendService.analyzeTrends(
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

// Seasonal analysis
const seasonalTrends = await trendService.getSeasonalTrends(location, 2023);
```

**Methods:**

- `analyzeTrends(location, start, end, options)`: Comprehensive trend analysis
- `getSeasonalTrends(location, year)`: Analyze seasonal patterns

## Data Models

### StandardizedWeatherData

```typescript
interface StandardizedWeatherData {
  id: string;                          // Unique identifier
  location: Location;                  // Geographic location
  timestamp: Date;                     // Observation time
  source: 'openweather' | 'noaa';     // Data source
  temperature: number;                 // Temperature in Celsius
  humidity: number;                    // Humidity percentage (0-100)
  pressure: number;                    // Atmospheric pressure in hPa
  windSpeed: number;                   // Wind speed in m/s
  windDirection: number;               // Wind direction in degrees (0-360)
  visibility: number;                  // Visibility in meters
  cloudCover: number;                  // Cloud coverage percentage (0-100)
  uvIndex?: number;                    // UV index (optional)
  description: string;                 // Weather description
  precipitationProbability?: number;   // Precipitation probability % (optional)
  precipitationAmount?: number;        // Precipitation amount in mm (optional)
  rawData: any;                       // Original API response
}
```

### Location

```typescript
interface Location {
  latitude: number;    // Decimal latitude
  longitude: number;   // Decimal longitude
  name?: string;      // Optional location name
}
```

### TrendResult

```typescript
interface TrendResult {
  location: Location;
  period: string;
  timeRange: { start: Date; end: Date };
  trends: {
    temperature?: TemperatureTrend;
    humidity?: HumidityTrend;
    pressure?: PressureTrend;
    wind?: WindTrend;
    precipitation?: PrecipitationTrend;
  };
  comparison?: TrendComparison;
  anomalies?: WeatherAnomaly[];
  summary: string;
}
```

## Configuration API

### Environment Variables

```typescript
// Required
OPENWEATHER_API_KEY=your_api_key
NOAA_API_TOKEN=your_token

// Optional with defaults
DATABASE_PATH=./data/weather.db
LOG_LEVEL=info
LOG_FILE=./logs/weather-aggregator.log
DATA_FETCH_INTERVAL_MINUTES=60
LOCATIONS=40.7128,-74.0060,NYC|34.0522,-118.2437,LA
```

### Programmatic Configuration

```typescript
import { config, validateConfig } from './src/utils/config';

// Access configuration
console.log(config.locations);
console.log(config.dataFetchIntervalMinutes);

// Validate configuration
try {
  validateConfig();
  console.log('Configuration valid');
} catch (error) {
  console.error('Configuration error:', error.message);
}
```

## Error Handling

### API Errors

All API methods throw descriptive errors:

```typescript
try {
  const data = await aggregator.aggregateCurrentWeather(location);
} catch (error) {
  if (error.message.includes('OpenWeather API error')) {
    // Handle OpenWeather API issues
  } else if (error.message.includes('NOAA API error')) {
    // Handle NOAA API issues
  } else {
    // Handle other errors
  }
}
```

### Common Error Types

- **Configuration Errors**: Missing API keys, invalid settings
- **Network Errors**: API connectivity issues
- **Data Errors**: Invalid weather data, validation failures
- **Database Errors**: Storage or query issues

## Rate Limiting

The system implements automatic rate limiting:

- **OpenWeather**: Respects API plan limits
- **NOAA**: Conservative rate limiting to avoid service disruption
- **Backoff Strategy**: Exponential backoff for failed requests
- **Circuit Breaker**: Temporary disabling of failed APIs

## Data Export Formats

### JSON Format

```json
{
  "id": "openweather-5128581-1640995200",
  "location": {
    "latitude": 40.7128,
    "longitude": -74.0060,
    "name": "New York City"
  },
  "timestamp": "2021-12-31T17:00:00.000Z",
  "source": "openweather",
  "temperature": 20.5,
  "humidity": 65,
  "pressure": 1013.25,
  "windSpeed": 5.2,
  "windDirection": 180,
  "visibility": 10000,
  "cloudCover": 25,
  "uvIndex": 3,
  "description": "clear sky",
  "precipitationProbability": null,
  "precipitationAmount": 0,
  "rawData": { ... }
}
```

### CSV Format

```csv
id,latitude,longitude,location_name,timestamp,source,temperature,humidity,pressure,wind_speed,wind_direction,visibility,cloud_cover,uv_index,description,precipitation_probability,precipitation_amount
openweather-5128581-1640995200,40.7128,-74.0060,New York City,2021-12-31T17:00:00.000Z,openweather,20.5,65,1013.25,5.2,180,10000,25,3,"clear sky",,0
```

## Performance Considerations

### Batch Operations

For large datasets, use batch operations:

```typescript
// Efficient: Process multiple locations in parallel
const promises = locations.map(location =>
  aggregator.aggregateCurrentWeather(location)
);
const results = await Promise.allSettled(promises);

// Inefficient: Sequential processing
for (const location of locations) {
  await aggregator.aggregateCurrentWeather(location);
}
```

### Database Queries

Use appropriate time ranges and filters:

```typescript
// Efficient: Specific time range and location
const data = await database.getWeatherData(
  location,
  startDate,
  endDate,
  'openweather'
);

// Inefficient: No filters
const allData = await database.getWeatherData(location);
```

## Examples

### Basic Data Collection

```typescript
import { SkyeWeatherApp } from './src/index';

async function collectWeatherData() {
  const app = new SkyeWeatherApp();

  try {
    await app.initialize();
    await app.runCommand('collect');
    console.log('Weather data collected successfully');
  } catch (error) {
    console.error('Error collecting data:', error);
  } finally {
    await app.stop();
  }
}

collectWeatherData();
```

### Historical Analysis

```typescript
import { HistoricalDataService, TrendAnalysisService } from './src/services';

async function analyzeWeatherTrends() {
  const historicalService = new HistoricalDataService();
  const trendService = new TrendAnalysisService();

  const location = { latitude: 40.7128, longitude: -74.0060 };
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);

  try {
    // Ensure we have data
    await historicalService.fetchAndStoreHistoricalData({
      location,
      startDate,
      endDate
    });

    // Analyze trends
    const trends = await trendService.analyzeTrends(location, startDate, endDate, {
      period: 'monthly',
      metrics: ['temperature', 'humidity', 'pressure'],
      includeComparison: true,
      anomalyDetection: true
    });

    console.log('Trend Analysis:', trends.summary);
    console.log('Anomalies detected:', trends.anomalies?.length || 0);

  } catch (error) {
    console.error('Error analyzing trends:', error);
  } finally {
    historicalService.close();
    trendService.close();
  }
}

analyzeWeatherTrends();
```

### Custom Data Processing

```typescript
import { WeatherDatabase } from './src/database/WeatherDatabase';

async function customAnalysis() {
  const database = new WeatherDatabase();

  try {
    const location = { latitude: 40.7128, longitude: -74.0060 };
    const data = await database.getWeatherData(location);

    // Custom processing
    const averageTemp = data.reduce((sum, item) => sum + item.temperature, 0) / data.length;
    const maxTemp = Math.max(...data.map(item => item.temperature));
    const minTemp = Math.min(...data.map(item => item.temperature));

    console.log(`Temperature Analysis:
      Average: ${averageTemp.toFixed(2)}°C
      Maximum: ${maxTemp}°C
      Minimum: ${minTemp}°C
      Data Points: ${data.length}
    `);

  } catch (error) {
    console.error('Error in custom analysis:', error);
  } finally {
    database.close();
  }
}

customAnalysis();
```