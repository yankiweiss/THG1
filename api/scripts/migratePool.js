// api/scripts/migratePool.js
//
// One-time database update for "pool events". Safe to run more than once:
// it only ADDS things and never deletes or changes existing events.
//
// Run from the api folder:   node scripts/migratePool.js
//
// What it does
//  1. investments.percentage   - each investor's share of the investment
//  2. pool_events              - the events the admin enters for a whole investment
//  3. events.pool_event_id     - links each investor's slice to its pool event
//  4. fills percentage for existing investors from their invested amounts
//     (amount / total invested in that investment x 100)

import dataBasePool from "../model/db.js";

const client = await dataBasePool.connect();

try {
  await client.query("BEGIN");

  await client.query(
    `ALTER TABLE investments ADD COLUMN IF NOT EXISTS percentage NUMERIC(9,6)`,
  );

  await client.query(`
    CREATE TABLE IF NOT EXISTS pool_events (
      id SERIAL PRIMARY KEY,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      event_amount NUMERIC(14,2) NOT NULL,
      event_date DATE,
      "from" DATE,
      "to" DATE,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  await client.query(
    `ALTER TABLE events
       ADD COLUMN IF NOT EXISTS pool_event_id INTEGER
       REFERENCES pool_events(id) ON DELETE CASCADE`,
  );

  // invested_amount can be text and may be blank, so clean it first
  // (blank / unreadable counts as 0).
  const filled = await client.query(`
    WITH amt AS (
      SELECT id, property_id,
             COALESCE(
               NULLIF(regexp_replace(invested_amount::text, '[^0-9.]', '', 'g'), '')::numeric,
               0
             ) AS amount
      FROM investments
    ),
    tot AS (
      SELECT property_id, SUM(amount) AS total, COUNT(*) AS cnt
      FROM amt
      GROUP BY property_id
    )
    UPDATE investments i
    SET percentage = ROUND(
      CASE
        WHEN tot.total > 0 THEN amt.amount / tot.total * 100
        ELSE 100.0 / tot.cnt
      END, 6)
    FROM amt, tot
    WHERE amt.id = i.id
      AND tot.property_id = i.property_id
      AND i.percentage IS NULL
    RETURNING i.id
  `);

  await client.query("COMMIT");
  console.log("Pool update done.");
  console.log(`Percentages filled in for ${filled.rowCount} investor(s).`);

  const check = await dataBasePool.query(`
    SELECT p.property_name,
           ROUND(SUM(i.percentage), 4) AS total_percentage
    FROM investments i
    JOIN properties p ON p.id = i.property_id
    GROUP BY p.property_name
    ORDER BY p.property_name
  `);
  console.table(check.rows);
} catch (error) {
  await client.query("ROLLBACK");
  console.error("FAILED (nothing was changed):", error.message);
} finally {
  client.release();
  await dataBasePool.end();
}
