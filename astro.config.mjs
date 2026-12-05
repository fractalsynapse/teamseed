import { defineConfig } from "astro/config";
import node from "@astrojs/node";
import preact from "@astrojs/preact";

const site = new URL(process.env.TEAMSEED_ORIGIN ?? "http://127.0.0.1:4321");

export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  integrations: [preact()],
  server: { host: "127.0.0.1" },
  security: {
    allowedDomains: [{
      protocol: site.protocol.slice(0, -1),
      hostname: site.hostname,
      port: site.port || (site.protocol === "https:" ? "443" : "80"),
    }],
  },
});
