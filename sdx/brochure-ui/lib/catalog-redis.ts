import { Redis } from "ioredis";

const READ = `
local generation = redis.call("HGET", KEYS[1], "generation")
if not generation then
  generation = ARGV[2]
  redis.call("HSET", KEYS[1], "generation", generation)
  redis.call("EXPIRE", KEYS[1], 60)
end
return {generation, redis.call("HGET", KEYS[1], ARGV[1])}
`;

const WRITE = `
if redis.call("HGET", KEYS[1], "generation") == ARGV[2] then
  redis.call("HSET", KEYS[1], ARGV[1], ARGV[3])
end
`;

export function connectCatalogRedis(
  url: string,
  key: string,
  onConnectionChange: (connected: boolean) => void,
  onCatalogChange: () => void,
) {
  const channel = `${key}:refresh`;
  const options = {
    connectTimeout: 2_000,
    commandTimeout: 2_000,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 0,
    autoResendUnfulfilledCommands: false,
    autoResubscribe: false,
  };
  const commands = new Redis(url, options);
  const subscriber = new Redis(url, options);
  commands.on("error", (error: Error) => {
    console.warn("Catalogue Redis command connection:", error.message);
  });
  subscriber.on("error", (error: Error) => {
    console.warn("Catalogue Redis subscriber:", error.message);
  });
  subscriber.on("close", () => onConnectionChange(false));
  subscriber.on("message", (received: string) => {
    if (received === channel) onCatalogChange();
  });
  subscriber.on("ready", () => {
    void subscriber.subscribe(channel).then(() => {
      onConnectionChange(true);
    }).catch(() => {
      // Retry the subscription on a new connection.
      subscriber.disconnect(true);
    });
  });

  return {
    async load<T>(field: string, fetchData: () => Promise<T>): Promise<T> {
      let generation: string;
      try {
        const [version, value] = await commands.eval(
          READ,
          1,
          key,
          field,
          crypto.randomUUID(),
        ) as [string, string | null];
        if (value !== null) return JSON.parse(value) as T;
        generation = version;
      } catch {
        return fetchData();
      }

      const data = await fetchData();
      // A refresh or expiry may have removed the snapshot during the API read.
      await commands.eval(
        WRITE,
        1,
        key,
        field,
        generation,
        JSON.stringify(data),
      )
        .catch(() => {});
      return data;
    },

    async clear(): Promise<void> {
      await commands.eval(
        'redis.call("DEL", KEYS[1]); return redis.call("PUBLISH", ARGV[1], "")',
        1,
        key,
        channel,
      );
    },
  };
}
