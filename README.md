# Sky-Sense Weather Data Aggregator

A comprehensive weather data aggregation system that pulls data from multiple weather APIs (OpenWeather and NOAA), standardizes formats, aggregates historical data, and stores it in a data warehouse for trend analysis.

## Features

- **Multi-Source Data Collection**: Integrates with OpenWeather API and NOAA API
- **Data Standardization**: Converts all weather data to a unified format
- **Historical Data Management**: Fetches, stores, and manages historical weather data
- **Trend Analysis**: Advanced analytics for weather patterns and anomaly detection
- **Automated Scheduling**: Regular data collection with configurable intervals
- **Data Export**: Export weather data in JSON or CSV formats
- **Quality Validation**: Built-in data quality checks and validation

## Quick Start

### Prerequisites

- Node.js 16+ and npm
- OpenWeather API key (free at [openweathermap.org](https://openweathermap.org/api))
- NOAA API token (optional, from [weather.gov](https://www.weather.gov/documentation/services-web-api))

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd sky-sense
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your API keys and configuration
```

4. Build the application:
```bash
npm run build
```

5. Start the application:
```bash
npm start
```

## Configuration

Configure the application by editing the `.env` file:

```env
# Weather API Configuration
OPENWEATHER_API_KEY=your_openweather_api_key_here
NOAA_API_TOKEN=your_noaa_api_token_here

# Database Configuration
DATABASE_PATH=./data/weather.db

# Logging Configuration
LOG_LEVEL=info
LOG_FILE=./logs/weather-aggregator.log

# Aggregation Configuration
DATA_FETCH_INTERVAL_MINUTES=60
LOCATIONS=40.7128,-74.0060,New York|34.0522,-118.2437,Los Angeles
```

## Usage

### Command Line Interface

#### Start in daemon mode (continuous operation):
```bash
npm start
```

#### Run specific commands:

**Collect current weather data for all locations:**
```bash
npm start collect
```

**Backfill historical data (default 30 days):**
```bash
npm start backfill [days]
```

**Generate trend analysis reports:**
```bash
npm start trends
```

**Test API connections:**
```bash
npm start test
```

**Export weather data:**
```bash
npm start export <latitude> <longitude> <days_back> [format]
# Example: npm start export 40.7128 -74.0060 7 csv
```

### Programmatic Usage

```typescript
import { SkyeWeatherApp } from './src/index';

const app = new SkyeWeatherApp();

// Initialize and collect data
await app.initialize();
await app.runCommand('collect');
await app.stop();
```

## API Documentation

### Weather Data Model

The application standardizes all weather data into a unified format:

```typescript
interface StandardizedWeatherData {
  id: string;
  location: Location;
  timestamp: Date;
  source: 'openweather' | 'noaa';
  temperature: number; // Celsius
  humidity: number; // Percentage
  pressure: number; // hPa
  windSpeed: number; // m/s
  windDirection: number; // degrees
  visibility: number; // meters
  cloudCover: number; // percentage
  uvIndex?: number;
  description: string;
  precipitationProbability?: number;
  precipitationAmount?: number;
  rawData: any; // Original API response
}
```

### Services

#### WeatherAggregator
- Collects current weather data from multiple sources
- Handles data validation and storage
- Manages API rate limiting and error handling

#### HistoricalDataService
- Fetches and manages historical weather data
- Identifies and fills data gaps
- Provides data export functionality

#### TrendAnalysisService
- Analyzes weather trends and patterns
- Detects anomalies and unusual weather events
- Generates comprehensive trend reports

## Architecture

```
src/
├── clients/           # API clients for weather services
├── database/          # Database operations and models
├── models/           # TypeScript interfaces and types
├── services/         # Core business logic services
├── utils/           # Utility functions and configuration
└── index.ts         # Main application entry point
```

## Data Storage

Weather data is stored in a SQLite database with the following structure:

- **weather_data**: Main table storing all weather observations
- Indexes on timestamp, location, and source for efficient querying
- Automatic data deduplication based on timestamp and source

## Error Handling

The application includes comprehensive error handling:

- API connection failures with automatic retry logic
- Data validation and quality checks
- Graceful degradation when one API is unavailable
- Detailed logging for debugging and monitoring

## Monitoring and Logging

- Structured logging with Winston
- Configurable log levels (debug, info, warn, error)
- Log rotation and file management
- Real-time monitoring of data collection status

## Development

### Scripts

```bash
npm run dev          # Start in development mode with auto-reload
npm run build        # Build TypeScript to JavaScript
npm run test         # Run test suite
npm run lint         # Run ESLint
npm run typecheck    # Run TypeScript type checking
```

### Testing

Run the test suite:
```bash
npm test
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Run the test suite and linting
6. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For issues and questions:
- Create an issue on GitHub
- Check the logs for detailed error information
- Verify API keys and network connectivity
