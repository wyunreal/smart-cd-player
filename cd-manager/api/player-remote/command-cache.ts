/**
 * In-memory cache for the remote-controller command list.
 *
 * The ESP32 command list changes only when the user learns/removes a command,
 * so there is no need to fetch it before every IR emission. It is cached in
 * memory for one hour; a page reload clears it. When the entry is missing or
 * expired, the caller must fetch it again before sending anything.
 */

export const COMMAND_CACHE_TTL_MS = 60 * 60 * 1000;

const COMMAND_CACHE_PREFIX = "smart-cd-player:ir-commands:v1:";

export type CommandCacheEntry = {
  commands: string[];
  fetchedAt: number;
};

const commandCache = new Map<string, CommandCacheEntry>();

export const getCommandCacheKey = ({
  remoteDeviceId,
  commandsUrl,
  sendCommandUrl,
  deviceName,
}: {
  remoteDeviceId?: string;
  commandsUrl?: string;
  sendCommandUrl?: string;
  deviceName: string;
}): string | null => {
  const endpoint =
    remoteDeviceId?.trim() ||
    commandsUrl?.trim() ||
    sendCommandUrl?.trim() ||
    "";
  const device = deviceName.trim();

  if (!endpoint || !device) return null;

  return `${COMMAND_CACHE_PREFIX}${encodeURIComponent(endpoint)}:${encodeURIComponent(device)}`;
};

/**
 * Returns a fresh cache entry or null. An entry exactly at the TTL boundary is
 * considered expired, so the caller fetches it again.
 */
export const readCommandCache = (
  key: string | null,
  now: number = Date.now(),
): CommandCacheEntry | null => {
  if (!key) return null;

  const entry = commandCache.get(key);
  if (!entry) return null;
  if (now - entry.fetchedAt >= COMMAND_CACHE_TTL_MS) {
    commandCache.delete(key);
    return null;
  }

  return entry;
};

export const writeCommandCache = (
  key: string | null,
  commands: string[],
  fetchedAt: number = Date.now(),
): void => {
  if (!key) return;

  commandCache.set(key, { commands, fetchedAt });
};

export const clearCommandCache = (key: string | null): void => {
  if (!key) return;

  commandCache.delete(key);
};

/** Drops every entry. Intended for tests and full client resets. */
export const clearAllCommandCaches = (): void => {
  commandCache.clear();
};
