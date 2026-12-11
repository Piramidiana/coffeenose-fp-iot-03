#pragma once

namespace coffeenose {
// Historical HTTP path retained only as a migration reference; never used by
// the MQTT firmware transport.
constexpr char kTelemetryPath[] = "/api/v1/measurements";
constexpr char kSchemaVersion[] = "1.0";
constexpr char kDeviceOrigin[] = "DEVICE";
constexpr char kSimulatedOrigin[] = "SIMULATED";
constexpr char kTelemetryTopicPrefix[] = "coffeenose/";
constexpr char kTelemetryTopicSuffix[] = "/telemetry";
constexpr char kStatusTopicSuffix[] = "/status";
}  // namespace coffeenose
