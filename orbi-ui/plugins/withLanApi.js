const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");
const fs = require("node:fs/promises");
const path = require("node:path");

// Only the internal APK needs HTTP access to the local API.
module.exports = (config) => {
  if (process.env.EAS_BUILD_PROFILE === "preview" &&
      !process.env.EXPO_PUBLIC_API_URL?.startsWith("https://")) {
    throw new Error("Set EXPO_PUBLIC_API_URL to the HTTPS backend origin in EAS preview.");
  }
  if (process.env.EAS_BUILD_PROFILE !== "lan") return config;
  const api = new URL(process.env.EXPO_PUBLIC_API_URL);
  if (api.protocol === "https:") return config;
  if (api.protocol !== "http:" || !/^192\.168\.\d+\.\d+$/.test(api.hostname)) {
    throw new Error("Use HTTPS or a private 192.168.x.x preview API.");
  }
  config = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$["android:networkSecurityConfig"] = "@xml/orbi_network_security";
    return mod;
  });
  return withDangerousMod(config, ["android", async (mod) => {
    const dir = path.join(mod.modRequest.platformProjectRoot, "app/src/main/res/xml");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, "orbi_network_security.xml"), `<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">${api.hostname}</domain>
  </domain-config>
</network-security-config>`);
    return mod;
  }]);
};
