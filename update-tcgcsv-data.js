const fs = require("fs");
const https = require("https");

const outputPath = "tcgcsv-prices.json";
const appPath = "app.js";
const categoryId = 1;

function getConfiguredGroupIds() {
  const appSource = fs.readFileSync(appPath, "utf8");
  const defaultGroup = appSource.match(
    /const DEFAULT_GROUP_ID = (\d+);/
  );
  const overrides = appSource.match(
    /const GROUP_OVERRIDES = \{([\s\S]*?)\n\};/
  );
  const groupIds = new Set();

  if (defaultGroup) {
    groupIds.add(defaultGroup[1]);
  }

  if (overrides) {
    for (const groupId of overrides[1].matchAll(/:\s*(\d+)/g)) {
      groupIds.add(groupId[1]);
    }
  }

  return [...groupIds];
}

function download(url) {
  return new Promise((resolve, reject) => {
    https.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; SLD-Value-Updater/1.0)"
      }
    }, response => {
      if (response.statusCode < 200 || response.statusCode >= 300) {
        response.resume();
        reject(new Error(`TCGCSV returned HTTP ${response.statusCode}.`));
        return;
      }

      let body = "";
      response.setEncoding("utf8");
      response.on("data", chunk => {
        body += chunk;
      });
      response.on("end", () => resolve(JSON.parse(body)));
    }).on("error", reject);
  });
}

(async () => {
  const existingData = fs.existsSync(outputPath)
    ? JSON.parse(fs.readFileSync(outputPath, "utf8"))
    : {};
  const prices = existingData.prices || {};
  const groupIds = getConfiguredGroupIds();

  for (const groupId of groupIds) {
    const url = `https://tcgcsv.com/tcgplayer/${categoryId}/${groupId}/prices`;
    const payload = await download(url);
    const results = Array.isArray(payload)
      ? payload
      : payload.results || payload.data || [];

    if (!Array.isArray(results)) {
      throw new Error(`TCGCSV returned no price list for group ${groupId}.`);
    }

    prices[groupId] = results;
  }

  fs.writeFileSync(outputPath, JSON.stringify({ fetchedAt: new Date().toISOString(), prices }, null, 2));
  console.log(`Updated ${outputPath} for ${groupIds.length} TCGCSV groups.`);
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
