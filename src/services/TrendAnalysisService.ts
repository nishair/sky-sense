import { WeatherDatabase } from '../database/WeatherDatabase';
import { StandardizedWeatherData, Location } from '../models/WeatherData';
import { logger } from '../utils/logger';

export interface TrendAnalysisOptions {
  period: 'daily' | 'weekly' | 'monthly' | 'yearly';
  metrics: Array<'temperature' | 'humidity' | 'pressure' | 'wind' | 'precipitation'>;
  includeComparison?: boolean; // Compare with previous period
  anomalyDetection?: boolean;
}

export interface TrendResult {
  location: Location;
  period: string;
  timeRange: {
    start: Date;
    end: Date;
  };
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

export interface TemperatureTrend {
  average: number;
  minimum: number;
  maximum: number;
  range: number;
  dailyVariation: number;
  trend: 'increasing' | 'decreasing' | 'stable';
  changeRate: number; // °C per day
  heatIndex?: number;
}

export interface HumidityTrend {
  average: number;
  minimum: number;
  maximum: number;
  trend: 'increasing' | 'decreasing' | 'stable';
  dryDays: number; // Days with humidity < 30%
  humidDays: number; // Days with humidity > 80%
}

export interface PressureTrend {
  average: number;
  minimum: number;
  maximum: number;
  trend: 'increasing' | 'decreasing' | 'stable';
  volatility: number;
  stormIndicators: number; // Rapid pressure drops
}

export interface WindTrend {
  averageSpeed: number;
  maximumSpeed: number;
  dominantDirection: number;
  directionVariability: number;
  calmDays: number; // Days with wind speed < 2 m/s
  windyDays: number; // Days with wind speed > 10 m/s
}

export interface PrecipitationTrend {
  totalAmount: number;
  rainyDays: number;
  averageIntensity: number;
  maxDailyAmount: number;
  dryStreak: number; // Longest period without rain
}

export interface TrendComparison {
  temperatureChange: number;
  humidityChange: number;
  pressureChange: number;
  windSpeedChange: number;
  precipitationChange: number;
  significantChanges: string[];
}

export interface WeatherAnomaly {
  type: 'temperature' | 'pressure' | 'wind' | 'precipitation';
  severity: 'low' | 'medium' | 'high';
  timestamp: Date;
  value: number;
  expected: number;
  deviation: number;
  description: string;
}

export class TrendAnalysisService {
  private database: WeatherDatabase;

  constructor() {
    this.database = new WeatherDatabase();
  }

  async analyzeTrends(
    location: Location,
    startDate: Date,
    endDate: Date,
    options: TrendAnalysisOptions
  ): Promise<TrendResult> {
    logger.info(`Analyzing weather trends for ${location.latitude},${location.longitude} from ${startDate.toISOString()} to ${endDate.toISOString()}`);

    const weatherData = await this.database.getWeatherData(location, startDate, endDate);

    if (weatherData.length === 0) {
      throw new Error('No weather data available for trend analysis');
    }

    const trends: TrendResult['trends'] = {};

    // Analyze each requested metric
    if (options.metrics.includes('temperature')) {
      trends.temperature = this.analyzeTemperatureTrend(weatherData);
    }

    if (options.metrics.includes('humidity')) {
      trends.humidity = this.analyzeHumidityTrend(weatherData);
    }

    if (options.metrics.includes('pressure')) {
      trends.pressure = this.analyzePressureTrend(weatherData);
    }

    if (options.metrics.includes('wind')) {
      trends.wind = this.analyzeWindTrend(weatherData);
    }

    if (options.metrics.includes('precipitation')) {
      trends.precipitation = this.analyzePrecipitationTrend(weatherData);
    }

    let comparison: TrendComparison | undefined;
    if (options.includeComparison) {
      comparison = await this.compareWithPreviousPeriod(location, startDate, endDate, trends);
    }

    let anomalies: WeatherAnomaly[] | undefined;
    if (options.anomalyDetection) {
      anomalies = this.detectAnomalies(weatherData);
    }

    const summary = this.generateTrendSummary(trends, comparison, anomalies);

    return {
      location,
      period: options.period,
      timeRange: { start: startDate, end: endDate },
      trends,
      comparison,
      anomalies,
      summary
    };
  }

  async getSeasonalTrends(
    location: Location,
    year: number
  ): Promise<{ [season: string]: TrendResult }> {
    const seasons = {
      spring: { start: new Date(year, 2, 20), end: new Date(year, 5, 20) },
      summer: { start: new Date(year, 5, 21), end: new Date(year, 8, 22) },
      autumn: { start: new Date(year, 8, 23), end: new Date(year, 11, 20) },
      winter: { start: new Date(year, 11, 21), end: new Date(year + 1, 2, 19) }
    };

    const seasonalTrends: { [season: string]: TrendResult } = {};

    for (const [season, dates] of Object.entries(seasons)) {
      try {
        seasonalTrends[season] = await this.analyzeTrends(
          location,
          dates.start,
          dates.end,
          {
            period: 'monthly',
            metrics: ['temperature', 'humidity', 'pressure', 'wind', 'precipitation'],
            anomalyDetection: true
          }
        );
      } catch (error) {
        logger.warn(`Failed to analyze ${season} trends:`, error);
      }
    }

    return seasonalTrends;
  }

  private analyzeTemperatureTrend(data: StandardizedWeatherData[]): TemperatureTrend {
    const temperatures = data.map(d => d.temperature).filter(t => t !== undefined);

    if (temperatures.length === 0) {
      throw new Error('No temperature data available');
    }

    const average = temperatures.reduce((sum, temp) => sum + temp, 0) / temperatures.length;
    const minimum = Math.min(...temperatures);
    const maximum = Math.max(...temperatures);
    const range = maximum - minimum;

    // Calculate daily variation
    const dailyTemps = this.groupByDay(data, 'temperature');
    const dailyRanges = Object.values(dailyTemps).map(temps => Math.max(...temps) - Math.min(...temps));
    const dailyVariation = dailyRanges.reduce((sum, range) => sum + range, 0) / dailyRanges.length;

    // Calculate trend
    const { trend, changeRate } = this.calculateLinearTrend(data, 'temperature');

    return {
      average: Number(average.toFixed(2)),
      minimum,
      maximum,
      range: Number(range.toFixed(2)),
      dailyVariation: Number(dailyVariation.toFixed(2)),
      trend,
      changeRate: Number(changeRate.toFixed(4))
    };
  }

  private analyzeHumidityTrend(data: StandardizedWeatherData[]): HumidityTrend {
    const humidities = data.map(d => d.humidity).filter(h => h !== undefined);

    if (humidities.length === 0) {
      throw new Error('No humidity data available');
    }

    const average = humidities.reduce((sum, hum) => sum + hum, 0) / humidities.length;
    const minimum = Math.min(...humidities);
    const maximum = Math.max(...humidities);

    const { trend } = this.calculateLinearTrend(data, 'humidity');

    const dailyHumidities = this.groupByDay(data, 'humidity');
    const dryDays = Object.values(dailyHumidities).filter(
      dayHumidities => dayHumidities.some(h => h < 30)
    ).length;
    const humidDays = Object.values(dailyHumidities).filter(
      dayHumidities => dayHumidities.some(h => h > 80)
    ).length;

    return {
      average: Number(average.toFixed(1)),
      minimum,
      maximum,
      trend,
      dryDays,
      humidDays
    };
  }

  private analyzePressureTrend(data: StandardizedWeatherData[]): PressureTrend {
    const pressures = data.map(d => d.pressure).filter(p => p !== undefined);

    if (pressures.length === 0) {
      throw new Error('No pressure data available');
    }

    const average = pressures.reduce((sum, press) => sum + press, 0) / pressures.length;
    const minimum = Math.min(...pressures);
    const maximum = Math.max(...pressures);

    const { trend } = this.calculateLinearTrend(data, 'pressure');

    // Calculate volatility (standard deviation)
    const variance = pressures.reduce((sum, press) => sum + Math.pow(press - average, 2), 0) / pressures.length;
    const volatility = Math.sqrt(variance);

    // Detect storm indicators (rapid pressure drops)
    let stormIndicators = 0;
    for (let i = 1; i < data.length; i++) {
      const pressureDrop = data[i - 1].pressure - data[i].pressure;
      const timeDiff = (data[i].timestamp.getTime() - data[i - 1].timestamp.getTime()) / (1000 * 60 * 60); // hours
      if (timeDiff > 0 && pressureDrop / timeDiff > 2) { // Drop > 2 hPa/hour
        stormIndicators++;
      }
    }

    return {
      average: Number(average.toFixed(1)),
      minimum,
      maximum,
      trend,
      volatility: Number(volatility.toFixed(2)),
      stormIndicators
    };
  }

  private analyzeWindTrend(data: StandardizedWeatherData[]): WindTrend {
    const windSpeeds = data.map(d => d.windSpeed).filter(w => w !== undefined);
    const windDirections = data.map(d => d.windDirection).filter(w => w !== undefined);

    if (windSpeeds.length === 0) {
      throw new Error('No wind data available');
    }

    const averageSpeed = windSpeeds.reduce((sum, speed) => sum + speed, 0) / windSpeeds.length;
    const maximumSpeed = Math.max(...windSpeeds);

    // Calculate dominant wind direction using circular statistics
    const dominantDirection = this.calculateDominantWindDirection(windDirections);

    // Calculate direction variability
    const directionVariability = this.calculateWindDirectionVariability(windDirections);

    const dailyWindSpeeds = this.groupByDay(data, 'windSpeed');
    const calmDays = Object.values(dailyWindSpeeds).filter(
      daySpeeds => daySpeeds.every(speed => speed < 2)
    ).length;
    const windyDays = Object.values(dailyWindSpeeds).filter(
      daySpeeds => daySpeeds.some(speed => speed > 10)
    ).length;

    return {
      averageSpeed: Number(averageSpeed.toFixed(2)),
      maximumSpeed,
      dominantDirection: Number(dominantDirection.toFixed(0)),
      directionVariability: Number(directionVariability.toFixed(2)),
      calmDays,
      windyDays
    };
  }

  private analyzePrecipitationTrend(data: StandardizedWeatherData[]): PrecipitationTrend {
    const precipAmounts = data.map(d => d.precipitationAmount || 0);
    const totalAmount = precipAmounts.reduce((sum, amount) => sum + amount, 0);

    const dailyPrecip = this.groupByDay(data, 'precipitationAmount');
    const rainyDays = Object.values(dailyPrecip).filter(
      dayAmounts => dayAmounts.some(amount => (amount || 0) > 0.1)
    ).length;

    const maxDailyAmount = Math.max(...Object.values(dailyPrecip).map(
      dayAmounts => dayAmounts.reduce((sum, amount) => sum + (amount || 0), 0)
    ));

    const averageIntensity = rainyDays > 0 ? totalAmount / rainyDays : 0;

    // Calculate dry streak
    let dryStreak = 0;
    let currentStreak = 0;
    for (const dayAmounts of Object.values(dailyPrecip)) {
      const dayTotal = dayAmounts.reduce((sum, amount) => sum + (amount || 0), 0);
      if (dayTotal < 0.1) {
        currentStreak++;
        dryStreak = Math.max(dryStreak, currentStreak);
      } else {
        currentStreak = 0;
      }
    }

    return {
      totalAmount: Number(totalAmount.toFixed(2)),
      rainyDays,
      averageIntensity: Number(averageIntensity.toFixed(2)),
      maxDailyAmount: Number(maxDailyAmount.toFixed(2)),
      dryStreak
    };
  }

  private calculateLinearTrend(
    data: StandardizedWeatherData[],
    metric: keyof StandardizedWeatherData
  ): { trend: 'increasing' | 'decreasing' | 'stable'; changeRate: number } {
    const sortedData = data.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const values = sortedData.map(d => d[metric] as number).filter(v => v !== undefined);

    if (values.length < 2) {
      return { trend: 'stable', changeRate: 0 };
    }

    // Simple linear regression
    const n = values.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const sumX = x.reduce((sum, val) => sum + val, 0);
    const sumY = values.reduce((sum, val) => sum + val, 0);
    const sumXY = x.reduce((sum, val, i) => sum + val * values[i], 0);
    const sumXX = x.reduce((sum, val) => sum + val * val, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);

    // Convert slope to rate per day
    const timeSpanDays = (sortedData[n - 1].timestamp.getTime() - sortedData[0].timestamp.getTime()) / (1000 * 60 * 60 * 24);
    const changeRate = slope * (n - 1) / timeSpanDays;

    let trend: 'increasing' | 'decreasing' | 'stable';
    if (Math.abs(changeRate) < 0.01) {
      trend = 'stable';
    } else if (changeRate > 0) {
      trend = 'increasing';
    } else {
      trend = 'decreasing';
    }

    return { trend, changeRate };
  }

  private groupByDay(
    data: StandardizedWeatherData[],
    metric: keyof StandardizedWeatherData
  ): { [day: string]: number[] } {
    const grouped: { [day: string]: number[] } = {};

    for (const item of data) {
      const day = item.timestamp.toISOString().split('T')[0];
      const value = item[metric] as number;

      if (value !== undefined) {
        if (!grouped[day]) {
          grouped[day] = [];
        }
        grouped[day].push(value);
      }
    }

    return grouped;
  }

  private calculateDominantWindDirection(directions: number[]): number {
    if (directions.length === 0) return 0;

    // Convert to unit vectors and average
    let sumSin = 0;
    let sumCos = 0;

    for (const dir of directions) {
      const radians = (dir * Math.PI) / 180;
      sumSin += Math.sin(radians);
      sumCos += Math.cos(radians);
    }

    const avgSin = sumSin / directions.length;
    const avgCos = sumCos / directions.length;

    let dominantDir = (Math.atan2(avgSin, avgCos) * 180) / Math.PI;
    if (dominantDir < 0) dominantDir += 360;

    return dominantDir;
  }

  private calculateWindDirectionVariability(directions: number[]): number {
    if (directions.length === 0) return 0;

    const dominant = this.calculateDominantWindDirection(directions);

    // Calculate circular standard deviation
    let sumSquaredDiff = 0;
    for (const dir of directions) {
      let diff = Math.abs(dir - dominant);
      if (diff > 180) diff = 360 - diff;
      sumSquaredDiff += diff * diff;
    }

    return Math.sqrt(sumSquaredDiff / directions.length);
  }

  private detectAnomalies(data: StandardizedWeatherData[]): WeatherAnomaly[] {
    const anomalies: WeatherAnomaly[] = [];

    // Simple anomaly detection using standard deviation
    const temperatures = data.map(d => d.temperature);
    const tempMean = temperatures.reduce((sum, t) => sum + t, 0) / temperatures.length;
    const tempStd = Math.sqrt(temperatures.reduce((sum, t) => sum + Math.pow(t - tempMean, 2), 0) / temperatures.length);

    for (const item of data) {
      const tempDeviation = Math.abs(item.temperature - tempMean) / tempStd;

      if (tempDeviation > 3) {
        anomalies.push({
          type: 'temperature',
          severity: 'high',
          timestamp: item.timestamp,
          value: item.temperature,
          expected: tempMean,
          deviation: tempDeviation,
          description: `Extreme temperature: ${item.temperature}°C (${tempDeviation.toFixed(1)} std deviations from mean)`
        });
      } else if (tempDeviation > 2) {
        anomalies.push({
          type: 'temperature',
          severity: 'medium',
          timestamp: item.timestamp,
          value: item.temperature,
          expected: tempMean,
          deviation: tempDeviation,
          description: `Unusual temperature: ${item.temperature}°C (${tempDeviation.toFixed(1)} std deviations from mean)`
        });
      }
    }

    return anomalies.sort((a, b) => b.deviation - a.deviation);
  }

  private async compareWithPreviousPeriod(
    location: Location,
    startDate: Date,
    endDate: Date,
    currentTrends: TrendResult['trends']
  ): Promise<TrendComparison> {
    const periodLength = endDate.getTime() - startDate.getTime();
    const prevStartDate = new Date(startDate.getTime() - periodLength);
    const prevEndDate = new Date(startDate.getTime());

    try {
      const prevData = await this.database.getWeatherData(location, prevStartDate, prevEndDate);

      if (prevData.length === 0) {
        throw new Error('No previous period data available for comparison');
      }

      const prevTrends: TrendResult['trends'] = {};

      if (currentTrends.temperature) {
        prevTrends.temperature = this.analyzeTemperatureTrend(prevData);
      }
      if (currentTrends.humidity) {
        prevTrends.humidity = this.analyzeHumidityTrend(prevData);
      }
      if (currentTrends.pressure) {
        prevTrends.pressure = this.analyzePressureTrend(prevData);
      }
      if (currentTrends.wind) {
        prevTrends.wind = this.analyzeWindTrend(prevData);
      }
      if (currentTrends.precipitation) {
        prevTrends.precipitation = this.analyzePrecipitationTrend(prevData);
      }

      const significantChanges: string[] = [];

      const temperatureChange = currentTrends.temperature && prevTrends.temperature
        ? currentTrends.temperature.average - prevTrends.temperature.average
        : 0;

      const humidityChange = currentTrends.humidity && prevTrends.humidity
        ? currentTrends.humidity.average - prevTrends.humidity.average
        : 0;

      const pressureChange = currentTrends.pressure && prevTrends.pressure
        ? currentTrends.pressure.average - prevTrends.pressure.average
        : 0;

      const windSpeedChange = currentTrends.wind && prevTrends.wind
        ? currentTrends.wind.averageSpeed - prevTrends.wind.averageSpeed
        : 0;

      const precipitationChange = currentTrends.precipitation && prevTrends.precipitation
        ? currentTrends.precipitation.totalAmount - prevTrends.precipitation.totalAmount
        : 0;

      // Identify significant changes
      if (Math.abs(temperatureChange) > 2) {
        significantChanges.push(`Temperature ${temperatureChange > 0 ? 'increased' : 'decreased'} by ${Math.abs(temperatureChange).toFixed(1)}°C`);
      }
      if (Math.abs(humidityChange) > 10) {
        significantChanges.push(`Humidity ${humidityChange > 0 ? 'increased' : 'decreased'} by ${Math.abs(humidityChange).toFixed(1)}%`);
      }
      if (Math.abs(windSpeedChange) > 2) {
        significantChanges.push(`Wind speed ${windSpeedChange > 0 ? 'increased' : 'decreased'} by ${Math.abs(windSpeedChange).toFixed(1)} m/s`);
      }

      return {
        temperatureChange,
        humidityChange,
        pressureChange,
        windSpeedChange,
        precipitationChange,
        significantChanges
      };
    } catch (error) {
      logger.warn('Failed to compare with previous period:', error);
      return {
        temperatureChange: 0,
        humidityChange: 0,
        pressureChange: 0,
        windSpeedChange: 0,
        precipitationChange: 0,
        significantChanges: []
      };
    }
  }

  private generateTrendSummary(
    trends: TrendResult['trends'],
    comparison?: TrendComparison,
    anomalies?: WeatherAnomaly[]
  ): string {
    const summaryParts: string[] = [];

    if (trends.temperature) {
      summaryParts.push(`Temperature averaged ${trends.temperature.average}°C with a ${trends.temperature.trend} trend`);
    }

    if (trends.humidity) {
      summaryParts.push(`Humidity averaged ${trends.humidity.average}% with a ${trends.humidity.trend} trend`);
    }

    if (trends.pressure) {
      summaryParts.push(`Atmospheric pressure showed a ${trends.pressure.trend} trend`);
    }

    if (trends.wind) {
      summaryParts.push(`Wind speed averaged ${trends.wind.averageSpeed} m/s from ${trends.wind.dominantDirection}°`);
    }

    if (trends.precipitation) {
      summaryParts.push(`Total precipitation: ${trends.precipitation.totalAmount}mm over ${trends.precipitation.rainyDays} days`);
    }

    if (comparison && comparison.significantChanges.length > 0) {
      summaryParts.push(`Significant changes from previous period: ${comparison.significantChanges.join(', ')}`);
    }

    if (anomalies && anomalies.length > 0) {
      summaryParts.push(`${anomalies.length} weather anomalies detected`);
    }

    return summaryParts.join('. ') + '.';
  }

  close(): void {
    this.database.close();
  }
}