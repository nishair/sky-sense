# Deployment Guide

## Overview

Sky-Sense supports multiple deployment strategies, from single-node Docker containers to distributed Kubernetes clusters. This guide covers all deployment options with detailed instructions.

## Quick Start Deployment

### Local Development

```bash
# Clone and setup
git clone <repository-url>
cd sky-sense
npm install

# Configure environment
cp .env.example .env
# Edit .env with your API keys

# Run in development mode
npm run dev
```

### Docker Compose (Recommended for Production)

```bash
# Clone repository
git clone <repository-url>
cd sky-sense

# Configure environment
cp .env.example .env
# Edit .env with production settings

# Start services
docker-compose up -d

# Check status
docker-compose ps
docker-compose logs sky-sense
```

## Environment Configuration

### Required Environment Variables

```bash
# API Credentials (Required)
OPENWEATHER_API_KEY=your_openweather_api_key_here
NOAA_API_TOKEN=your_noaa_api_token_here

# Database Configuration
DATABASE_PATH=./data/weather.db

# Logging Configuration
LOG_LEVEL=info
LOG_FILE=./logs/weather-aggregator.log

# Application Configuration
DATA_FETCH_INTERVAL_MINUTES=60
LOCATIONS=40.7128,-74.0060,New York|34.0522,-118.2437,Los Angeles
```

### Optional Environment Variables

```bash
# Initial backfill on startup
INITIAL_BACKFILL_DAYS=7

# Monitoring
GRAFANA_USER=admin
GRAFANA_PASSWORD=secure_password

# Node.js Configuration
NODE_ENV=production
```

## Docker Deployment

### Single Container

```bash
# Build image
docker build -t sky-sense .

# Run container
docker run -d \
  --name sky-sense-app \
  --restart unless-stopped \
  -p 3000:3000 \
  -v sky_sense_data:/app/data \
  -v sky_sense_logs:/app/logs \
  -e OPENWEATHER_API_KEY=your_key \
  -e NOAA_API_TOKEN=your_token \
  sky-sense
```

### Docker Compose (Full Stack)

```yaml
# docker-compose.yml
version: '3.8'

services:
  sky-sense:
    build: .
    container_name: sky-sense-app
    restart: unless-stopped
    environment:
      - NODE_ENV=production
      - OPENWEATHER_API_KEY=${OPENWEATHER_API_KEY}
      - NOAA_API_TOKEN=${NOAA_API_TOKEN}
      - DATA_FETCH_INTERVAL_MINUTES=60
    volumes:
      - weather_data:/app/data
      - weather_logs:/app/logs
    ports:
      - "3000:3000"
    healthcheck:
      test: ["CMD", "node", "-e", "console.log('Health check')"]
      interval: 30s
      timeout: 10s
      retries: 3

  # Optional: Monitoring stack
  grafana:
    image: grafana/grafana:latest
    container_name: sky-sense-grafana
    ports:
      - "3001:3000"
    environment:
      - GF_SECURITY_ADMIN_PASSWORD=${GRAFANA_PASSWORD:-admin}
    volumes:
      - grafana_data:/var/lib/grafana

volumes:
  weather_data:
  weather_logs:
  grafana_data:
```

### Docker Commands

```bash
# Start services
docker-compose up -d

# View logs
docker-compose logs -f sky-sense

# Scale services
docker-compose up -d --scale sky-sense=3

# Update services
docker-compose pull
docker-compose up -d

# Backup data
docker run --rm -v sky_sense_data:/data -v $(pwd):/backup alpine tar czf /backup/weather-data-backup.tar.gz -C /data .

# Restore data
docker run --rm -v sky_sense_data:/data -v $(pwd):/backup alpine tar xzf /backup/weather-data-backup.tar.gz -C /data
```

## Kubernetes Deployment

### Prerequisites

- Kubernetes cluster (1.20+)
- kubectl configured
- Persistent storage provisioner

### Basic Deployment

```yaml
# k8s/namespace.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: sky-sense
---
# k8s/configmap.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: sky-sense-config
  namespace: sky-sense
data:
  LOG_LEVEL: "info"
  DATA_FETCH_INTERVAL_MINUTES: "60"
  LOCATIONS: "40.7128,-74.0060,New York|34.0522,-118.2437,Los Angeles"
---
# k8s/secret.yaml
apiVersion: v1
kind: Secret
metadata:
  name: sky-sense-secrets
  namespace: sky-sense
type: Opaque
stringData:
  OPENWEATHER_API_KEY: "your_openweather_api_key"
  NOAA_API_TOKEN: "your_noaa_api_token"
---
# k8s/pvc.yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: sky-sense-data
  namespace: sky-sense
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 10Gi
---
# k8s/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: sky-sense
  namespace: sky-sense
  labels:
    app: sky-sense
spec:
  replicas: 2
  selector:
    matchLabels:
      app: sky-sense
  template:
    metadata:
      labels:
        app: sky-sense
    spec:
      containers:
      - name: sky-sense
        image: sky-sense:latest
        ports:
        - containerPort: 3000
        env:
        - name: NODE_ENV
          value: "production"
        - name: DATABASE_PATH
          value: "/app/data/weather.db"
        envFrom:
        - configMapRef:
            name: sky-sense-config
        - secretRef:
            name: sky-sense-secrets
        volumeMounts:
        - name: data
          mountPath: /app/data
        - name: logs
          mountPath: /app/logs
        resources:
          requests:
            cpu: 100m
            memory: 256Mi
          limits:
            cpu: 500m
            memory: 512Mi
        livenessProbe:
          exec:
            command:
            - node
            - -e
            - console.log('Health check')
          initialDelaySeconds: 30
          periodSeconds: 30
        readinessProbe:
          exec:
            command:
            - node
            - -e
            - console.log('Ready check')
          initialDelaySeconds: 10
          periodSeconds: 10
      volumes:
      - name: data
        persistentVolumeClaim:
          claimName: sky-sense-data
      - name: logs
        emptyDir: {}
---
# k8s/service.yaml
apiVersion: v1
kind: Service
metadata:
  name: sky-sense-service
  namespace: sky-sense
spec:
  selector:
    app: sky-sense
  ports:
  - port: 80
    targetPort: 3000
  type: ClusterIP
```

### Deploy to Kubernetes

```bash
# Apply all manifests
kubectl apply -f k8s/

# Check deployment status
kubectl get pods -n sky-sense
kubectl get services -n sky-sense

# View logs
kubectl logs -f deployment/sky-sense -n sky-sense

# Port forward for local access
kubectl port-forward service/sky-sense-service 3000:80 -n sky-sense
```

### Helm Chart (Advanced)

```yaml
# helm/sky-sense/Chart.yaml
apiVersion: v2
name: sky-sense
description: Weather Data Aggregator
version: 1.0.0
appVersion: 1.0.0

# helm/sky-sense/values.yaml
replicaCount: 2

image:
  repository: sky-sense
  tag: latest
  pullPolicy: IfNotPresent

config:
  logLevel: info
  dataFetchInterval: 60
  locations: "40.7128,-74.0060,New York|34.0522,-118.2437,Los Angeles"

secrets:
  openWeatherApiKey: ""
  noaaApiToken: ""

persistence:
  enabled: true
  size: 10Gi
  storageClass: ""

resources:
  requests:
    cpu: 100m
    memory: 256Mi
  limits:
    cpu: 500m
    memory: 512Mi

monitoring:
  enabled: false
  grafana:
    enabled: false
```

```bash
# Install with Helm
helm install sky-sense ./helm/sky-sense \
  --set secrets.openWeatherApiKey=your_key \
  --set secrets.noaaApiToken=your_token \
  --namespace sky-sense \
  --create-namespace
```

## Cloud Deployment

### AWS ECS

```json
{
  "family": "sky-sense",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "256",
  "memory": "512",
  "executionRoleArn": "arn:aws:iam::account:role/ecsTaskExecutionRole",
  "containerDefinitions": [
    {
      "name": "sky-sense",
      "image": "your-account.dkr.ecr.region.amazonaws.com/sky-sense:latest",
      "portMappings": [
        {
          "containerPort": 3000,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "NODE_ENV",
          "value": "production"
        }
      ],
      "secrets": [
        {
          "name": "OPENWEATHER_API_KEY",
          "valueFrom": "arn:aws:ssm:region:account:parameter/sky-sense/openweather-key"
        }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/sky-sense",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      }
    }
  ]
}
```

### Google Cloud Run

```yaml
# cloudrun.yaml
apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: sky-sense
  annotations:
    run.googleapis.com/ingress: all
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/maxScale: "10"
        run.googleapis.com/cpu-throttling: "false"
    spec:
      containers:
      - image: gcr.io/project-id/sky-sense:latest
        ports:
        - containerPort: 3000
        env:
        - name: NODE_ENV
          value: production
        - name: OPENWEATHER_API_KEY
          valueFrom:
            secretKeyRef:
              name: weather-secrets
              key: openweather-key
        resources:
          limits:
            cpu: 1000m
            memory: 512Mi
```

```bash
# Deploy to Cloud Run
gcloud run deploy sky-sense \
  --image gcr.io/project-id/sky-sense:latest \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated
```

### Azure Container Instances

```yaml
# azure-deployment.yaml
apiVersion: 2019-12-01
location: eastus
name: sky-sense-group
properties:
  containers:
  - name: sky-sense
    properties:
      image: your-registry.azurecr.io/sky-sense:latest
      ports:
      - port: 3000
        protocol: TCP
      environmentVariables:
      - name: NODE_ENV
        value: production
      - name: OPENWEATHER_API_KEY
        secureValue: your_api_key
      resources:
        requests:
          cpu: 0.5
          memoryInGb: 1
  osType: Linux
  restartPolicy: Always
  ipAddress:
    type: Public
    ports:
    - protocol: TCP
      port: 3000
```

## Monitoring and Observability

### Health Checks

```bash
# Docker health check
curl http://localhost:3000/health

# Kubernetes health check
kubectl get pods -n sky-sense
kubectl describe pod pod-name -n sky-sense
```

### Metrics Collection

```yaml
# prometheus.yml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'sky-sense'
    static_configs:
      - targets: ['sky-sense:3000']
```

### Log Aggregation

```yaml
# fluentd configuration for centralized logging
<source>
  @type tail
  path /app/logs/*.log
  pos_file /var/log/fluentd-sky-sense.log.pos
  tag sky-sense.*
  format json
</source>

<match sky-sense.**>
  @type elasticsearch
  host elasticsearch
  port 9200
  index_name sky-sense
</match>
```

## Performance Tuning

### Resource Allocation

```yaml
# Kubernetes resource recommendations
resources:
  requests:
    cpu: 100m      # Minimum CPU
    memory: 256Mi  # Minimum memory
  limits:
    cpu: 500m      # Maximum CPU
    memory: 512Mi  # Maximum memory
```

### Database Optimization

```bash
# SQLite optimization for production
PRAGMA journal_mode=WAL;
PRAGMA synchronous=NORMAL;
PRAGMA cache_size=10000;
PRAGMA temp_store=memory;
```

### Scaling Strategies

#### Horizontal Scaling

```bash
# Docker Compose scaling
docker-compose up -d --scale sky-sense=3

# Kubernetes scaling
kubectl scale deployment sky-sense --replicas=5 -n sky-sense

# Auto-scaling (HPA)
kubectl autoscale deployment sky-sense \
  --cpu-percent=70 \
  --min=2 \
  --max=10 \
  -n sky-sense
```

#### Vertical Scaling

```yaml
# Increase resource limits
resources:
  limits:
    cpu: 1000m
    memory: 1Gi
```

## Security Configuration

### Container Security

```dockerfile
# Security-hardened Dockerfile
FROM node:18-alpine AS production

# Security updates
RUN apk update && apk upgrade && apk add --no-cache dumb-init

# Non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodeuser -u 1001

# Set ownership
RUN chown -R nodeuser:nodejs /app
USER nodeuser

# Security headers
ENTRYPOINT ["dumb-init", "--"]
```

### Network Security

```yaml
# Kubernetes NetworkPolicy
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: sky-sense-netpol
  namespace: sky-sense
spec:
  podSelector:
    matchLabels:
      app: sky-sense
  policyTypes:
  - Ingress
  - Egress
  ingress:
  - from:
    - namespaceSelector:
        matchLabels:
          name: monitoring
    ports:
    - protocol: TCP
      port: 3000
  egress:
  - to: []
    ports:
    - protocol: TCP
      port: 443  # HTTPS only
```

### Secrets Management

```bash
# Kubernetes secrets
kubectl create secret generic sky-sense-secrets \
  --from-literal=OPENWEATHER_API_KEY=your_key \
  --from-literal=NOAA_API_TOKEN=your_token \
  -n sky-sense

# Docker secrets
echo "your_api_key" | docker secret create openweather_key -
```

## Backup and Recovery

### Data Backup

```bash
# Docker volume backup
docker run --rm \
  -v sky_sense_data:/data \
  -v $(pwd):/backup \
  alpine tar czf /backup/weather-data-$(date +%Y%m%d).tar.gz -C /data .

# Kubernetes backup
kubectl exec -it deployment/sky-sense -n sky-sense -- \
  tar czf - /app/data | \
  gzip > weather-data-$(date +%Y%m%d).tar.gz
```

### Automated Backup

```yaml
# Kubernetes CronJob for backup
apiVersion: batch/v1
kind: CronJob
metadata:
  name: sky-sense-backup
  namespace: sky-sense
spec:
  schedule: "0 2 * * *"  # Daily at 2 AM
  jobTemplate:
    spec:
      template:
        spec:
          containers:
          - name: backup
            image: alpine:latest
            command:
            - sh
            - -c
            - |
              tar czf /backup/weather-data-$(date +%Y%m%d).tar.gz -C /data .
              # Upload to cloud storage
            volumeMounts:
            - name: data
              mountPath: /data
            - name: backup
              mountPath: /backup
          restartPolicy: OnFailure
          volumes:
          - name: data
            persistentVolumeClaim:
              claimName: sky-sense-data
          - name: backup
            # Configure cloud storage volume
```

## Troubleshooting

### Common Issues

#### API Connection Failures

```bash
# Test API connectivity
npm start test

# Check logs for specific errors
docker-compose logs sky-sense | grep -i error

# Verify environment variables
kubectl describe pod pod-name -n sky-sense
```

#### Database Issues

```bash
# Check database permissions
ls -la /app/data/

# Verify SQLite integrity
sqlite3 /app/data/weather.db "PRAGMA integrity_check;"

# Check disk space
df -h
```

#### Memory Issues

```bash
# Monitor memory usage
docker stats sky-sense-app

# Check for memory leaks
kubectl top pods -n sky-sense

# Increase memory limits
kubectl edit deployment sky-sense -n sky-sense
```

### Log Analysis

```bash
# Real-time logs
docker-compose logs -f sky-sense
kubectl logs -f deployment/sky-sense -n sky-sense

# Error filtering
docker-compose logs sky-sense | grep ERROR

# JSON log parsing
kubectl logs deployment/sky-sense -n sky-sense | jq 'select(.level=="error")'
```

### Performance Monitoring

```bash
# Resource usage
docker stats

# Application metrics
curl http://localhost:3000/metrics

# Database performance
sqlite3 /app/data/weather.db ".timer on" "EXPLAIN QUERY PLAN SELECT * FROM weather_data LIMIT 10;"
```