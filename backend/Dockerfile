# Backend image: builds the jar, then runs it on a slim Java 21 runtime as a non-root user.
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw --batch-mode --no-transfer-progress dependency:go-offline
COPY src src
RUN ./mvnw --batch-mode --no-transfer-progress -DskipTests package \
 && cp target/job-tracker-*.jar /app.jar

FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 app \
 && mkdir -p /data/tokens && chown -R app /data
COPY --from=build /app.jar /app/app.jar
USER app
ENV GMAIL_TOKENS_DIR=/data/tokens \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=60 -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
