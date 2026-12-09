# Build stage
FROM maven:3.9.6-eclipse-temurin-21-alpine AS builder

WORKDIR /app

COPY pom.xml .
COPY src ./src

RUN attempt=1; max_attempts=3; \
    until mvn clean package -Dmaven.test.skip=true -Pdocker -B; do \
        status=$?; \
        if [ "$attempt" -ge "$max_attempts" ]; then exit "$status"; fi; \
        echo "Maven build failed (attempt $attempt/$max_attempts); retrying in $((attempt * 10)) seconds..."; \
        sleep $((attempt * 10)); \
        attempt=$((attempt + 1)); \
    done

# Runtime stage
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

# Create non-root user
RUN addgroup -g 1000 -S appgroup && \
    adduser -u 1000 -S appuser -G appgroup

# Copy built JAR
COPY --from=builder --chown=appuser:appgroup /app/target/*.jar app.jar

USER appuser

EXPOSE 8080

# JVM configuration
ENV JAVA_OPTS="-Xms256m -Xmx768m -XX:+UseG1GC -XX:+UseContainerSupport -Duser.timezone=America/Sao_Paulo"

ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]