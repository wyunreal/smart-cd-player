import {
  COMMAND_CACHE_TTL_MS,
  clearAllCommandCaches,
  clearCommandCache,
  getCommandCacheKey,
  readCommandCache,
  writeCommandCache,
} from "../command-cache";

describe("command-cache", () => {
  const key = "test-command-cache";

  beforeEach(() => {
    clearAllCommandCaches();
  });

  it("stores and reads a fresh command list", () => {
    const commands = ["Player0", "Player1"];

    writeCommandCache(key, commands, 1_000);

    expect(readCommandCache(key, 1_000 + COMMAND_CACHE_TTL_MS - 1)).toEqual({
      commands,
      fetchedAt: 1_000,
    });
  });

  it("expires the command list after one hour", () => {
    writeCommandCache(key, ["Player0"], 1_000);

    expect(readCommandCache(key, 1_000 + COMMAND_CACHE_TTL_MS)).toBeNull();
  });

  it("returns null when the cache entry was deleted", () => {
    writeCommandCache(key, ["Player0"], 1_000);
    clearCommandCache(key);

    expect(readCommandCache(key, 1_000)).toBeNull();
  });

  it("starts empty after a module reload (page refresh)", async () => {
    writeCommandCache(key, ["Player0"], 1_000);

    jest.resetModules();
    const reloaded = await import("../command-cache");

    expect(reloaded.readCommandCache(key, 1_000)).toBeNull();
  });

  it("builds a stable key from the endpoint and device name", () => {
    const first = getCommandCacheKey({
      commandsUrl: "http://smartcdplayer.local/commands",
      deviceName: "Sony",
    });
    const second = getCommandCacheKey({
      commandsUrl: "http://smartcdplayer.local/commands",
      deviceName: "Sony",
    });

    expect(first).toBeTruthy();
    expect(first).toBe(second);
    expect(
      getCommandCacheKey({
        commandsUrl: "http://smartcdplayer.local/commands",
        deviceName: "Pioneer",
      }),
    ).not.toBe(first);
    expect(
      getCommandCacheKey({
        commandsUrl: "http://other.local/commands",
        deviceName: "Sony",
      }),
    ).not.toBe(first);
  });

  it("prefers the stable device id over the URL", () => {
    const keyWithId = getCommandCacheKey({
      remoteDeviceId: "device-123",
      commandsUrl: "http://smartcdplayer.local/commands",
      deviceName: "Sony",
    });
    const keyWithChangedUrl = getCommandCacheKey({
      remoteDeviceId: "device-123",
      commandsUrl: "http://new-address.local/commands",
      deviceName: "Sony",
    });

    expect(keyWithId).toBeTruthy();
    expect(keyWithId).toBe(keyWithChangedUrl);
  });

  it("returns no key without an endpoint or device name", () => {
    expect(
      getCommandCacheKey({
        commandsUrl: "http://smartcdplayer.local/commands",
        deviceName: " ",
      }),
    ).toBeNull();
    expect(getCommandCacheKey({ deviceName: "Sony" })).toBeNull();
  });
});
