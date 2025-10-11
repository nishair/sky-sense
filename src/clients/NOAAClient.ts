import axios, { AxiosInstance } from 'axios';
import { Location, StandardizedWeatherData } from '../models/WeatherData';
import { logger } from '../utils/logger';
import { config } from '../utils/config';

interface NOAAStation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  elevation: number;
  distance?: number;
}

interface NOAAObservation {
  timestamp: string;
  temperature: {
    value: number;
    unitCode: string;
    qualityControl: string;
  };
  dewpoint: {
    value: number;
    unitCode: string;
    qualityControl: string;
  };
  windDirection: {
    value: number;
    unitCode: string;
    qualityControl: string;
  };
  windSpeed: {
    value: number;
    unitCode: string;
    qualityControl: string;
  };
  barometricPressure: {
    value: number;
    unitCode: string;
    qualityControl: string;
  };
  visibility: {
    value: number;
    unitCode: string;
    qualityControl: string;
  };
  textDescription: string;
  presentWeather?: Array<{
    intensity: string;
    modifier: string;
    weather: string;
  }>;
  cloudLayers?: Array<{
    base: {
      value: number;
      unitCode: string;
    };
    amount: string;
  }>;
}

export class NOAAClient {
  private client: AxiosInstance;
  private readonly baseUrl = 'https://api.weather.gov';

  constructor() {
    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: 15000,
      headers: {
        'User-Agent': 'SkyeWeatherAggregator/1.0 (contact@example.com)',
        'Accept': 'application/json'
      }
    });

    if (config.noaaApiToken) {
      this.client.defaults.headers.common['Authorization'] = `Bearer ${config.noaaApiToken}`;
    }

    this.client.interceptors.request.use(
      (config) => {
        logger.debug(`NOAA API request: ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => {
        logger.error('NOAA API request error:', error);
        return Promise.reject(error);
      }
    );

    this.client.interceptors.response.use(
      (response) => {
        logger.debug(`NOAA API response: ${response.status} ${response.statusText}`);
        return response;
      },
      (error) => {
        logger.error('NOAA API response error:', error.response?.data || error.message);
        return Promise.reject(error);
      }
    );
  }

  async getCurrentWeather(location: Location): Promise<StandardizedWeatherData> {
    try {
      // Find the nearest weather station
      const station = await this.findNearestStation(location);
      if (!station) {
        throw new Error('No NOAA weather station found near the specified location');
      }

      // Get current observations from the station
      const observations = await this.getStationObservations(station.id, 1);
      if (observations.length === 0) {
        throw new Error('No current weather observations available from NOAA station');
      }

      return this.standardizeWeatherData(observations[0], location, station);
    } catch (error) {
      logger.error(`Failed to fetch weather data from NOAA for location ${location.latitude},${location.longitude}:`, error);
      throw new Error(`NOAA API error: ${error}`);
    }
  }

  async getHistoricalWeather(
    location: Location,
    startDate: Date,
    endDate: Date
  ): Promise<StandardizedWeatherData[]> {
    try {
      const station = await this.findNearestStation(location);
      if (!station) {
        throw new Error('No NOAA weather station found near the specified location');
      }

      const observations = await this.getStationObservationsForPeriod(
        station.id,
        startDate,
        endDate
      );

      return observations.map(obs =>
        this.standardizeWeatherData(obs, location, station)
      );
    } catch (error) {
      logger.error(`Failed to fetch historical weather data from NOAA:`, error);
      throw new Error(`NOAA Historical API error: ${error}`);
    }
  }

  private async findNearestStation(location: Location): Promise<NOAAStation | null> {
    try {
      const response = await this.client.get<any>('/stations', {
        params: {
          limit: 50
        }
      });

      const stations = response.data.features || [];
      let nearestStation: NOAAStation | null = null;
      let minDistance = Infinity;

      for (const feature of stations) {
        const stationLat = feature.geometry.coordinates[1];
        const stationLon = feature.geometry.coordinates[0];
        const distance = this.calculateDistance(
          location.latitude, location.longitude,
          stationLat, stationLon
        );

        if (distance < minDistance) {
          minDistance = distance;
          nearestStation = {
            id: feature.properties.stationIdentifier,
            name: feature.properties.name,
            latitude: stationLat,
            longitude: stationLon,
            elevation: feature.properties.elevation?.value || 0,
            distance
          };
        }
      }

      logger.debug(`Found nearest NOAA station: ${nearestStation?.name} (${minDistance.toFixed(2)} km)`);
      return nearestStation;
    } catch (error) {
      logger.error('Error finding nearest NOAA station:', error);
      return null;
    }
  }

  private async getStationObservations(
    stationId: string,
    limit: number = 24
  ): Promise<NOAAObservation[]> {
    try {
      const response = await this.client.get<any>(`/stations/${stationId}/observations`, {
        params: { limit }
      });

      return response.data.features?.map((feature: any) => ({
        timestamp: feature.properties.timestamp,
        ...feature.properties
      })) || [];
    } catch (error) {
      logger.error(`Error getting observations for station ${stationId}:`, error);
      return [];
    }
  }

  private async getStationObservationsForPeriod(
    stationId: string,
    startDate: Date,
    endDate: Date
  ): Promise<NOAAObservation[]> {
    try {
      const response = await this.client.get<any>(`/stations/${stationId}/observations`, {
        params: {
          start: startDate.toISOString(),
          end: endDate.toISOString()
        }
      });

      return response.data.features?.map((feature: any) => ({
        timestamp: feature.properties.timestamp,
        ...feature.properties
      })) || [];
    } catch (error) {
      logger.error(`Error getting historical observations for station ${stationId}:`, error);
      return [];
    }
  }

  private standardizeWeatherData(
    observation: NOAAObservation,
    location: Location,
    station: NOAAStation
  ): StandardizedWeatherData {
    const timestamp = new Date(observation.timestamp);

    // Convert temperature from Celsius to Celsius (NOAA uses Celsius)
    const temperature = observation.temperature?.value || 0;

    // Calculate humidity from temperature and dewpoint
    const dewpoint = observation.dewpoint?.value || 0;
    const humidity = this.calculateRelativeHumidity(temperature, dewpoint);

    // Convert wind speed from m/s to m/s (already in correct units)
    const windSpeed = observation.windSpeed?.value || 0;
    const windDirection = observation.windDirection?.value || 0;

    // Convert pressure from Pa to hPa
    const pressure = observation.barometricPressure?.value
      ? observation.barometricPressure.value / 100
      : 1013.25;

    // Convert visibility from meters to meters (already correct)
    const visibility = observation.visibility?.value || 10000;

    // Estimate cloud cover from cloud layers
    const cloudCover = this.estimateCloudCover(observation.cloudLayers);

    return {
      id: `noaa-${station.id}-${Math.floor(timestamp.getTime() / 1000)}`,
      location: {
        latitude: location.latitude,
        longitude: location.longitude,
        name: location.name || station.name
      },
      timestamp,
      source: 'noaa',
      temperature,
      humidity,
      pressure,
      windSpeed,
      windDirection,
      visibility,
      cloudCover,
      uvIndex: undefined, // Not typically available from NOAA stations
      description: observation.textDescription || 'Unknown',
      precipitationProbability: undefined,
      precipitationAmount: undefined,
      rawData: observation
    };
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) * Math.cos(this.toRadians(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  private calculateRelativeHumidity(temperature: number, dewpoint: number): number {
    // Using the Magnus formula approximation
    const a = 17.27;
    const b = 237.7;

    const alpha = ((a * temperature) / (b + temperature)) + Math.log(Math.exp((a * dewpoint) / (b + dewpoint)));
    const humidity = 100 * Math.exp(alpha - ((a * temperature) / (b + temperature)));

    return Math.max(0, Math.min(100, humidity));
  }

  private estimateCloudCover(cloudLayers?: Array<{ amount: string }>): number {
    if (!cloudLayers || cloudLayers.length === 0) {
      return 0;
    }

    // Convert NOAA cloud coverage descriptors to percentages
    const coverageMap: { [key: string]: number } = {
      'CLR': 0,    // Clear
      'FEW': 25,   // Few (1/8 to 2/8)
      'SCT': 50,   // Scattered (3/8 to 4/8)
      'BKN': 75,   // Broken (5/8 to 7/8)
      'OVC': 100,  // Overcast (8/8)
      'VV': 100    // Vertical visibility (obscured)
    };

    // Take the maximum cloud coverage from all layers
    let maxCoverage = 0;
    for (const layer of cloudLayers) {
      const coverage = coverageMap[layer.amount] || 0;
      maxCoverage = Math.max(maxCoverage, coverage);
    }

    return maxCoverage;
  }

  async testConnection(): Promise<boolean> {
    try {
      await this.client.get('/stations?limit=1');
      logger.info('NOAA API connection test successful');
      return true;
    } catch (error) {
      logger.error('NOAA API connection test failed:', error);
      return false;
    }
  }
}