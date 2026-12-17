// src/routes/telemetry.js
// /api/telemetry — последние значения и история (графики)

const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const { deserialize } = require('../lib/json');

module.exports = function createTelemetryRoutes({ prisma }) {
  const router = express.Router();

  router.get('/latest', authenticateToken, async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      const cache = await prisma.deviceCache.findFirst({
        orderBy: { lastSync: 'desc' },
      });

      if (cache && cache.telemetry) {
        const telemetryObj = deserialize(cache.telemetry);
        const latest = {};
        for (const [parameter, value] of Object.entries(telemetryObj)) {
          latest[parameter] = { value, timestamp: cache.lastSync };
        }
        if (cache.phases) {
          latest.phases = { value: deserialize(cache.phases), timestamp: cache.lastSync };
        }
        return res.json(latest);
      }

      const telemetry = await prisma.telemetry.findMany({
        orderBy: { timestamp: 'desc' },
        take: 100,
      });

      const latestFromDb = {};
      telemetry.forEach((t) => {
        if (!latestFromDb[t.parameter]) {
          latestFromDb[t.parameter] = { value: t.value, timestamp: t.timestamp };
        }
      });
      res.json(latestFromDb);
    } catch (error) {
      console.error('Error in /api/telemetry/latest:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.get('/history', authenticateToken, async (req, res) => {
    try {
      const { parameter, from, to, groupBy } = req.query;

      const parseTime = (v) => {
        if (!v) return null;
        const n = Number(v);
        if (!Number.isNaN(n) && n > 1000000000) return new Date(n * 1000);
        const d = new Date(v);
        if (!Number.isNaN(d.getTime())) return d;
        return null;
      };

      const fromDate = parseTime(from);
      const toDate = parseTime(to);

      const hours = Math.min(Math.max(parseFloat(req.query.hours) || 24, 1), 24 * 365 * 3);
      const since = fromDate || new Date(Date.now() - hours * 60 * 60 * 1000);
      const until = toDate || new Date();

      const where = { timestamp: { gte: since, lte: until } };
      if (parameter) where.parameter = parameter;

      const groupByMap = {
        '1m': 60,
        '5m': 300,
        '15m': 900,
        '1h': 3600,
        '1d': 86400,
      };
      const bucketSec = groupByMap[groupBy];

      if (bucketSec) {
        const sinceMs = since.getTime();
        const untilMs = until.getTime();
        const bucketMs = bucketSec * 1000;

        // 🛑 timestamp в базе — число (unix ms), поэтому делим его на bucketMs
        const rows = await prisma.$queryRawUnsafe(
          `
          SELECT 
            (CAST(timestamp AS INTEGER) / ${bucketMs}) * ${bucketMs} AS bucket,
            parameter,
            AVG(CAST(value AS REAL)) AS avg_value,
            MIN(CAST(value AS REAL)) AS min_value,
            MAX(CAST(value AS REAL)) AS max_value,
            COUNT(*) AS cnt
          FROM Telemetry
          WHERE timestamp >= ? AND timestamp <= ?
            ${parameter ? 'AND parameter = ?' : ''}
          GROUP BY bucket, parameter
          ORDER BY bucket ASC
          `,
          ...[
            sinceMs,
            untilMs,
            ...(parameter ? [parameter] : []),
          ]
        );

        const result = rows.map((r) => ({
          timestamp: new Date(Number(r.bucket)).toISOString(),
          parameter: r.parameter,
          value: String(r.avg_value),
          min: Number(r.min_value),
          max: Number(r.max_value),
          count: Number(r.cnt),
        }));

        return res.json(result);
      }

      const limit = Math.min(parseInt(req.query.limit, 10) || 200000, 500000);

      const telemetry = await prisma.telemetry.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        take: limit,
      });
      telemetry.reverse();

      res.json(telemetry);
    } catch (error) {
      console.error('Error in /api/telemetry/history:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};