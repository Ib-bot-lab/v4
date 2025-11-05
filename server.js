const express = require("express");
const cors = require("cors");
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Store cached time from multiple reliable sources
let cachedTime = {
  timestamp: new Date().toISOString(),
  sources: [],
  lastUpdated: new Date().toISOString(),
};

// Function to fetch time from multiple APIs
const fetchOnlineTime = async () => {
  const timeApis = [
    {
      name: "worldtimeapi",
      url: "https://worldtimeapi.org/api/timezone/Etc/UTC",
      parser: (data) => data.utc_datetime,
    },
    {
      name: "timeapi",
      url: "https://timeapi.io/api/time/current/zone?timeZone=UTC",
      parser: (data) => data.dateTime,
    },
    {
      name: "timezonedb",
      url: "https://api.timezonedb.com/v2.1/get-time-zone?key=YOUR_FREE_KEY&format=json&by=zone&zone=UTC",
      parser: (data) => data.formatted,
    },
  ];

  const successfulSources = [];

  for (const api of timeApis) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);

      const response = await fetch(api.url, {
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (response.ok) {
        const data = await response.json();
        const timestamp = api.parser(data);

        if (timestamp) {
          successfulSources.push({
            source: api.name,
            timestamp: new Date(timestamp).toISOString(),
            url: api.url,
          });
        }
      }
    } catch (error) {
      console.warn(`API ${api.name} failed:`, error.message);
    }
  }

  return successfulSources;
};

// Update cached time every 30 seconds
const updateCachedTime = async () => {
  try {
    const sources = await fetchOnlineTime();

    if (sources.length > 0) {
      // Use the first successful source as primary timestamp
      cachedTime = {
        timestamp: sources[0].timestamp,
        sources: sources,
        lastUpdated: new Date().toISOString(),
      };
      console.log(`Time updated from ${sources.length} sources`);
    } else {
      // Fallback to system time
      cachedTime = {
        timestamp: new Date().toISOString(),
        sources: [
          { source: "system_fallback", timestamp: new Date().toISOString() },
        ],
        lastUpdated: new Date().toISOString(),
        note: "Using system time as fallback",
      };
      console.warn("All time APIs failed, using system time");
    }
  } catch (error) {
    console.error("Error updating cached time:", error);
  }
};

// Initial time update
updateCachedTime();

// Update every 30 seconds
setInterval(updateCachedTime, 30000);

// Routes
app.get("/", (req, res) => {
  res.json({
    message: "Time Server API",
    endpoints: {
      "/time": "Get current server time",
      "/health": "Health check",
      "/sources": "List all time sources",
    },
    version: "1.0.0",
  });
});

app.get("/time", (req, res) => {
  res.json({
    success: true,
    timestamp: cachedTime.timestamp,
    sources_checked: cachedTime.sources.length,
    last_updated: cachedTime.lastUpdated,
    note: cachedTime.note || "Time sourced from reliable online APIs",
  });
});

app.get("/sources", (req, res) => {
  res.json({
    success: true,
    sources: cachedTime.sources,
    total_sources: cachedTime.sources.length,
    last_updated: cachedTime.lastUpdated,
  });
});

app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Time server running on port ${PORT}`);
  console.log(`Access the API at: http://localhost:${PORT}`);
});
