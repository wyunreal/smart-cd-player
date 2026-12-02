#include "ir.h"

#include "../config/Hardware.h"

IRrecv irrecv(IR_RECEIVE_PIN);
IRsend irsend(IR_SEND_PIN);

char IrRemoteControl::irCommandKey[15 + 1];
QueueHandle_t IrRemoteControl::irSendQueue = NULL;
QueueHandle_t IrRemoteControl::irSendDoneQueue = NULL;
uint32_t IrRemoteControl::nextSendId = 0;

void IrRemoteControl::begin()
{
    irsend.begin();
    irrecv.enableIRIn();

    irSendQueue = xQueueCreate(1, sizeof(IrSendRequest));
    irSendDoneQueue = xQueueCreate(4, sizeof(IrSendResult));
    if (irSendQueue == NULL || irSendDoneQueue == NULL) {
        Serial.println("IR Remote Control: could not create send queues");
        return;
    }

    const BaseType_t taskCreated = xTaskCreatePinnedToCore(
        irSendTask,
        "irSend",
        4096,
        NULL,
        configMAX_PRIORITIES - 1,  // highest priority to minimize jitter
        NULL,
        1  // core 1 (Arduino core, free from WiFi)
    );
    if (taskCreated != pdPASS) {
        Serial.println("IR Remote Control: could not create send task");
    }
}

void IrRemoteControl::irSendTask(void *param)
{
    IrSendRequest request;
    for (;;) {
        if (xQueueReceive(irSendQueue, &request, portMAX_DELAY) == pdTRUE) {
            executeIrSend(request.signal);

            IrSendResult result = { request.id };
            // A full completion queue only means the caller will time out;
            // never block the IR task on bookkeeping.
            xQueueSend(irSendDoneQueue, &result, 0);
        }
    }
}

void IrRemoteControl::executeIrSend(const IrSignal &signal)
{
    irrecv.disableIRIn();

    uint16_t repeats = irsend.minRepeats(signal.type);
    irsend.send(signal.type, signal.value, signal.bits, repeats);

    irrecv.enableIRIn();
}

void IrRemoteControl::clean()
{
    irrecv.resume();
}

bool IrRemoteControl::available()
{
    bool decoded = irrecv.decode(&results);
    irrecv.resume();
    return decoded;
}

IrSignal *IrRemoteControl::getSignal()
{
    signal.type = results.decode_type;
    signal.value = results.value;
    signal.bits = results.bits;

    return &signal;
}

const char *IrRemoteControl::getIrCommandKey(const char *deviceName, byte commandId)
{
    strcpy(IrRemoteControl::irCommandKey, "_");
    strcat(IrRemoteControl::irCommandKey, deviceName);
    char commandIdStr[4];
    itoa(commandId, commandIdStr, 10);
    strcat(IrRemoteControl::irCommandKey, commandIdStr);
    return IrRemoteControl::irCommandKey;
}

bool IrRemoteControl::sendCommand(const char *deviceName, const char *commandName)
{
    if (irSendQueue == NULL || irSendDoneQueue == NULL)
    {
        return false;
    }

    const char *irCommandKey = IrRemoteControl::getIrCommandKey(deviceName, atoi(commandName));

    IrSignal signal;
    if (!Config::getBytes(irCommandKey, sizeof(IrSignal), &signal))
    {
        return false;
    }

    Serial.printf("Queuing IR command: device=%s, command=%s\n", deviceName, commandName);

    if (++nextSendId == 0)
    {
        nextSendId = 1;
    }
    const uint32_t sendId = nextSendId;

    IrSendRequest request;
    request.signal = signal;
    request.id = sendId;

    // Drop completions left by earlier requests that already timed out.
    IrSendResult staleResult;
    while (xQueueReceive(irSendDoneQueue, &staleResult, 0) == pdTRUE)
    {
    }

    if (xQueueSend(irSendQueue, &request, pdMS_TO_TICKS(IR_SEND_QUEUE_TIMEOUT_MS)) != pdTRUE)
    {
        Serial.println("IR Remote Control: send queue timeout");
        return false;
    }

    const TickType_t deadline =
        xTaskGetTickCount() + pdMS_TO_TICKS(IR_SEND_DONE_TIMEOUT_MS);

    for (;;)
    {
        const TickType_t now = xTaskGetTickCount();
        if ((int32_t)(deadline - now) <= 0)
        {
            Serial.println("IR Remote Control: send completion timeout");
            return false;
        }

        IrSendResult result;
        if (xQueueReceive(irSendDoneQueue, &result, deadline - now) != pdTRUE)
        {
            Serial.println("IR Remote Control: send completion timeout");
            return false;
        }

        if (result.id == sendId)
        {
            return true;
        }
        // Ignore a completion belonging to a previous, timed-out request.
    }
}