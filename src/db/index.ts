import { drizzle } from "drizzle-orm/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import * as schema from "./schema";

export async function getEnv(): Promise<CloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env as unknown as CloudflareEnv;
}

export async function getDb() {
  const env = await getEnv();
  return drizzle(env.DB, { schema });
}

export type Database = Awaited<ReturnType<typeof getDb>>;
export { schema };
