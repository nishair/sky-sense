export interface Location {
  latitude: number;
  longitude: number;
  name?: string;
}

export interface StandardizedWeatherData {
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
  precipitationProbability?: number; // percentage
  precipitationAmount?: number; // mm
  rawData: any; // Original API response
}

export interface WeatherTrend {
  location: Location;
  timeRange: {
    start: Date;
    end: Date;
  };
  averageTemperature: number;
  temperatureRange: {
    min: number;
    max: number;
  };
  averageHumidity: number;
  averagePressure: number;
  averageWindSpeed: number;
  dominantWindDirection: number;
  totalPrecipitation: number;
  dataPoints: number;
}