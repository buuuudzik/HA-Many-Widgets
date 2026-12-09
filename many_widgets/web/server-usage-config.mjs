export const serverEntities = {
  cpu: "sensor.system_monitor_obciazenie_procesora",
  cpu_temperature: "sensor.system_monitor_temperatura_procesora",
  memory: "sensor.system_monitor_memory_usage",
  disk: "sensor.system_monitor_disk_usage",
  disk_temperature: "sensor.hwmon_temperatures_ssdpr_px600_500_80",
  pi_temperature: "sensor.hwmon_temperatures_rp1_adc",
  last_boot: "sensor.system_monitor_ostatnie_uruchomienie",
  power_status: "binary_sensor.rpi_power_status",
  fan: "sensor.ha_fan_speed",
};

export const temperatureKeys = ["cpu_temperature", "disk_temperature", "pi_temperature"];
export const optionalServerCharts = [...temperatureKeys, "fan"];

export const diskHistoryDays = {day: 1, week: 7, month: 30};
export const defaultDiskHistory = "week";

export const loadHistoryMinutes = {raw: 0, max_5m: 5, max_15m: 15, max_30m: 30, max_1h: 60, max_1d: 1440};
