import sqlite3 from 'sqlite3';
import { StandardizedWeatherData, WeatherTrend, Location } from '../models/WeatherData';
import { logger } from '../utils/logger';
import { config } from '../utils/config';

export class WeatherDatabase {
  private db: sqlite3.Database;

  constructor() {
    this.db = new sqlite3.Database(config.databasePath, (err) => {
      if (err) {
        logger.error('Error opening database:', err);
        throw err;
      }
      logger.info(`Connected to SQLite database at ${config.databasePath}`);
    });

    this.initializeTables();
  }

  private initializeTables(): void {
    const createWeatherDataTable = `
      CREATE TABLE IF NOT EXISTS weather_data (
        id TEXT PRIMARY KEY,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        location_name TEXT,
        timestamp INTEGER NOT NULL,
        source TEXT NOT NULL,
        temperature REAL NOT NULL,
        humidity REAL NOT NULL,
        pressure REAL NOT NULL,
        wind_speed REAL NOT NULL,
        wind_direction REAL NOT NULL,
        visibility REAL NOT NULL,
        cloud_cover REAL NOT NULL,
        uv_index REAL,
        description TEXT NOT NULL,
        precipitation_probability REAL,
        precipitation_amount REAL,
        raw_data TEXT NOT NULL,
        created_at INTEGER DEFAULT (strftime('%s', 'now'))
      )
    `;

    const createIndexes = [
      'CREATE INDEX IF NOT EXISTS idx_timestamp ON weather_data(timestamp)',
      'CREATE INDEX IF NOT EXISTS idx_location ON weather_data(latitude, longitude)',
      'CREATE INDEX IF NOT EXISTS idx_source ON weather_data(source)',
      'CREATE INDEX IF NOT EXISTS idx_location_timestamp ON weather_data(latitude, longitude, timestamp)'
    ];

    this.db.serialize(() => {
      this.db.run(createWeatherDataTable, (err) => {
        if (err) {
          logger.error('Error creating weather_data table:', err);
          throw err;
        }
        logger.info('Weather data table initialized');
      });

      createIndexes.forEach(indexQuery => {
        this.db.run(indexQuery, (err) => {
          if (err) {
            logger.error('Error creating index:', err);
          }
        });
      });
    });
  }

  async insertWeatherData(data: StandardizedWeatherData): Promise<void> {
    return new Promise((resolve, reject) => {
      const query = `
        INSERT OR REPLACE INTO weather_data (
          id, latitude, longitude, location_name, timestamp, source,
          temperature, humidity, pressure, wind_speed, wind_direction,
          visibility, cloud_cover, uv_index, description,
          precipitation_probability, precipitation_amount, raw_data
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      const values = [
        data.id,
        data.location.latitude,
        data.location.longitude,
        data.location.name,
        Math.floor(data.timestamp.getTime() / 1000),
        data.source,
        data.temperature,
        data.humidity,
        data.pressure,
        data.windSpeed,
        data.windDirection,
        data.visibility,
        data.cloudCover,
        data.uvIndex,
        data.description,
        data.precipitationProbability,
        data.precipitationAmount,
        JSON.stringify(data.rawData)
      ];

      this.db.run(query, values, function(err) {
        if (err) {
          logger.error('Error inserting weather data:', err);
          reject(err);
        } else {
          logger.debug(`Inserted weather data with ID: ${data.id}`);
          resolve();
        }
      });
    });
  }

  async getWeatherData(
    location: Location,
    startTime?: Date,
    endTime?: Date,
    source?: string
  ): Promise<StandardizedWeatherData[]> {
    return new Promise((resolve, reject) => {
      let query = `
        SELECT * FROM weather_data
        WHERE latitude = ? AND longitude = ?
      `;
      const values: any[] = [location.latitude, location.longitude];

      if (startTime) {
        query += ' AND timestamp >= ?';
        values.push(Math.floor(startTime.getTime() / 1000));
      }

      if (endTime) {
        query += ' AND timestamp <= ?';
        values.push(Math.floor(endTime.getTime() / 1000));
      }

      if (source) {
        query += ' AND source = ?';
        values.push(source);
      }

      query += ' ORDER BY timestamp DESC';

      this.db.all(query, values, (err, rows: any[]) => {
        if (err) {
          logger.error('Error querying weather data:', err);
          reject(err);
        } else {
          const weatherData = rows.map(row => this.mapRowToWeatherData(row));
          resolve(weatherData);
        }
      });
    });
  }

  async calculateTrends(
    location: Location,
    startTime: Date,
    endTime: Date
  ): Promise<WeatherTrend | null> {
    return new Promise((resolve, reject) => {
      const query = `
        SELECT
          AVG(temperature) as avg_temp,
          MIN(temperature) as min_temp,
          MAX(temperature) as max_temp,
          AVG(humidity) as avg_humidity,
          AVG(pressure) as avg_pressure,
          AVG(wind_speed) as avg_wind_speed,
          AVG(wind_direction) as avg_wind_direction,
          SUM(COALESCE(precipitation_amount, 0)) as total_precipitation,
          COUNT(*) as data_points
        FROM weather_data
        WHERE latitude = ? AND longitude = ?
        AND timestamp >= ? AND timestamp <= ?
      `;

      const values = [
        location.latitude,
        location.longitude,
        Math.floor(startTime.getTime() / 1000),
        Math.floor(endTime.getTime() / 1000)
      ];

      this.db.get(query, values, (err, row: any) => {
        if (err) {
          logger.error('Error calculating trends:', err);
          reject(err);
        } else if (!row || row.data_points === 0) {
          resolve(null);
        } else {
          const trend: WeatherTrend = {
            location,
            timeRange: { start: startTime, end: endTime },
            averageTemperature: row.avg_temp,
            temperatureRange: {
              min: row.min_temp,
              max: row.max_temp
            },
            averageHumidity: row.avg_humidity,
            averagePressure: row.avg_pressure,
            averageWindSpeed: row.avg_wind_speed,
            dominantWindDirection: row.avg_wind_direction,
            totalPrecipitation: row.total_precipitation,
            dataPoints: row.data_points
          };
          resolve(trend);
        }
      });
    });
  }

  private mapRowToWeatherData(row: any): StandardizedWeatherData {
    return {
      id: row.id,
      location: {
        latitude: row.latitude,
        longitude: row.longitude,
        name: row.location_name
      },
      timestamp: new Date(row.timestamp * 1000),
      source: row.source,
      temperature: row.temperature,
      humidity: row.humidity,
      pressure: row.pressure,
      windSpeed: row.wind_speed,
      windDirection: row.wind_direction,
      visibility: row.visibility,
      cloudCover: row.cloud_cover,
      uvIndex: row.uv_index,
      description: row.description,
      precipitationProbability: row.precipitation_probability,
      precipitationAmount: row.precipitation_amount,
      rawData: JSON.parse(row.raw_data)
    };
  }

  close(): void {
    this.db.close((err) => {
      if (err) {
        logger.error('Error closing database:', err);
      } else {
        logger.info('Database connection closed');
      }
    });
  }
}