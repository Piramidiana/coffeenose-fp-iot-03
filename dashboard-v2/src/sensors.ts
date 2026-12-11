import type { Channel } from "./types";

/**
 * Sensor di tiap soket PCB (dari foto papan, label S1 sampai S6).
 * Kolom gas = gas target menurut datasheet umum sensor MQ.
 * S3 (MQ-2): soket terlihat masih kosong di foto.
 */
export const SENSOR_INFO: Record<Channel, { name: string; gas: string }> = {
  s1: { name: "MQ-135", gas: "VOC / amonia" },
  s2: { name: "MQ-3", gas: "Alkohol / etanol" },
  s3: { name: "MQ-2", gas: "Asap / LPG" },
  s4: { name: "MQ-7", gas: "CO" },
  s5: { name: "MQ-4", gas: "Metana" },
  s6: { name: "MQ-8", gas: "Hidrogen" },
};

export function sensorTitle(channel: Channel): string {
  const { name } = SENSOR_INFO[channel];
  return name ? `${channel.toUpperCase()} · ${name}` : channel.toUpperCase();
}
