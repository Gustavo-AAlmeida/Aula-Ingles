import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
if (!process.env.LYGLUSH_TEST_RUN) {
  process.env.LYGLUSH_TEST_RUN = "1";
  process.env.GU_PASSWORD = randomUUID();
  process.env.LYGLUSH_DATA_DIR = join(tmpdir(), "lyglush-" + randomUUID());
}
export default defineConfig({
  webServer: {
    command: "npm start -- --hostname 127.0.0.1 --port 3194",
    url: "http://127.0.0.1:3194",
    env: {
      UPSTASH_REDIS_REST_URL: "",
      KV_REST_API_URL: "",
      GU_PASSWORD: process.env.GU_PASSWORD!,
      LYGLUSH_DATA_DIR: process.env.LYGLUSH_DATA_DIR!,
    },
  },
  testDir: "tests",
  timeout: 90000,
  expect: { timeout: 12000 },
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3194",
    channel: "chrome",
    reducedMotion: "reduce",
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
});
