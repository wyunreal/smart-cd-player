
import { createIrRemoteClient, sendPowerToPlayers } from "../client";
import type { IrRemoteClient } from "../client";
import {
    COMMAND_CACHE_TTL_MS,
    clearAllCommandCaches,
    clearCommandCache,
    getCommandCacheKey,
    writeCommandCache,
} from "../command-cache";
import { PlayerCommand, PlayerDefinition } from "../../types";

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

const COMMANDS_URL = "http://localhost:4000/commands";
const SEND_COMMAND_URL = "http://localhost:4000/remote";

const jsonResponse = (
    body: unknown,
    init: { ok?: boolean; status?: number; statusText?: string } = {},
) => ({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    statusText: init.statusText ?? "",
    json: async () => body,
});

const requestUrl = (callIndex = 0): URL => {
    const [url] = mockFetch.mock.calls[callIndex];
    return new URL(url, "http://localhost");
};

const requestInit = (callIndex = 0): RequestInit =>
    mockFetch.mock.calls[callIndex][1] as RequestInit;

const commandList = (commands: PlayerCommand[]) =>
    jsonResponse({
        commands: commands.map((command) => `MyDevice${command}`),
    });

const commandCacheKey = () =>
    getCommandCacheKey({
        commandsUrl: COMMANDS_URL,
        sendCommandUrl: SEND_COMMAND_URL,
        deviceName: "MyDevice",
    });

const seedCommandCache = (
    commands: PlayerCommand[],
    fetchedAt = Date.now(),
) => {
    writeCommandCache(
        commandCacheKey(),
        commands.map((command) => `MyDevice${command}`),
        fetchedAt,
    );
};

describe("IrRemoteClient", () => {
    const mockDefinition: PlayerDefinition = {
        active: true,
        remoteIndex: 1,
        capacity: 1,
        irCommandsUrl: COMMANDS_URL,
        irSendCommandUrl: SEND_COMMAND_URL,
        irDeviceName: "MyDevice",
    };

    beforeEach(() => {
        mockFetch.mockReset();
        clearAllCommandCaches();
    });

    it("fetches commands from the live endpoint and filters by device name", async () => {
        mockFetch.mockResolvedValueOnce(
            jsonResponse({
                commands: [
                    `MyDevice${PlayerCommand.Play}`,
                    `OtherDevice${PlayerCommand.Stop}`,
                    `MyDevice${PlayerCommand.Pause}`,
                ],
            }),
        );

        const client = createIrRemoteClient(mockDefinition);
        await client.init();

        const url = requestUrl();
        expect(url.pathname).toBe("/api/remote/commands");
        expect(url.searchParams.get("url")).toBe(COMMANDS_URL);
        expect(url.searchParams.get("deviceId")).toBeNull();
        expect(url.searchParams.get("_")).toBeTruthy();
        expect(requestInit()).toEqual(
            expect.objectContaining({ cache: "no-store" }),
        );
        expect(client.isCommandSupported(PlayerCommand.Play)).toBe(true);
        expect(client.isCommandSupported(PlayerCommand.Pause)).toBe(true);
        expect(client.isCommandSupported(PlayerCommand.Stop)).toBe(false); // OtherDevice
    });

    it("uses a unique anti-cache nonce on every remote request", async () => {
        mockFetch
            .mockResolvedValueOnce(jsonResponse({ commands: [] }))
            .mockResolvedValueOnce(jsonResponse({ commands: [] }));

        const client = createIrRemoteClient(mockDefinition);
        await client.init(true);
        await client.init(true);

        const first = requestUrl(0).searchParams.get("_");
        const second = requestUrl(1).searchParams.get("_");
        expect(first).toBeTruthy();
        expect(second).toBeTruthy();
        expect(first).not.toBe(second);
    });

    it("uses a fresh cached command list without contacting the device", async () => {
        seedCommandCache([PlayerCommand.Play]);

        const client = createIrRemoteClient(mockDefinition);

        await expect(client.init()).resolves.toBe(true);
        expect(mockFetch).not.toHaveBeenCalled();
        expect(client.isCommandSupported(PlayerCommand.Play)).toBe(true);
    });

    it("fetches the command list again when the cache has expired", async () => {
        seedCommandCache(
            [PlayerCommand.Play],
            Date.now() - COMMAND_CACHE_TTL_MS - 1,
        );
        mockFetch.mockResolvedValueOnce(commandList([PlayerCommand.Play]));

        const client = createIrRemoteClient(mockDefinition);

        await expect(client.init()).resolves.toBe(true);
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(requestUrl(0).pathname).toBe("/api/remote/commands");
    });

    it("fetches the command list before sending if the cache was deleted", async () => {
        seedCommandCache([PlayerCommand.Play]);
        const client = createIrRemoteClient(mockDefinition);

        await expect(client.init()).resolves.toBe(true);
        expect(mockFetch).not.toHaveBeenCalled();

        clearCommandCache(commandCacheKey());

        mockFetch
            .mockResolvedValueOnce(commandList([PlayerCommand.Play]))
            .mockResolvedValueOnce(
                jsonResponse({ ok: true, requestId: "request-1" }),
            );

        await client.sendOrder([
            { command: PlayerCommand.Play, delayAfterMs: 0 },
        ]);

        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(requestUrl(0).pathname).toBe("/api/remote/commands");
        expect(requestUrl(1).pathname).toBe("/api/remote/command");
    });

    it("does not re-read the command list on every send while the cache is fresh", async () => {
        seedCommandCache([PlayerCommand.Play]);
        mockFetch
            .mockResolvedValueOnce(
                jsonResponse({ ok: true, requestId: "request-1" }),
            )
            .mockResolvedValueOnce(
                jsonResponse({ ok: true, requestId: "request-2" }),
            );

        const client = createIrRemoteClient(mockDefinition);
        const sequence = [{ command: PlayerCommand.Play, delayAfterMs: 0 }];

        await client.sendOrder(sequence);
        await client.sendOrder(sequence);

        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(requestUrl(0).pathname).toBe("/api/remote/command");
        expect(requestUrl(1).pathname).toBe("/api/remote/command");
    });

    it("uses the remote device id in the command-list request when configured", async () => {
        mockFetch.mockResolvedValueOnce(
            jsonResponse({ commands: [`MyDevice${PlayerCommand.Play}`] }),
        );

        const client = createIrRemoteClient({
            ...mockDefinition,
            remoteDeviceId: "device-123",
        });
        await client.init();

        const url = requestUrl();
        expect(url.pathname).toBe("/api/remote/commands");
        expect(url.searchParams.get("deviceId")).toBe("device-123");
        expect(url.searchParams.get("url")).toBe(COMMANDS_URL);
        expect(url.searchParams.get("_")).toBeTruthy();
        expect(requestInit()).toEqual(
            expect.objectContaining({ cache: "no-store" }),
        );
    });

    it("should handle missing configuration gracefully", async () => {
        const badDefinition = { ...mockDefinition, irDeviceName: undefined };
        const client = createIrRemoteClient(badDefinition);

        // Should not crash, just warn and init nothing
        const consoleSpy = jest.spyOn(console, "warn").mockImplementation();
        await client.init();

        expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining("Could not determine device name"));
        expect(client.isCommandSupported(PlayerCommand.Play)).toBe(false);

        consoleSpy.mockRestore();
    });

    it("derives the device name from the send URL when irDeviceName is missing", async () => {
        mockFetch.mockResolvedValueOnce(
            jsonResponse({
                commands: [
                    `DeviceA${PlayerCommand.PowerSwitch}`,
                    `DeviceA${PlayerCommand.Play}`,
                ],
            }),
        );

        const client = createIrRemoteClient({
            ...mockDefinition,
            irDeviceName: undefined,
            irSendCommandUrl: "http://localhost:4000/remote?device=DeviceA",
        });
        await client.init();

        expect(client.isCommandSupported(PlayerCommand.PowerSwitch)).toBe(true);
        expect(client.isCommandSupported(PlayerCommand.Play)).toBe(true);
    });

    it("should not warn if missing configuration but player is inactive", async () => {
        const inactiveDefinition = { ...mockDefinition, active: false, irDeviceName: undefined };
        const client = createIrRemoteClient(inactiveDefinition);

        const consoleSpy = jest.spyOn(console, "warn").mockImplementation();
        await client.init();

        expect(consoleSpy).not.toHaveBeenCalled();

        consoleSpy.mockRestore();
    });

    it("should handle empty commands list", async () => {
        mockFetch.mockResolvedValueOnce(jsonResponse({ commands: [] }));

        const client = createIrRemoteClient(mockDefinition);
        await client.init();

        const url = requestUrl();
        expect(url.pathname).toBe("/api/remote/commands");
        expect(url.searchParams.get("url")).toBe(COMMANDS_URL);
        expect(url.searchParams.get("_")).toBeTruthy();
        expect(requestInit()).toEqual(
            expect.objectContaining({ cache: "no-store" }),
        );
        expect(client.isCommandSupported(PlayerCommand.Play)).toBe(false);
    });

    it("sends the whole sequence in one POST command request", async () => {
        seedCommandCache([PlayerCommand.Play, PlayerCommand.Stop]);
        mockFetch.mockResolvedValueOnce(
            jsonResponse({ ok: true, requestId: "request-1" }),
        );

        const client = createIrRemoteClient(mockDefinition);
        const sequence = [
            { command: PlayerCommand.Play, delayAfterMs: 10 },
            { command: PlayerCommand.Stop, delayAfterMs: 0 },
        ];

        await client.sendOrder(sequence);

        expect(mockFetch).toHaveBeenCalledTimes(1);
        const init = requestInit();
        expect(init.method).toBe("POST");
        expect(init.cache).toBe("no-store");

        const body = JSON.parse(init.body as string);
        expect(body.targetUrl).toBe(SEND_COMMAND_URL);
        expect(body.device).toBe("MyDevice");
        expect(body.sequence).toEqual(sequence);
        expect(body.requestId).toEqual(expect.any(String));

        const url = requestUrl();
        expect(url.pathname).toBe("/api/remote/command");
        // The URL nonce also defeats intermediaries that cache POST by path.
        expect(url.searchParams.get("_")).toBe(body.requestId);
    });

    it("emits the power command (id 0) and keeps a single device param", async () => {
        seedCommandCache([PlayerCommand.PowerSwitch]);
        mockFetch.mockResolvedValueOnce(
            jsonResponse({ ok: true, requestId: "request-1" }),
        );

        const client = createIrRemoteClient({
            ...mockDefinition,
            irDeviceName: undefined,
            irSendCommandUrl: "http://localhost:4000/remote?device=MyDevice",
        });

        await client.sendOrder([
            { command: PlayerCommand.PowerSwitch, delayAfterMs: 0 },
        ]);

        const [, init] = mockFetch.mock.calls[0];
        const body = JSON.parse(init.body);
        const targetUrl = new URL(body.targetUrl);

        expect(targetUrl.searchParams.getAll("device")).toEqual(["MyDevice"]);
        expect(body.device).toBe("MyDevice");
        expect(body.sequence).toEqual([
            { command: PlayerCommand.PowerSwitch, delayAfterMs: 0 },
        ]);
    });

    it("throws when the server rejects the command", async () => {
        seedCommandCache([PlayerCommand.Play]);
        mockFetch.mockResolvedValueOnce(
            jsonResponse(
                {
                    ok: false,
                    code: "DEVICE_OFFLINE",
                    error: "The remote device is temporarily unavailable.",
                },
                { status: 503 },
            ),
        );

        const client = createIrRemoteClient(mockDefinition);
        const consoleSpy = jest.spyOn(console, "error").mockImplementation();

        await expect(
            client.sendOrder([
                { command: PlayerCommand.Play, delayAfterMs: 0 },
            ]),
        ).rejects.toThrow(/DEVICE_OFFLINE/);

        consoleSpy.mockRestore();
    });

    it("should initialize with empty commands on fetch error", async () => {
        mockFetch.mockRejectedValue(new Error("Network error"));

        const client = createIrRemoteClient(mockDefinition);

        const consoleSpy = jest.spyOn(console, "error").mockImplementation();

        await expect(client.init()).resolves.not.toThrow();

        expect(client.isCommandSupported(PlayerCommand.Play)).toBe(false);

        consoleSpy.mockRestore();
    });

    describe("canExecuteSequence", () => {
        it("should return true if all commands in sequence are supported", async () => {
            mockFetch.mockResolvedValueOnce(
                jsonResponse({
                    commands: [`MyDevice${PlayerCommand.Play}`, `MyDevice${PlayerCommand.Stop}`],
                }),
            );

            const client = createIrRemoteClient(mockDefinition);
            await client.init();

            const sequence = [
                { command: PlayerCommand.Play, delayAfterMs: 0 },
                { command: PlayerCommand.Stop, delayAfterMs: 0 },
            ];

            expect(client.canExecuteSequence(sequence)).toBe(true);
        });

        it("should return false if any command in sequence is not supported", async () => {
            mockFetch.mockResolvedValueOnce(
                jsonResponse({ commands: [`MyDevice${PlayerCommand.Play}`] }),
            );

            const client = createIrRemoteClient(mockDefinition);
            await client.init();

            const sequence = [
                { command: PlayerCommand.Play, delayAfterMs: 0 },
                { command: PlayerCommand.Stop, delayAfterMs: 0 },
            ];

            expect(client.canExecuteSequence(sequence)).toBe(false);
        });

        it("should return true for empty sequence", async () => {
            mockFetch.mockResolvedValueOnce(jsonResponse({ commands: [] }));

            const client = createIrRemoteClient(mockDefinition);
            await client.init();

            expect(client.canExecuteSequence([])).toBe(true);
        });
    });

    it("should handle relative URLs correctly", async () => {
        const relativeDefinition = {
            ...mockDefinition,
            irCommandsUrl: "/api/commands",
            irSendCommandUrl: "/api/remote",
        };

        mockFetch.mockResolvedValueOnce(
            jsonResponse({ commands: [`MyDevice${PlayerCommand.Play}`] }),
        );

        const client = createIrRemoteClient(relativeDefinition);
        await client.init();

        const url = requestUrl();
        expect(url.pathname).toBe("/api/remote/commands");
        expect(url.searchParams.get("url")).toBe("/api/commands");
        expect(url.searchParams.get("_")).toBeTruthy();
        expect(requestInit()).toEqual(
            expect.objectContaining({ cache: "no-store" }),
        );
        expect(client.isCommandSupported(PlayerCommand.Play)).toBe(true);
    });
});

describe("sendPowerToPlayers", () => {
    const makeClient = (
        supportsPower: boolean,
        sendOrder = jest.fn().mockResolvedValue(true),
    ): IrRemoteClient => ({
        init: jest.fn().mockResolvedValue(true),
        sendOrder,
        isCommandSupported: (command) =>
            supportsPower && command === PlayerCommand.PowerSwitch,
        canExecuteSequence: () => true,
    });

    const expectedSequence = [
        { command: PlayerCommand.PowerSwitch, delayAfterMs: 0 },
    ];

    it("sends the power toggle only to the requested players", async () => {
        const first = makeClient(true);
        const middle = makeClient(true);
        const last = makeClient(true);

        await expect(
            sendPowerToPlayers([first, middle, last], [1, 3]),
        ).resolves.toEqual([]);

        expect(first.sendOrder).toHaveBeenCalledWith(expectedSequence);
        expect(middle.sendOrder).not.toHaveBeenCalled();
        expect(last.sendOrder).toHaveBeenCalledWith(expectedSequence);
    });

    it("reports players without an available power command", async () => {
        const unsupported = makeClient(false);
        const working = makeClient(true);

        await expect(
            sendPowerToPlayers([unsupported, working], [1, 2]),
        ).resolves.toEqual([1]);

        expect(unsupported.sendOrder).not.toHaveBeenCalled();
        expect(working.sendOrder).toHaveBeenCalledTimes(1);
    });

    it("keeps going when one player fails and reports it", async () => {
        const failing = makeClient(
            true,
            jest.fn().mockRejectedValue(new Error("offline")),
        );
        const working = makeClient(true);
        const consoleSpy = jest.spyOn(console, "error").mockImplementation();

        await expect(
            sendPowerToPlayers([failing, working], [1, 2]),
        ).resolves.toEqual([1]);

        expect(working.sendOrder).toHaveBeenCalledTimes(1);
        consoleSpy.mockRestore();
    });

    it("returns no failures when there are no target players", async () => {
        await expect(sendPowerToPlayers([makeClient(true)], [])).resolves.toEqual(
            [],
        );
    });
});
