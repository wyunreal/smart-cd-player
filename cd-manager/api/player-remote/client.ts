import { PlayerCommand, PlayerDefinition } from "../types";
import {
    getCommandCacheKey as buildCommandCacheKey,
    readCommandCache,
    writeCommandCache,
} from "./command-cache";

type CommandResponse = {
    status?: "success" | "failure";
    commands: string[];
};

type CommandApiResponse = {
    ok?: boolean;
    requestId?: string;
    code?: string;
    error?: string;
};

export type IrCommandSequenceItem = {
    command: PlayerCommand;
    delayAfterMs: number;
};

export type IrRemoteClient = {
    /**
     * Loads the command list from the one-hour cache when possible, or fetches
     * it from the device. `force` bypasses the cache. Returns true only when
     * the list is available.
     */
    init: (force?: boolean) => Promise<boolean>;
    sendOrder: (sequence: IrCommandSequenceItem[]) => Promise<boolean>;
    isCommandSupported: (command: PlayerCommand) => boolean;
    canExecuteSequence: (sequence: IrCommandSequenceItem[]) => boolean;
};
export const createIrRemoteClient = (definition: PlayerDefinition): IrRemoteClient => {
    const availableCommands: Set<number> = new Set();

    const handleNetworkError = (error: unknown, context: string) => {
        const message = `IR Remote Client: Network error while ${context}.`;
        console.error(message, error);
    };

    const getDeviceName = (): string | null => {
        const configured = definition.irDeviceName?.trim();
        if (configured) {
            return configured;
        }

        // Older configurations put the device in the send URL
        // (`.../remote?device=Sony`); keep accepting that shape.
        if (!definition.irSendCommandUrl) {
            return null;
        }

        try {
            const url = new URL(definition.irSendCommandUrl, "http://localhost");
            return url.searchParams.get("device")?.trim() || null;
        } catch {
            return null;
        }
    };

    const getCommandCacheKey = (deviceName: string): string | null =>
        buildCommandCacheKey({
            remoteDeviceId: definition.remoteDeviceId,
            commandsUrl: definition.irCommandsUrl,
            sendCommandUrl: definition.irSendCommandUrl,
            deviceName,
        });

    const createRequestId = (): string => {
        if (
            typeof crypto !== "undefined" &&
            typeof crypto.randomUUID === "function"
        ) {
            return crypto.randomUUID();
        }
        return `cmd-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    };

    const timeoutSignal = (ms: number): AbortSignal | undefined => {
        if (typeof AbortSignal === "undefined") return undefined;
        if (typeof AbortSignal.timeout === "function") {
            return AbortSignal.timeout(ms);
        }
        const controller = new AbortController();
        setTimeout(() => controller.abort(), ms);
        return controller.signal;
    };

    const getCommandsApiUrl = (): string | null => {
        if (!definition.irCommandsUrl) return null;
        const params = new URLSearchParams();
        if (definition.remoteDeviceId) {
            params.set("deviceId", definition.remoteDeviceId);
        }
        params.set("url", definition.irCommandsUrl);
        // Unique URL per read. `no-store` is the primary defence, but a
        // misconfigured CDN cannot serve a cached body for a URL it has never
        // seen before.
        params.set("_", createRequestId());
        return `/api/remote/commands?${params.toString()}`;
    };

    const applyCommands = (commands: string[], deviceName: string) => {
        availableCommands.clear();
        commands.forEach((cmdString) => {
            // Format expected: `${deviceName}${commandId}`
            if (cmdString.startsWith(deviceName)) {
                const idPart = cmdString.slice(deviceName.length);
                const commandId = parseInt(idPart, 10);

                if (!isNaN(commandId)) {
                    availableCommands.add(commandId);
                }
            }
        });
    };

    const parseCommandList = (data: unknown): string[] | null => {
        if (!data || typeof data !== "object") return null;
        const commands = (data as CommandResponse).commands;
        if (!Array.isArray(commands)) return null;
        return commands.filter(
            (command): command is string => typeof command === "string",
        );
    };

    const fetchCommands = async (
        deviceName: string,
        cacheKey: string | null,
    ): Promise<boolean> => {
        const commandsUrl = getCommandsApiUrl();
        if (!commandsUrl) return false;

        try {
            const response = await fetch(commandsUrl, {
                cache: "no-store",
                signal: timeoutSignal(6000),
            });

            if (!response.ok) {
                throw new Error(
                    `Failed to fetch commands: ${response.status} ${response.statusText}`,
                );
            }

            const data: CommandResponse = await response.json();
            const commands = parseCommandList(data);
            if (!commands) {
                console.warn("IR Remote Client: Invalid command list response", data);
                availableCommands.clear();
                return false;
            }

            applyCommands(commands, deviceName);
            writeCommandCache(cacheKey, commands);
            return true;
        } catch (error) {
            handleNetworkError(error, "fetching commands");
            availableCommands.clear();
            return false;
        }
    };

    /**
     * Loads the cached command list when it is still fresh. With `force`, the
     * device is queried again even if the cache is valid.
     */
    const init = async (force = false): Promise<boolean> => {
        if (!definition.irCommandsUrl) {
            console.warn("IR Remote Client: No irCommandsUrl configured.");
            return false;
        }

        // Attempt to extract device name from send URL
        const deviceName = getDeviceName();
        if (!deviceName) {
            if (definition.active) {
                console.warn("IR Remote Client: Could not determine device name from irSendCommandUrl.");
            }
            return false;
        }

        const cacheKey = getCommandCacheKey(deviceName);
        if (!force) {
            const cached = readCommandCache(cacheKey);
            if (cached) {
                applyCommands(cached.commands, deviceName);
                return true;
            }
        }

        return fetchCommands(deviceName, cacheKey);
    };

    /**
     * Ensures the command list is available before emitting anything. It is a
     * cheap cache read while the one-hour entry is valid, and re-reads the
     * device when the entry is missing, deleted or expired.
     */
    const ensureCommands = async (): Promise<void> => {
        if (!definition.irCommandsUrl) {
            throw new Error("IR Remote Client: No irCommandsUrl configured.");
        }

        const deviceName = getDeviceName();
        if (!deviceName) {
            throw new Error(
                "IR Remote Client: Could not determine the device name.",
            );
        }

        const cacheKey = getCommandCacheKey(deviceName);
        const cached = readCommandCache(cacheKey);
        if (cached) {
            applyCommands(cached.commands, deviceName);
            return;
        }

        const success = await fetchCommands(deviceName, cacheKey);
        if (!success) {
            throw new Error(
                "IR Remote Client: command list unavailable; command not sent.",
            );
        }
    };

    const sendOrder = async (sequence: IrCommandSequenceItem[]): Promise<boolean> => {
        if (!definition.irSendCommandUrl) {
            throw new Error("IR Remote Client: No irSendCommandUrl configured.");
        }

        const deviceName = getDeviceName();
        if (!deviceName) {
            throw new Error(
                "IR Remote Client: Could not determine the device name.",
            );
        }

        await ensureCommands();

        const unsupported = sequence.filter(
            (item) => !availableCommands.has(item.command),
        );
        if (unsupported.length > 0) {
            throw new Error(
                `IR Remote Client: command not available: ${unsupported
                    .map((item) => item.command)
                    .join(", ")}.`,
            );
        }

        const requestId = createRequestId();
        const totalDelay = sequence.reduce(
            (total, item) => total + Math.max(0, item.delayAfterMs),
            0,
        );
        const timeoutMs = Math.min(120_000, totalDelay + 15_000);
        // The body already carries a unique requestId; the query nonce also
        // makes the URL unique so no intermediary can cache a POST response
        // keyed by path.
        const commandUrl = `/api/remote/command?_=${encodeURIComponent(requestId)}`;

        try {
            const response = await fetch(commandUrl, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    targetUrl: definition.irSendCommandUrl,
                    deviceId: definition.remoteDeviceId,
                    device: deviceName,
                    sequence,
                    requestId,
                }),
                cache: "no-store",
                signal: timeoutSignal(timeoutMs),
            });

            const data = (await response.json().catch(() => null)) as
                | CommandApiResponse
                | null;

            if (!data) {
                throw new Error(
                    "IR Remote Client: invalid response from the command endpoint.",
                );
            }

            if (!response.ok || data.ok === false) {
                const code = data?.code ? ` (${data.code})` : "";
                const message = data?.error ?? response.statusText;
                throw new Error(
                    `IR Remote Client: command failed${code}: ${message}`,
                );
            }

            return true;
        } catch (error) {
            handleNetworkError(error, "emitting command");
            throw error;
        }
    };

    const isCommandSupported = (command: PlayerCommand): boolean => {
        return availableCommands.has(command);
    };

    // This is a render-path predicate: it must stay side-effect free. Before
    // `init()` finishes (or when the player is offline) the command set is
    // empty, so logging here would flood the console with false negatives.
    // `sendOrder` still validates the sequence and reports missing commands.
    const canExecuteSequence = (sequence: IrCommandSequenceItem[]): boolean =>
        sequence.every((item) => isCommandSupported(item.command));

    return {
        init,
        sendOrder,
        isCommandSupported,
        canExecuteSequence,
    };
};

/**
 * Send the power toggle to the requested players.
 *
 * The remotes only expose a single PowerSwitch (toggle) command, so callers
 * must include only the players whose state needs to change. Returns the
 * remote indexes whose command could not be sent.
 */
export const sendPowerToPlayers = async (
    clients: (IrRemoteClient | null)[],
    players: number[],
): Promise<number[]> => {
    const failures: number[] = [];

    await Promise.all(
        players.map(async (player) => {
            const client = clients[player - 1];
            if (!client?.isCommandSupported(PlayerCommand.PowerSwitch)) {
                failures.push(player);
                return;
            }

            try {
                await client.sendOrder([
                    { command: PlayerCommand.PowerSwitch, delayAfterMs: 0 },
                ]);
            } catch (error) {
                console.error(
                    `Failed to send power command to player ${player}`,
                    error,
                );
                failures.push(player);
            }
        }),
    );

    return failures.sort((a, b) => a - b);
};
