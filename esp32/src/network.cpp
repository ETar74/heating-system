
#include "network.h"
#include "timekeeper.h"
#include "sensors.h"
#include "control.h"
#include <HTTPUpdate.h>  // 🆕 НОВОЕ: Библиотека для OTA обновлений
#include "storage.h"   // 🛑 ДОБАВИТЬ ЭТУ СТРОКУ
#include <LITTLEFS.h>

Network network;

void Network::begin() {
    connectWiFi();
    lastHeartbeat = 0;
    lastWifiCheck = 0;
    cmdCount = 0;
    cmdHead = 0;
    // Инициализация буфера телеметрии
    initTelemetryBuffer();
    lastBufferedTime = 0;
}

void Network::connectWiFi() {
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    Serial.printf("[Network] Подключение к Wi-Fi: '%s'...\\n", WIFI_SSID);

    int attempts = 0;
    while (WiFi.status() != WL_CONNECTED && attempts < 20) {
        delay(500);
        Serial.print(".");
        attempts++;
    }

    if (WiFi.status() == WL_CONNECTED) {
        wifiConnected = true;
        Serial.printf("\\n[Network] ✅ Wi-Fi подключен! IP адрес ESP32: %s\\n", WiFi.localIP().toString().c_str());

        // 🆕 ВСТАВИТЬ СЮДА ТЕСТ TCP СОЕДИНЕНИЯ:
        WiFiClient testClient;
        Serial.printf("[Network] 🧪 Тест прямого TCP-соединения с %s:%d ...\\n", SERVER_HOST, SERVER_PORT);
        if (testClient.connect(SERVER_HOST, SERVER_PORT, 3000)) {
            Serial.println("[Network] ✅ TCP СОЕДИНЕНИЕ УСПЕШНО! Порт открыт, сеть работает.");
            testClient.stop();
        } else {
            Serial.println("[Network] ❌ TCP СОЕДИНЕНИЕ НЕВОЗМОЖНО! Телефон/сеть блокирует порт 3000.");
        }

        //needNtpSync = true;
    } else {
        wifiConnected = false;
        Serial.println("\\n[Network] ❌ ОШИБКА: Не удалось подключиться к Wi-Fi.");
    }
}

void Network::checkWiFi() {
    if (millis() - lastWifiCheck < WIFI_CHECK_INTERVAL) return;
    lastWifiCheck = millis();

    if (WiFi.status() != WL_CONNECTED) {
        Serial.println("[Network] ⚠️ Wi-Fi отключен, попытка переподключения...");
        wifiConnected = false;
        connectWiFi();
    } else {
        wifiConnected = true;
    }
}

void Network::update() {
    // 🚀 Если WebSocket только что подключился — сразу проверяем команды
    extern bool wsJustConnected;
    if (wsJustConnected) {
        wsJustConnected = false;
        Serial.println("[Network] WebSocket reconnected, checking pending commands...");
        fetchCommands();
    }

    checkWiFi();

    // Periodic OTA check (once per hour)
    if (millis() - lastOtaCheck >= OTA_CHECK_INTERVAL_MS) {
        checkOtaUpdate();
    }

    // 🛑 Буферизация работает ВСЕГДА, когда нет связи с сервером,
    // даже если Wi-Fi отключён. Но только если NTP синхронизирован.
    bool needBuffer = (!wifiConnected) || (!serverConnected);
    if (needBuffer) {
        if (millis() - lastBufferedTime >= BUFFER_INTERVAL_MS) {
            if (!timekeeper.isSynced()) {
                Serial.println("[Network] ⚠️ NTP not synced, skip buffering");
            } else {
                SensorData d = sensors.getData();
                float vals[5] = { d.room, d.boiler, d.floor, d.accumulator, d.outdoor };
                uint32_t ts = timekeeper.getUnixTimestamp();
                storeTelemetry(ts, vals);
                lastBufferedTime = millis();
                Serial.printf("[Network] 💾 Buffered telemetry while offline (records=%u, used=%u, free=%u)\n",
                              telIndex.validCount,
                              telIndex.writeOffset,
                              (unsigned)(TELEMETRY_BUFFER_SIZE - telIndex.writeOffset));
            }
        }
    }

    // Если Wi-Fi нет — выходим (буфер уже записан)
    if (!wifiConnected) {
        if (millis() - lastWifiCheck >= WIFI_CHECK_INTERVAL) {
            checkWiFi();
        }
        return;
    }

    // Если Wi-Fi есть, но сервер недоступен — backoff + попытки sync
    if (!serverConnected) {
        if (retryDelay == 0) {
            retryDelay = NETWORK_BASE_RETRY_MS;
            retryCount = 0;
        }
        if (millis() - lastHeartbeat >= retryDelay) {
            lastHeartbeat = millis();
            if (syncWithServer()) {
                retryDelay = 0;
                retryCount = 0;
            } else {
                retryCount++;
                if (retryCount >= NETWORK_MAX_RETRIES) retryCount = NETWORK_MAX_RETRIES;
                retryDelay = (uint32_t)(NETWORK_BASE_RETRY_MS * pow(NETWORK_RETRY_MULTIPLIER, retryCount));
                if (retryDelay > NETWORK_MAX_RETRY_MS) retryDelay = NETWORK_MAX_RETRY_MS;
                Serial.printf("[Network] Backoff: попытка %d, задержка %lu мс\n", retryCount, retryDelay);
            }
        }
        return;
    }

    // Если всё онлайн — heartbeat sync
    if (millis() - lastHeartbeat >= SERVER_HEARTBEAT) {
        lastHeartbeat = millis();
        if (!syncWithServer()) {
            serverConnected = false;
            retryDelay = NETWORK_BASE_RETRY_MS;
            retryCount = 0;
        }
    }
}

bool Network::syncWithServer() {
    if (!wifiConnected) return false;
    Serial.println("[Network] 🔌 Попытка синхронизации с сервером...");

    if (sendSync()) {
        serverConnected = true;
        // После успешной отправки синхронизируем буфер телеметрии
        flushTelemetryBuffer();
        // Получить pending команды от сервера
        fetchCommands();
        // 2. 🛑 НОВОЕ: Обрабатываем и подтверждаем их!
        processPendingCommands();
        return true;
    } else {
        serverConnected = false;
        Serial.println("[Network] ❌ Не удалось синхронизироваться с сервером.");
        return false;
    }
}

String Network::buildSyncPayload() {
    JsonDocument doc;
    SensorData d = sensors.getData();
    DeviceStates st = control.getStates();
    SystemSettings s = control.settings;

    doc["deviceId"] = DEVICE_ID;
    doc["timestamp"] = millis() / 1000;
    doc["uptime"] = millis() / 1000;
    doc["firmware"] = FIRMWARE_VERSION;
    // FIX-2026-12-06: device_time + ntp_synced in sync payload
    doc["device_time"] = timekeeper.getUnixTimestamp();   // Unix
    doc["ntp_synced"]  = timekeeper.isSynced();

    JsonObject settings = doc["settings"].to<JsonObject>();
    settings["boiler_temp_threshold_on"]  = s.boiler_threshold_on;
    settings["boiler_temp_threshold_off"] = s.boiler_threshold_off;
    settings["boiler_temp_target"]        = s.boiler_threshold_on; // Для обратной совместимости

    settings["floor_temp_threshold_on"]   = s.floor_threshold_on;
    settings["floor_temp_threshold_off"]  = s.floor_threshold_off;
    settings["floor_temp_target"]         = s.floor_threshold_on;

    settings["room_temp_threshold_on"]    = s.room_target_on;
    settings["room_temp_threshold_off"]   = s.room_target_off;
    settings["room_temp_target"]          = s.room_target_on;

    settings["accumulator_temp_threshold_on"]  = s.TA_target_on;
    settings["accumulator_temp_threshold_off"] = s.TA_target_off;
    settings["accumulator_temp_target"]        = s.TA_target_on;

    settings["manual_timeout"] = s.manual_timeout;
    settings["night_start"]    = s.night_start;
    settings["night_end"]      = s.night_end;

    // ===== РАСПИСАНИЕ (Schedule) внутри settings =====
    settings["schedule"] = JsonArray();
    JsonArray schedArr = settings["schedule"].to<JsonArray>();
    for (int devId = 0; devId < DEVICE_COUNT; devId++) {
        JsonObject devObj = schedArr.add<JsonObject>();
        const DeviceSchedule &sched = s.schedule[devId];
        
        devObj["slots"] = JsonArray();
        JsonArray slotsArr = devObj["slots"].to<JsonArray>();
        for (int slotIdx = 0; slotIdx < SCHEDULE_SLOTS_PER_DEVICE; slotIdx++) {
            JsonObject slotObj = slotsArr.add<JsonObject>();
            slotObj["enabled"] = sched.slots[slotIdx].enabled;
            slotObj["startH"]  = sched.slots[slotIdx].startH;
            slotObj["startM"]  = sched.slots[slotIdx].startM;
            slotObj["endH"]    = sched.slots[slotIdx].endH;
            slotObj["endM"]    = sched.slots[slotIdx].endM;
        }
    }
    Serial.printf("[Network] Schedule synced: %d devices\n", DEVICE_COUNT);

    JsonObject telemetry = doc["telemetry"].to<JsonObject>();
    telemetry["room_temp"] = d.room;
    telemetry["boiler_temp"] = d.boiler;
    telemetry["floor_temp"] = d.floor;
    telemetry["accumulator_temp"] = d.accumulator;
    telemetry["outdoor_temp"] = d.outdoor;

    JsonObject deviceStatus = doc["device_status"].to<JsonObject>();
    deviceStatus["boiler"] = st.boiler ? "on" : "off";
    deviceStatus["elec_boiler"] = st.elec_boiler ? "on" : "off";
    deviceStatus["floor_pump"] = st.floor_pump ? "on" : "off";
    deviceStatus["radiator_pump"] = st.radiator_pump ? "on" : "off";

    JsonObject phases = doc["phases"].to<JsonObject>();
    phases["L1"] = control.phaseL1;
    phases["L2"] = control.phaseL2;
    phases["L3"] = control.phaseL3;

    JsonArray events = doc["events"].to<JsonArray>();
    while (control.hasPendingEvents() && events.size() < 5) {
        DeviceEvent e = control.getNextEvent();
        JsonObject ev = events.add<JsonObject>();
        ev["id"] = e.id;
        ev["timestamp"] = e.timestamp;
        ev["type"] = e.type;
        ev["message"] = e.message;
    }

    String output;
    serializeJson(doc, output);
    return output;
}

bool Network::fetchCommands() {
    HTTPClient http;
    String url = String("http://") + SERVER_HOST + ":" + SERVER_PORT + "/api/commands/pending";
    Serial.printf("[Network] 📡 Запрос pending команд (GET): %s\n", url.c_str());

    http.begin(url);
    http.addHeader("Authorization", "Bearer " DEVICE_TOKEN);
    http.setTimeout(5000);
    int httpCode = http.GET();

    if (httpCode == HTTP_CODE_OK) {
        String response = http.getString();
        Serial.printf("[Network] ✅ Получено pending команд. Длина: %d\n", response.length());

        JsonDocument doc;
        DeserializationError error = deserializeJson(doc, response);

        if (!error && doc.is<JsonArray>()) {
            JsonArray commands = doc.as<JsonArray>();
            for (JsonObject cmd : commands) {
                if (cmdCount < 10) {
                    ServerCommand &sc = commandQueue[(cmdHead + cmdCount) % 10];
                    sc.id = cmd["id"];
                    
                    // Читаем поле "command" (как в бэкенде), с fallback на "type"
                    sc.type = cmd["command"] | cmd["type"] | "";

                    JsonObject p = cmd["payload"];
                    if (p["key"].is<const char*>()) {
                        sc.payloadKey = p["key"].as<String>();
                        
                        // ИСПРАВЛЕНИЕ: Проверяем тип значения
                        if (p["value"].is<float>() || p["value"].is<int>()) {
                            sc.payloadValue = p["value"].as<float>();
                            sc.payloadString = ""; // Очищаем строку
                        } else if (p["value"].is<const char*>()) {
                            sc.payloadValue = 0.0; // Сбрасываем число
                            sc.payloadString = p["value"].as<String>(); // Сохраняем строку (для времени)
                        }
                    }
                    if (p["device"].is<const char*>()) {
                        sc.payloadDevice = p["device"].as<String>();
                        sc.payloadAction = p["action"].as<String>();
                    }
                    
                    // Явная проверка на SET_SCHEDULE и логирование всего payload
                    if (sc.type == "SET_SCHEDULE" || sc.type == "GET_SCHEDULE") {
                        String jsonStr;
                        serializeJson(p, jsonStr);
                        sc.payloadString = jsonStr;
                        Serial.printf("[Network] 📋 Schedule command received: '%s'\n", sc.type.c_str());
                        Serial.printf("[Network] 📦 Payload: %s\n", jsonStr.c_str());
                    }
                    cmdCount++;
                }
            }
        } else {
            Serial.printf("[Network] ❌ JSON parse error: %s\n", error.c_str());
        }
        http.end();
        return true;
    } else {
        Serial.printf("[Network] ❌ Ошибка получения pending команд. HTTP: %d\n", httpCode);
        http.end();
        return false;
    }
}

void Network::processPendingCommands() {
    while (hasPendingCommands()) {
        ServerCommand cmd = getNextCommand();
        Serial.printf("[Network] 🔄 Processing command ID: %d, Type: '%s'\n", cmd.id, cmd.type.c_str());

        if (cmd.type == "SET_SCHEDULE") {
            Serial.println("[Network] 📋 Applying SET_SCHEDULE...");
            
            JsonDocument doc;
            DeserializationError error = deserializeJson(doc, cmd.payloadString);
            
            if (!error) {
                int devId = doc["deviceId"] | 0;
                JsonArray slots = doc["slots"];
                
                if (devId >= 0 && devId < DEVICE_COUNT && slots.size() > 0) {
                    for (size_t i = 0; i < slots.size() && i < SCHEDULE_SLOTS_PER_DEVICE; i++) {
                        JsonObject slot = slots[i];
                        control.settings.schedule[devId].slots[i].enabled = slot["enabled"] | false;
                        control.settings.schedule[devId].slots[i].startH  = slot["startH"] | 0;
                        control.settings.schedule[devId].slots[i].startM  = slot["startM"] | 0;
                        control.settings.schedule[devId].slots[i].endH    = slot["endH"] | 0;
                        control.settings.schedule[devId].slots[i].endM    = slot["endM"] | 0;
                    }
                    
                    storage.saveSettings(control.settings);
                    Serial.println("[Network] ✅ Schedule applied and saved to NVS");
                    acknowledgeCommand(cmd.id, true, "Schedule updated successfully");
                } else {
                    Serial.printf("[Network] ❌ Invalid schedule payload: devId=%d, slotsSize=%d\n", devId, slots.size());
                    acknowledgeCommand(cmd.id, false, "Invalid payload structure");
                }
            } else {
                Serial.printf("[Network] ❌ JSON parse error: %s\n", error.c_str());
                acknowledgeCommand(cmd.id, false, "JSON parse error");
            }
        } 
        else if (cmd.type == "SET_SETTING") {
            Serial.println("[Network] ⚙️ Applying SET_SETTING...");
            
            if (cmd.payloadKey.length() > 0) {
                String key = cmd.payloadKey;
                float val = cmd.payloadValue; // Берем значение как float
                
                Serial.printf("[Network] Setting %s = %.2f\n", key.c_str(), val);

                // Применяем числовые настройки
                if (key == "room_temp_threshold_on") control.settings.room_target_on = val;
                else if (key == "room_temp_threshold_off") control.settings.room_target_off = val;
                else if (key == "boiler_temp_threshold_on") control.settings.boiler_threshold_on = val;
                else if (key == "boiler_temp_threshold_off") control.settings.boiler_threshold_off = val;
                else if (key == "floor_temp_threshold_on") control.settings.floor_threshold_on = val;
                else if (key == "floor_temp_threshold_off") control.settings.floor_threshold_off = val;
                else if (key == "accumulator_temp_threshold_on") control.settings.TA_target_on = val;
                else if (key == "accumulator_temp_threshold_off") control.settings.TA_target_off = val;
                else if (key == "manual_timeout") control.settings.manual_timeout = (uint16_t)val;
                
                // Применяем строковые настройки (время)
                else if (key == "night_start") {
                    strncpy(control.settings.night_start, cmd.payloadString.c_str(), sizeof(control.settings.night_start));
                    control.settings.night_start[sizeof(control.settings.night_start) - 1] = '\0';
                }
                else if (key == "night_end") {
                    strncpy(control.settings.night_end, cmd.payloadString.c_str(), sizeof(control.settings.night_end));
                    control.settings.night_end[sizeof(control.settings.night_end) - 1] = '\0';
                }
                
                storage.saveSettings(control.settings);
                Serial.println("[Network] ✅ Setting applied and saved to NVS");
                acknowledgeCommand(cmd.id, true, "Setting updated successfully");
            } else {
                Serial.println("[Network] ❌ Invalid setting payload (no key)");
                acknowledgeCommand(cmd.id, false, "Invalid payload");
            }
        }
        else {
            Serial.printf("[Network] ⚠️ Unknown command type: '%s' (acknowledging to remove from queue)\n", cmd.type.c_str());
            acknowledgeCommand(cmd.id, false, "Unknown command type");
        }
    }
}

bool Network::isConnected() { return wifiConnected && serverConnected; }
bool Network::hasPendingCommands() { return cmdCount > 0; }

ServerCommand Network::getNextCommand() {
    if (cmdCount == 0) return {0, "", "", 0, "", ""};
    ServerCommand cmd = commandQueue[cmdHead];
    cmdHead = (cmdHead + 1) % 10;
    cmdCount--;
    return cmd;
}

void Network::acknowledgeCommand(uint32_t id, bool success, const char* message) {
    HTTPClient http;
    // 🛑 FIX: Убедись, что этот URL точно совпадает с роутом в твоем backend (device.js или commands.js)
    String url = String("http://") + SERVER_HOST + ":" + SERVER_PORT + "/api/commands/" + id + "/executed";
    Serial.printf("[Network] 📤 Подтверждение команды %d: %s\n", id, url.c_str());

    http.begin(url);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("Authorization", "Bearer " DEVICE_TOKEN);
    http.setTimeout(3000);

    JsonDocument doc;
    doc["success"] = success;
    doc["message"] = message;

    String payload;
    serializeJson(doc, payload);

    int httpCode = http.POST(payload);
    if (httpCode == HTTP_CODE_OK || httpCode == 200) {
        Serial.printf("[Network] ✅ Команда %d успешно подтверждена сервером.\n", id);
    } else {
        Serial.printf("[Network] ❌ Ошибка подтверждения команды %d. HTTP: %d, Error: %s\n", 
                      id, httpCode, http.errorToString(httpCode).c_str());
    }
    http.end();
}
bool Network::initTelemetryBuffer() {
    if (!LittleFS.begin()) {
        Serial.println("[Network] ❌ LittleFS mount failed, attempting to format...");
        if (!LittleFS.format()) {
            Serial.println("[Network] ❌ LittleFS format failed");
            return false;
        }
        if (!LittleFS.begin()) {
            Serial.println("[Network] ❌ LittleFS mount failed after format");
            return false;
        }
        Serial.println("[Network] ✅ LittleFS formatted and mounted");
    }
    
    // 🛑 ИСПРАВЛЕНИЕ: Создаем файл данных, если его нет
    if (!LittleFS.exists(TELEMETRY_DATA_FILE)) {
        File f = LittleFS.open(TELEMETRY_DATA_FILE, "w");
        if (f) {
            f.close();
            Serial.println("[Network] ✅ Created empty telemetry data file");
        } else {
            Serial.println("[Network] ❌ Failed to create telemetry data file");
        }
    }

    // Load index
    File idxFile = LittleFS.open(TELEMETRY_IDX_FILE, "r");
    if (!idxFile) {
        // No index file, start from scratch
        telIndex.writeOffset = 0;
        telIndex.validCount = 0;
        Serial.println("[Network] 💾 Telemetry index file not found, starting fresh");
    } else {
        if (idxFile.size() == sizeof(telIndex)) {
            idxFile.readBytes((char*)&telIndex, sizeof(telIndex));
            Serial.printf("[Network] 💾 Loaded telemetry index: writeOffset=%u, validCount=%u\n", telIndex.writeOffset, telIndex.validCount);
        } else {
            Serial.println("[Network] ⚠️ Index file size mismatch, resetting");
            telIndex.writeOffset = 0;
            telIndex.validCount = 0;
        }
        idxFile.close();
    }
    bufferInitialized = true;
    Serial.println("[Network] ✅ Telemetry buffer initialized");
    return true;
}

void Network::saveIndex() {
    File idxFile = LittleFS.open(TELEMETRY_IDX_FILE, "w");
    if (!idxFile) {
        Serial.println("[Network] ❌ Failed to open index file for writing");
        return;
    }
    idxFile.write((const uint8_t*)&telIndex, sizeof(telIndex));
    idxFile.close();
    Serial.printf("[Network] 💾 Saved telemetry index: writeOffset=%u, validCount=%u\\n", telIndex.writeOffset, telIndex.validCount);
}

void Network::storeTelemetry(uint32_t timestamp, const float values[5]) {
    if (!bufferInitialized) return;

    // 🛑 Проверка валидности времени: 2020-01-01 ... 2100-01-01
    if (timestamp < 1577836800UL || timestamp > 4102444800UL) {
        Serial.printf("[Network] ⚠️ Invalid timestamp %lu, skip buffering\n", timestamp);
        return;
    }

    // 🛑 Проверка переполнения буфера (по TELEMETRY_BUFFER_SIZE из config.h)
    const size_t recordSize = sizeof(uint32_t) + 5 * sizeof(float); // 24 байта
    if (telIndex.writeOffset + recordSize > TELEMETRY_BUFFER_SIZE) {
        Serial.printf("[Network] ⚠️ Telemetry buffer full (used=%u / %u), skip writing\n",
                      telIndex.writeOffset, (unsigned)TELEMETRY_BUFFER_SIZE);
        return;
    }

    File dataFile = LittleFS.open(TELEMETRY_DATA_FILE, "a");
    if (!dataFile) {
        Serial.println("[Network] ❌ Failed to open telemetry data file for append");
        return;
    }
    // Write timestamp
    dataFile.write((const uint8_t*)&timestamp, sizeof(timestamp));
    // Write floats
    for (int i = 0; i < 5; i++) {
        dataFile.write((const uint8_t*)&values[i], sizeof(float));
    }
    dataFile.close();

    telIndex.writeOffset += recordSize;
    telIndex.validCount++;
    saveIndex();

    Serial.printf("[Network] 💾 Stored telemetry record at offset %u (records=%u, used=%u, free=%u)\n",
                  telIndex.writeOffset - recordSize,
                  telIndex.validCount,
                  telIndex.writeOffset,
                  (unsigned)(TELEMETRY_BUFFER_SIZE - telIndex.writeOffset));
}

void Network::flushTelemetryBuffer() {
    if (!bufferInitialized) return;

    File dataFile = LittleFS.open(TELEMETRY_DATA_FILE, "r");
    if (!dataFile) {
        Serial.println("[Network] ⚠️ No telemetry data file to flush");
        return;
    }

    const size_t recordSize = sizeof(uint32_t) + 5 * sizeof(float);
    size_t fileSize = dataFile.size();
    size_t recordCount = fileSize / recordSize;

    if (recordCount == 0) {
        dataFile.close();
        Serial.println("[Network] ℹ️ Telemetry buffer empty");
        return;
    }

    Serial.printf("[Network] 🔄 Flushing %u telemetry records in batches of 30...\n", recordCount);

    const size_t BATCH_SIZE = 30; // 🛑 30 записей за один HTTP
    size_t recordsSent = 0;
    uint32_t timestamp;
    float values[5];

    while (dataFile.available() >= recordSize) {
        // 🛑 Собираем пачку из 30 записей
        JsonDocument doc;
        JsonArray arr = doc.to<JsonArray>();

        size_t batchCount = 0;
        while (batchCount < BATCH_SIZE && dataFile.available() >= recordSize) {
            dataFile.readBytes((char*)&timestamp, sizeof(timestamp));
            for (int i = 0; i < 5; i++) {
                dataFile.readBytes((char*)&values[i], sizeof(float));
            }

            JsonObject item = arr.add<JsonObject>();
            item["timestamp"] = timestamp;
            item["room_temp"] = values[0];
            item["boiler_temp"] = values[1];
            item["floor_temp"] = values[2];
            item["accumulator_temp"] = values[3];
            item["outdoor_temp"] = values[4];

            batchCount++;
        }

        if (batchCount == 0) break;

        String payload;
        serializeJson(doc, payload);

        HTTPClient http;
        String telemetryUrl = String("http://") + SERVER_HOST + ":" + SERVER_PORT + "/api/device/telemetry";
        http.begin(telemetryUrl);
        http.addHeader("Content-Type", "application/json");
        http.addHeader("Authorization", "Bearer " DEVICE_TOKEN);
        int httpResponseCode = http.POST(payload);

        if (httpResponseCode == HTTP_CODE_OK) {
            time_t rawtime = (time_t)timestamp;
            struct tm *timeinfo = gmtime(&rawtime);
            char timebuf[32];
            strftime(timebuf, sizeof(timebuf), "%d.%m.%Y %H:%M:%S", timeinfo);

            Serial.printf("[Network] 📤 Telemetry batch sent, HTTP code: %d (last timestamp=%lu, UTC %s)\n",
                          httpResponseCode, timestamp, timebuf);
            recordsSent += batchCount;
        } else {
            Serial.printf("[Network] ❌ HTTP POST failed, code: %d\n", httpResponseCode);
            break; // ошибка — прерываем, чтобы не спамить
        }
        http.end();
    }

    dataFile.close();

    if (recordsSent == recordCount) {
        File truncateFile = LittleFS.open(TELEMETRY_DATA_FILE, "w");
        if (!truncateFile) {
            Serial.println("[Network] ❌ Failed to truncate telemetry data file");
        } else {
            truncateFile.close();
        }
        telIndex.writeOffset = 0;
        telIndex.validCount = 0;
        saveIndex();
        Serial.println("[Network] ✅ Telemetry buffer flushed and cleared");
    } else {
        Serial.printf("[Network] ⚠️ Sent %u of %u records, keeping buffer for retry\n",
                      recordsSent, recordCount);
    }
}

String Network::buildTelemetryPayload(uint32_t timestamp, const float values[5]) {
    JsonDocument doc;
    doc["timestamp"] = timestamp;
    doc["room_temp"] = values[0];
    doc["boiler_temp"] = values[1];
    doc["floor_temp"] = values[2];
    doc["accumulator_temp"] = values[3];
    doc["outdoor_temp"] = values[4];
    String payload;
    serializeJson(doc, payload);
    return payload;
}


// 🆕 НОВОЕ: Реализация OTA методов
bool Network::hasOtaUpdate() {
    return otaAvailable;
}

String Network::getOtaVersion() {
    return otaVersion;
}

String Network::getOtaUrl() {
    return otaUrl;
}

bool Network::performOTA() {
    if (!otaAvailable || otaUrl.isEmpty()) {
        Serial.println("[Network] ❌ OTA: Нет доступного обновления или URL пуст");
        return false;
    }

    Serial.printf("[Network] 🔄 OTA: Начинаем обновление до версии %s с %s\\n", otaVersion.c_str(), otaUrl.c_str());

    WiFiClient client;
    client.setTimeout(OTA_TIMEOUT_MS); // Таймаут задаём для клиента, а не для httpUpdate

    httpUpdate.rebootOnUpdate(true); // Правильное имя метода в ESP32 Core (без "set")

    // Начинаем процесс обновления
    t_httpUpdate_return ret = httpUpdate.update(client, otaUrl);

    switch (ret) {
        case HTTP_UPDATE_FAILED:
            Serial.printf("[Network] ❌ OTA Ошибка (%d): %s\\n", httpUpdate.getLastError(), httpUpdate.getLastErrorString().c_str());
            otaAvailable = false; // Сбрасываем флаг, чтобы не зациклить
            return false;
        case HTTP_UPDATE_NO_UPDATES:
            Serial.println("[Network] ℹ️ OTA: Обновление не требуется (версия совпадает)");
            otaAvailable = false;
            return false;
        case HTTP_UPDATE_OK:
            Serial.println("[Network] ✅ OTA: Обновление успешно! Перезагрузка...");
            return true; // ESP перезагрузится сам, но возвращаем true для логики
    }
    return false;
}




void Network::checkOtaUpdate() {
    if (millis() - lastOtaCheck < OTA_CHECK_INTERVAL_MS) return;
    lastOtaCheck = millis();
    if (!wifiConnected) return;
    HTTPClient http;
    http.begin(String("http://") + SERVER_HOST + ":" + SERVER_PORT + "/api/ota/check");
    http.addHeader("Authorization", "Bearer " DEVICE_TOKEN);
    int httpResponseCode = http.GET();
    if (httpResponseCode > 0) {
        String payload = http.getString();
        Serial.printf("[Network] OTA check response: %s\\n", payload.c_str());
        // parse JSON
        JsonDocument doc;
        DeserializationError error = deserializeJson(doc, payload);
        if (!error) {
            bool available = doc["ota_available"] | false;
            const char* version = doc["ota_version"] | "";
            const char* url = doc["ota_url"] | "";
            int size = doc["ota_size"] | 0;
            if (available && version && url) {
                otaAvailable = available;
                otaVersion = version;
                otaUrl = url;
                otaSize = size;
                Serial.printf("[Network] OTA update available: v%s (%d bytes) at %s\\n", otaVersion.c_str(), otaSize, otaUrl.c_str());
            } else {
                otaAvailable = false;
                Serial.println("[Network] OTA: No update available");
            }
        } else {
            Serial.printf("[Network] OTA JSON parse failed: %s\\n", error.c_str());
        }
    } else {
        Serial.printf("[Network] OTA check failed, error: %s\\n", http.errorToString(httpResponseCode).c_str());
    }
    http.end();
}

bool Network::sendSync(const String& payloadOverride) {
    String payload = payloadOverride;
    if (payload.isEmpty()) {
        payload = buildSyncPayload();
    }
    if (payload.isEmpty()) {
        Serial.println("[Network] ⚠️ Failed to build sync payload");
        return false;
    }
    String syncUrl = String("http://") + SERVER_HOST + ":" + SERVER_PORT + "/api/device/sync";
    Serial.printf("[Network] Sync URL: %s\n", syncUrl.c_str());
    HTTPClient http;
    http.begin(syncUrl);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("Authorization", "Bearer " DEVICE_TOKEN);
    int httpResponseCode = http.POST(payload);
    bool success = false;
    if (httpResponseCode > 0) {
        // Вывод времени device_time в читаемом формате (UTC+9)
        time_t rawtime = (time_t)(timekeeper.getUnixTimestamp() ); // UTC+9   + 9 * 3600
        struct tm *timeinfo = gmtime(&rawtime);
        char timebuf[32];
        strftime(timebuf, sizeof(timebuf), "%d.%m.%Y %H:%M:%S", timeinfo);

        Serial.printf("[Network] 📤 Sync sent, HTTP code: %d (device_time=%lu, local %s)\n",
                      httpResponseCode,
                      timekeeper.getUnixTimestamp(),
                      timebuf);
        success = true;
    } else {
        Serial.printf("[Network] ❌ HTTP POST failed, error: %s\n", http.errorToString(httpResponseCode).c_str());
    }
    http.end();
    return success;
}