# Contributing to Sky-Sense

We welcome contributions to Sky-Sense! This guide will help you get started with contributing to the project.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [Project Structure](#project-structure)
- [Coding Standards](#coding-standards)
- [Testing Guidelines](#testing-guidelines)
- [Submitting Changes](#submitting-changes)
- [Release Process](#release-process)

## Code of Conduct

By participating in this project, you agree to abide by our Code of Conduct:

- **Be respectful**: Treat all community members with respect and kindness
- **Be inclusive**: Welcome newcomers and help them contribute
- **Be constructive**: Provide helpful feedback and suggestions
- **Be professional**: Maintain a professional attitude in all interactions

## Getting Started

### Prerequisites

- Node.js 18+ and npm
- Git
- TypeScript knowledge
- Weather API understanding (OpenWeather, NOAA)

### First Contribution

1. **Star the repository** to show your support
2. **Fork the repository** to your GitHub account
3. **Clone your fork** locally
4. **Create a feature branch** for your changes
5. **Make your changes** following our guidelines
6. **Submit a pull request** with a clear description

## Development Setup

### Initial Setup

```bash
# Fork and clone the repository
git clone https://github.com/your-username/sky-sense.git
cd sky-sense

# Install dependencies
npm install

# Create environment file
cp .env.example .env
# Edit .env with your API keys for testing

# Run the application in development mode
npm run dev
```

### Development Commands

```bash
# Start development server with auto-reload
npm run dev

# Build the project
npm run build

# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Run linting
npm run lint

# Fix linting issues
npm run lint:fix

# Type checking
npm run typecheck

# Run all checks (before committing)
npm run pre-commit
```

### Environment Setup for Testing

```bash
# Test environment variables
OPENWEATHER_API_KEY=test_key_for_development
NOAA_API_TOKEN=test_token_for_development
DATABASE_PATH=./test-data/weather.db
LOG_LEVEL=debug
```

## Project Structure

```
sky-sense/
├── src/
│   ├── clients/           # API clients for external services
│   │   ├── OpenWeatherClient.ts
│   │   └── NOAAClient.ts
│   ├── database/          # Database operations
│   │   └── WeatherDatabase.ts
│   ├── models/           # TypeScript interfaces and types
│   │   └── WeatherData.ts
│   ├── services/         # Business logic services
│   │   ├── WeatherAggregator.ts
│   │   ├── HistoricalDataService.ts
│   │   └── TrendAnalysisService.ts
│   ├── utils/           # Utility functions
│   │   ├── config.ts
│   │   └── logger.ts
│   ├── __tests__/       # Test files
│   │   ├── clients/
│   │   ├── services/
│   │   ├── database/
│   │   └── utils/
│   └── index.ts         # Main application entry point
├── docs/                # Documentation
├── .github/             # GitHub workflows and templates
├── docker/              # Docker configuration
└── scripts/            # Build and deployment scripts
```

## Coding Standards

### TypeScript Guidelines

#### Interfaces and Types

```typescript
// Use interfaces for object shapes
interface WeatherData {
  temperature: number;
  humidity: number;
  timestamp: Date;
}

// Use type aliases for unions and primitives
type WeatherSource = 'openweather' | 'noaa';
type TemperatureUnit = 'celsius' | 'fahrenheit';

// Use enums for constants
enum LogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error'
}
```

#### Function Declarations

```typescript
// Use explicit return types for public methods
async function fetchWeatherData(location: Location): Promise<WeatherData[]> {
  // Implementation
}

// Use arrow functions for callbacks and short functions
const processData = (data: WeatherData[]) => data.filter(item => item.temperature > 0);

// Use proper error handling
async function safeApiCall<T>(apiCall: () => Promise<T>): Promise<T | null> {
  try {
    return await apiCall();
  } catch (error) {
    logger.error('API call failed:', error);
    return null;
  }
}
```

#### Class Structure

```typescript
export class WeatherService {
  private readonly client: ApiClient;
  private readonly logger: Logger;

  constructor(client: ApiClient, logger: Logger) {
    this.client = client;
    this.logger = logger;
  }

  // Public methods first
  public async getData(): Promise<WeatherData[]> {
    return this.fetchAndValidate();
  }

  // Private methods last
  private async fetchAndValidate(): Promise<WeatherData[]> {
    // Implementation
  }
}
```

### Naming Conventions

```typescript
// Variables and functions: camelCase
const weatherData = await fetchCurrentWeather();

// Constants: UPPER_SNAKE_CASE
const MAX_RETRY_ATTEMPTS = 3;
const DEFAULT_TIMEOUT_MS = 5000;

// Classes: PascalCase
class WeatherAggregator {}

// Interfaces: PascalCase with descriptive names
interface WeatherApiResponse {}
interface DatabaseConnection {}

// Files: PascalCase for classes, camelCase for utilities
// WeatherClient.ts
// configUtils.ts
```

### Error Handling

```typescript
// Use custom error classes
export class WeatherApiError extends Error {
  constructor(
    message: string,
    public readonly source: string,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = 'WeatherApiError';
  }
}

// Handle errors appropriately
async function fetchWeatherData(location: Location): Promise<WeatherData> {
  try {
    return await apiClient.getCurrentWeather(location);
  } catch (error) {
    if (error instanceof WeatherApiError) {
      logger.error(`Weather API error from ${error.source}:`, error.message);
      throw error;
    }

    logger.error('Unexpected error:', error);
    throw new WeatherApiError('Failed to fetch weather data', 'unknown');
  }
}
```

### Logging Standards

```typescript
// Use structured logging
logger.info('Starting weather data collection', {
  location: location.name,
  sources: ['openweather', 'noaa'],
  timestamp: new Date().toISOString()
});

// Log levels
logger.debug('Detailed debugging information');
logger.info('General information about application flow');
logger.warn('Warning about potential issues');
logger.error('Error conditions that need attention');

// Include context in error logs
logger.error('Failed to fetch weather data', {
  error: error.message,
  location: location,
  source: 'openweather',
  retryCount: 3
});
```

## Testing Guidelines

### Test Structure

```typescript
// Use descriptive test names
describe('WeatherAggregator', () => {
  describe('aggregateCurrentWeather', () => {
    it('should fetch data from multiple sources and store in database', async () => {
      // Test implementation
    });

    it('should handle partial failures gracefully', async () => {
      // Test implementation
    });

    it('should validate data quality before storage', async () => {
      // Test implementation
    });
  });
});
```

### Test Patterns

#### Unit Tests

```typescript
// Mock external dependencies
jest.mock('../../clients/OpenWeatherClient');
const MockedOpenWeatherClient = OpenWeatherClient as jest.MockedClass<typeof OpenWeatherClient>;

describe('WeatherService Unit Tests', () => {
  let service: WeatherService;
  let mockClient: jest.Mocked<OpenWeatherClient>;

  beforeEach(() => {
    mockClient = new MockedOpenWeatherClient() as jest.Mocked<OpenWeatherClient>;
    service = new WeatherService(mockClient);
  });

  it('should process weather data correctly', async () => {
    // Arrange
    const mockData = createMockWeatherData();
    mockClient.getCurrentWeather.mockResolvedValue(mockData);

    // Act
    const result = await service.processWeatherData(testLocation);

    // Assert
    expect(result).toHaveLength(1);
    expect(result[0].temperature).toBe(20.5);
    expect(mockClient.getCurrentWeather).toHaveBeenCalledTimes(1);
  });
});
```

#### Integration Tests

```typescript
describe('Weather Data Integration Tests', () => {
  let database: WeatherDatabase;
  let aggregator: WeatherAggregator;

  beforeEach(async () => {
    // Use test database
    database = new WeatherDatabase('./test-integration.db');
    aggregator = new WeatherAggregator();
  });

  afterEach(async () => {
    await database.close();
    // Clean up test database
  });

  it('should collect and store weather data end-to-end', async () => {
    // Test actual data flow without mocking
  });
});
```

### Test Data Helpers

```typescript
// Create reusable test data factories
export function createMockWeatherData(overrides: Partial<WeatherData> = {}): WeatherData {
  return {
    id: 'test-id-' + Date.now(),
    location: { latitude: 40.7128, longitude: -74.0060 },
    timestamp: new Date(),
    source: 'openweather',
    temperature: 20.5,
    humidity: 65,
    pressure: 1013.25,
    windSpeed: 5.2,
    windDirection: 180,
    visibility: 10000,
    cloudCover: 25,
    description: 'Test weather',
    rawData: { test: true },
    ...overrides
  };
}

export function createMockLocation(overrides: Partial<Location> = {}): Location {
  return {
    latitude: 40.7128,
    longitude: -74.0060,
    name: 'Test Location',
    ...overrides
  };
}
```

### Test Coverage Requirements

- **Minimum Coverage**: 80% overall
- **Critical Paths**: 95% coverage for core services
- **New Features**: 90% coverage required
- **API Clients**: Focus on error handling and data transformation

```bash
# Run tests with coverage
npm test -- --coverage

# Coverage thresholds in jest.config.js
coverageThreshold: {
  global: {
    branches: 80,
    functions: 80,
    lines: 80,
    statements: 80
  },
  './src/services/': {
    branches: 90,
    functions: 90,
    lines: 90,
    statements: 90
  }
}
```

## Submitting Changes

### Pull Request Process

1. **Create Feature Branch**
   ```bash
   git checkout -b feature/add-weather-alerts
   # or
   git checkout -b fix/database-connection-issue
   # or
   git checkout -b docs/update-api-documentation
   ```

2. **Make Your Changes**
   - Follow coding standards
   - Add tests for new functionality
   - Update documentation if needed
   - Ensure all tests pass

3. **Commit Your Changes**
   ```bash
   # Follow conventional commit format
   git commit -m "feat: add weather alert notifications"
   git commit -m "fix: resolve database connection timeout"
   git commit -m "docs: update API documentation for new endpoints"
   ```

4. **Push and Create PR**
   ```bash
   git push origin feature/add-weather-alerts
   ```

### Commit Message Format

Use [Conventional Commits](https://conventionalcommits.org/) format:

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting, etc.)
- `refactor`: Code refactoring
- `test`: Adding or updating tests
- `chore`: Maintenance tasks

**Examples:**
```bash
feat(api): add weather alert endpoints
fix(database): resolve connection timeout issues
docs(readme): update installation instructions
test(services): add unit tests for weather aggregator
refactor(clients): improve error handling in API clients
```

### Pull Request Template

```markdown
## Description
Brief description of the changes made.

## Type of Change
- [ ] Bug fix (non-breaking change which fixes an issue)
- [ ] New feature (non-breaking change which adds functionality)
- [ ] Breaking change (fix or feature that would cause existing functionality to not work as expected)
- [ ] Documentation update

## How Has This Been Tested?
- [ ] Unit tests
- [ ] Integration tests
- [ ] Manual testing

## Checklist:
- [ ] My code follows the style guidelines of this project
- [ ] I have performed a self-review of my own code
- [ ] I have commented my code, particularly in hard-to-understand areas
- [ ] I have made corresponding changes to the documentation
- [ ] My changes generate no new warnings
- [ ] I have added tests that prove my fix is effective or that my feature works
- [ ] New and existing unit tests pass locally with my changes

## Screenshots (if applicable):

## Additional Notes:
```

### Code Review Process

1. **Automated Checks**: All CI checks must pass
2. **Peer Review**: At least one maintainer approval required
3. **Testing**: All new code must have appropriate tests
4. **Documentation**: Updates must include relevant documentation changes

### Review Criteria

**Code Quality:**
- Follows project coding standards
- Appropriate error handling
- Performance considerations
- Security best practices

**Testing:**
- Adequate test coverage
- Tests are meaningful and test the right things
- Edge cases are covered

**Documentation:**
- Code is self-documenting or well-commented
- API changes are documented
- README updates if needed

## Release Process

### Versioning

We follow [Semantic Versioning](https://semver.org/):

- **MAJOR**: Breaking changes
- **MINOR**: New features (backward compatible)
- **PATCH**: Bug fixes (backward compatible)

### Release Checklist

1. **Pre-release**
   - [ ] All tests passing
   - [ ] Documentation updated
   - [ ] CHANGELOG.md updated
   - [ ] Version numbers updated

2. **Release**
   - [ ] Create release branch
   - [ ] Tag the release
   - [ ] Build and publish artifacts
   - [ ] Deploy to staging
   - [ ] Deploy to production

3. **Post-release**
   - [ ] Verify deployment
   - [ ] Monitor for issues
   - [ ] Update project boards
   - [ ] Announce release

### Changelog Format

```markdown
# Changelog

## [1.2.0] - 2023-12-01

### Added
- Weather alert notifications
- Support for additional weather sources
- Export data in multiple formats

### Changed
- Improved error handling in API clients
- Updated database schema for better performance

### Fixed
- Database connection timeout issues
- Memory leak in trend analysis service

### Deprecated
- Legacy API endpoints (will be removed in v2.0.0)

### Security
- Updated dependencies to fix security vulnerabilities
```

## Development Best Practices

### Performance Considerations

```typescript
// Use efficient data structures
const locationMap = new Map<string, Location>();

// Batch operations when possible
const promises = locations.map(loc => fetchWeatherData(loc));
const results = await Promise.allSettled(promises);

// Use streaming for large datasets
async function* processLargeDataset(data: AsyncIterable<WeatherData>) {
  for await (const item of data) {
    yield processWeatherItem(item);
  }
}
```

### Security Practices

```typescript
// Validate input data
function validateLocation(location: unknown): Location {
  if (!isValidLocation(location)) {
    throw new Error('Invalid location data');
  }
  return location as Location;
}

// Sanitize external data
function sanitizeWeatherDescription(description: string): string {
  return description.replace(/[<>]/g, '');
}

// Use environment variables for sensitive data
const apiKey = process.env.OPENWEATHER_API_KEY;
if (!apiKey) {
  throw new Error('OPENWEATHER_API_KEY environment variable is required');
}
```

### Documentation Standards

```typescript
/**
 * Aggregates weather data from multiple sources for a given location.
 *
 * @param location - The geographic location to fetch weather data for
 * @param options - Optional configuration for the aggregation process
 * @returns Promise that resolves to an array of standardized weather data
 *
 * @throws {WeatherApiError} When all weather sources fail
 * @throws {ValidationError} When location data is invalid
 *
 * @example
 * ```typescript
 * const location = { latitude: 40.7128, longitude: -74.0060 };
 * const weatherData = await aggregator.aggregateCurrentWeather(location);
 * console.log(weatherData[0].temperature);
 * ```
 */
async function aggregateCurrentWeather(
  location: Location,
  options?: AggregationOptions
): Promise<StandardizedWeatherData[]> {
  // Implementation
}
```

## Getting Help

- **Documentation**: Check the [docs](../README.md) directory
- **Issues**: Search existing [GitHub issues](https://github.com/your-org/sky-sense/issues)
- **Discussions**: Use [GitHub Discussions](https://github.com/your-org/sky-sense/discussions) for questions
- **Chat**: Join our community chat (if available)

## Recognition

Contributors will be recognized in:
- CONTRIBUTORS.md file
- Release notes
- Project README
- Annual contributor highlights

Thank you for contributing to Sky-Sense! 🌤️