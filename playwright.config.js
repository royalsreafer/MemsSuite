import {defineConfig} from "@playwright/test";

export default defineConfig({
    testDir: "e2e",
    testMatch: "**/*.e2e.js",
    reporter: "list",
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    use: {
        baseURL: "http://127.0.0.1:4173",
    },
    webServer: {
        command: "node e2e/serve.mjs",
        url: "http://127.0.0.1:4173",
        reuseExistingServer: true,
    },
});
