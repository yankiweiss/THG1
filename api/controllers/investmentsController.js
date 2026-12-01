import dataBasePool from "../model/db.js";

const getAllInvestments = async (req, res) => {
  try {
    const getAllInvestmentsDB = `
 SELECT
    i.id AS investment_id,
    i.property_id,
    i.investor_id,
    i.invested_amount,
    i.perf_return,
    p.property_name,
    inv.name AS investor_name,
    COALESCE(ev.events, '[]'::json) AS events
FROM investments i
JOIN properties p ON i.property_id = p.id
JOIN investors inv ON i.investor_id = inv.id
LEFT JOIN (
    SELECT
        investment_id,
        json_agg(
            json_build_object(
                'id', id,
                'event_type', event_type,
                'event_amount', event_amount,
                'date', event_date,
                'from_date', from,
                'to_date', to
            )
        ) AS events
    FROM events
    GROUP BY investment_id
) ev ON ev.investment_id = i.id`;

    const result = await dataBasePool.query(getAllInvestmentsDB);
    res.json(result.rows);
  } catch (error) {
    console.log(error);
      res.status(500).json({ error: "Server error" });
  }
};

// Change one investor's share (percentage) of an investment.
// Only events added AFTER the change use the new percentage.
const updateInvestmentPercentage = async (req, res) => {
  const id = Number(req.params.id);
  const percentage = Number(req.body?.percentage);

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "Bad investment id." });
  }
  if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
    return res
      .status(400)
      .json({ error: "Percentage must be above 0 and at most 100." });
  }

  try {
    const result = await dataBasePool.query(
      `UPDATE investments
       SET percentage = $1
       WHERE id = $2
       RETURNING id, property_id, investor_id, percentage`,
      [percentage, id],
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Investment not found." });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Server error" });
  }
};

export { updateInvestmentPercentage };
export default getAllInvestments;



