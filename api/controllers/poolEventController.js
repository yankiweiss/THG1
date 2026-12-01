// api/controllers/poolEventController.js
//
// An event is entered ONCE for a whole investment (the "pool").
// The server divides it among the investors by their percentage and saves
// each investor's slice as a normal row in `events`, so every investor page
// and report keeps working exactly as before.

import dataBasePool from "../model/db.js";
import {
  PERCENT_TOLERANCE,
  isDateString,
  previousQuarterOf,
  splitByPercentage,
} from "../utils/poolSplit.js";

const EVENT_TYPES = [
  "Investment",
  "Capital Call",
  "Return to Capital",
  "Return",
];

const POOL_EVENT_COLUMNS = `
  pe.id,
  pe.property_id,
  pe.event_type,
  pe.event_amount,
  to_char(pe.event_date, 'YYYY-MM-DD') AS event_date,
  to_char(pe."from", 'YYYY-MM-DD') AS "from",
  to_char(pe."to", 'YYYY-MM-DD') AS "to",
  pe.notes,
  pe.created_at`;

const fail = (res, status, message) => res.status(status).json({ error: message });

const postPoolEvent = async (req, res) => {
  const { property_id, event_type, event_amount, event_date, from, to, notes } =
    req.body ?? {};

  const propertyId = Number(property_id);
  const amount = Number(event_amount);

  if (!Number.isInteger(propertyId) || propertyId <= 0) {
    return fail(res, 400, "Missing investment.");
  }
  if (!EVENT_TYPES.includes(event_type)) {
    return fail(res, 400, "Unknown event type.");
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return fail(res, 400, "Enter an amount above 0.");
  }

  let eventDate = null;
  let fromDate = null;
  let toDate = null;

  if (event_type === "Return") {
    // Actual Return: by default the previous quarter, unless dates are given
    if (!from && !to) {
      const now = new Date();
      const q = previousQuarterOf(now.getUTCFullYear(), now.getUTCMonth());
      fromDate = q.from;
      toDate = q.to;
    } else {
      fromDate = from;
      toDate = to;
    }
    if (!isDateString(fromDate) || !isDateString(toDate)) {
      return fail(res, 400, "Enter a valid From and To date.");
    }
    if (fromDate > toDate) {
      return fail(res, 400, "The From date must not be after the To date.");
    }
  } else {
    if (!isDateString(event_date)) {
      return fail(res, 400, "Enter a valid event date.");
    }
    eventDate = event_date;
  }

  const cleanNotes =
    typeof notes === "string" && notes.trim() ? notes.trim().slice(0, 2000) : null;

  const client = await dataBasePool.connect();

  try {
    await client.query("BEGIN");

    const investors = await client.query(
      `SELECT iv.id AS investment_id,
              iv.investor_id,
              iv.percentage,
              i.name AS investor_name
       FROM investments iv
       JOIN investors i ON i.id = iv.investor_id
       WHERE iv.property_id = $1
       ORDER BY iv.id
       FOR UPDATE OF iv`,
      [propertyId],
    );

    if (investors.rows.length === 0) {
      await client.query("ROLLBACK");
      return fail(res, 400, "This investment has no investors yet.");
    }

    if (investors.rows.some((r) => r.percentage === null)) {
      await client.query("ROLLBACK");
      return fail(
        res,
        400,
        "Some investors have no percentage yet. Set every percentage first.",
      );
    }

    const pctTotal = investors.rows.reduce(
      (a, r) => a + Number(r.percentage),
      0,
    );
    if (Math.abs(pctTotal - 100) > PERCENT_TOLERANCE) {
      await client.query("ROLLBACK");
      return fail(
        res,
        400,
        `The investors' percentages add up to ${pctTotal.toFixed(4)}%, not 100%. Fix the percentages first.`,
      );
    }

    const shares = splitByPercentage(
      amount,
      investors.rows.map((r) => ({
        id: r.investment_id,
        percentage: Number(r.percentage),
      })),
    );

    const poolInsert = await client.query(
      `INSERT INTO pool_events
         (property_id, event_type, event_amount, event_date, "from", "to", notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [propertyId, event_type, amount, eventDate, fromDate, toDate, cleanNotes],
    );
    const poolEventId = poolInsert.rows[0].id;

    const splits = [];
    for (const share of shares) {
      if (share.cents <= 0) continue;
      await client.query(
        `INSERT INTO events
           (event_date, event_type, event_amount, notes, investment_id,
            "to", "from", pool_event_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          eventDate,
          event_type,
          share.amount,
          cleanNotes,
          share.id,
          toDate,
          fromDate,
          poolEventId,
        ],
      );
      const owner = investors.rows.find((r) => r.investment_id === share.id);
      splits.push({
        investment_id: share.id,
        investor_id: owner.investor_id,
        investor_name: owner.investor_name,
        percentage: Number(owner.percentage),
        amount: share.amount,
      });
    }

    await client.query("COMMIT");

    return res.status(201).json({
      id: poolEventId,
      property_id: propertyId,
      event_type,
      event_amount: amount,
      event_date: eventDate,
      from: fromDate,
      to: toDate,
      notes: cleanNotes,
      splits,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error(error);
    return fail(res, 500, "Server error");
  } finally {
    client.release();
  }
};

const getPoolEvents = async (req, res) => {
  const propertyId = Number(req.params.propertyId);
  if (!Number.isInteger(propertyId)) return fail(res, 400, "Bad investment id.");

  try {
    const result = await dataBasePool.query(
      `SELECT ${POOL_EVENT_COLUMNS},
              COALESCE(
                json_agg(
                  json_build_object(
                    'investment_id', e.investment_id,
                    'investor_id', iv.investor_id,
                    'investor_name', inv.name,
                    'amount', e.event_amount
                  )
                  ORDER BY e.investment_id
                ) FILTER (WHERE e.id IS NOT NULL),
                '[]'
              ) AS splits
       FROM pool_events pe
       LEFT JOIN events e ON e.pool_event_id = pe.id
       LEFT JOIN investments iv ON iv.id = e.investment_id
       LEFT JOIN investors inv ON inv.id = iv.investor_id
       WHERE pe.property_id = $1
       GROUP BY pe.id
       ORDER BY COALESCE(pe.event_date, pe."to") DESC, pe.id DESC`,
      [propertyId],
    );
    return res.json(result.rows);
  } catch (error) {
    console.error(error);
    return fail(res, 500, "Server error");
  }
};

// Deleting a pool event also removes every investor's slice (ON DELETE CASCADE)
const deletePoolEvent = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return fail(res, 400, "Bad event id.");

  try {
    const result = await dataBasePool.query(
      `DELETE FROM pool_events WHERE id = $1 RETURNING id`,
      [id],
    );
    if (result.rowCount === 0) return fail(res, 404, "Event not found.");
    return res.json({ deleted: id });
  } catch (error) {
    console.error(error);
    return fail(res, 500, "Server error");
  }
};

export { postPoolEvent, getPoolEvents, deletePoolEvent };
