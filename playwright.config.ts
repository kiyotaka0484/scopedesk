import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

if (!process.env.NO_PROXY) {
  process.env.NO_PROXY = "127.0.0.1,localhost";
}

const port = Number(process.env.E2E_PORT ?? 3005);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`;

function hasSystemChrome(): boolean {
  if (process.platform === "win32") {
    return (
      existsSync("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe") ||
      existsSync("C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe")
    );
  }
  if (process.platform === "darwin") {
    return existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
  }
  return existsSync("/usr/bin/google-chrome") || existsSync("/usr/bin/google-chrome-stable");
}

function hasBundledChromium(): boolean {
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) return true;
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData && existsSync(path.join(localAppData, "ms-playwright"))) return true;
  const home = process.env.HOME;
  if (home && existsSync(path.join(home, ".cache", "ms-playwright"))) return true;
  return false;
}

const useSystemChrome = !process.env.CI && !hasBundledChromium() && hasSystemChrome();

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(useSystemChrome ? { channel: "chrome" } : {}),
        launchOptions: {
          args: ["--proxy-bypass-list=127.0.0.1,localhost,<-loopback>"],
        },
      },
    },
  ],
  webServer: {
    command: `npx next start -H 127.0.0.1 -p ${port}`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL:
        process.env.NEXT_PUBLIC_SUPABASE_URL || "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY:
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "test-anon-key",
    },
  },
});
