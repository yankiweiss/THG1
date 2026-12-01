import dataBasePool from "../model/db.js";

const postAProperty = async (req, res) => {
  const { property_name, purchase_price, investors, pictures, closing_date } =
    req.body;

  if (!Array.isArray(investors)) {
    return res.status(400).json({ error: "Invalid investors data" });
  }

  const client = await dataBasePool.connect();

  try {
    await client.query("BEGIN");

    const propertyResult = await client.query(
      `INSERT INTO properties(property_name, purchase_price, secure_url, closing_date)
       VALUES($1, $2, $3, $4) RETURNING id`,
      [property_name, purchase_price, pictures, closing_date],
    );

    if (!propertyResult.rows.length) {
      throw new Error("Property insert failed");
    }

    const propertyID = propertyResult.rows[0].id;

    // Each investor's share of the investment. If a percentage was typed for
    // everyone it must add up to 100; if left empty it is worked out from
    // the amounts invested.
    const typed = investors.map((e) => Number(e.percentage));
    const allTyped = typed.every((p) => Number.isFinite(p) && p > 0 && p <= 100);
    let percentages;
    if (allTyped) {
      const total = typed.reduce((a, p) => a + p, 0);
      if (Math.abs(total - 100) > 0.01) {
        throw Object.assign(new Error("Percentages must add up to 100."), {
          badRequest: true,
        });
      }
      percentages = typed;
    } else {
      const amounts = investors.map((e) => Number(e.amount_invested) || 0);
      const sum = amounts.reduce((a, n) => a + n, 0);
      percentages = amounts.map((n) =>
        sum > 0 ? (n / sum) * 100 : 100 / investors.length,
      );
    }

    for (const [index, entry] of investors.entries()) {
      const { investor_name, amount_invested, preferred_return } = entry;

      const investorResult = await client.query(
        `INSERT INTO investors (name) VALUES ($1) RETURNING id`,
        [investor_name],
      );

      const investorID = investorResult.rows[0].id;

      await client.query(
        `INSERT INTO investments (
          investor_id,
          property_id,
          invested_amount,
          perf_return,
          percentage
        ) VALUES ($1, $2, $3, $4, $5)`,
        [
          investorID,
          propertyID,
          amount_invested,
          preferred_return,
          percentages[index],
        ],
      );
    }

    await client.query("COMMIT");

    res.status(201).json({ message: "Property created successfully" });
  } catch (error) {
    await client.query("ROLLBACK"); // ✅ critical
    console.error(error);
    if (error.badRequest) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
};

const getAllProperties = async (req, res) => {
  const getAllPropertiesDB = `
        SELECT p.* ,

            json_agg(
            json_build_object(
            'investment_id', i.id,
            'investor_name',  i.name
             )) AS investors

             FROM properties p

           LEFT JOIN investments inv
           ON inv.property_id = p.id

           LEFT JOIN investors i
           ON i.id = inv.investor_id

        GROUP BY p.id`;

  console.log("query started");

  //console.log(process.env.DATABASE_URL);

  let result;

  // will need to get for each property the investor associate data.

  try {
    result = await dataBasePool.query(getAllPropertiesDB);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Server error" });
  }

  console.log("QUERY DONE");

  return res.json(result.rows);
};

const getPropertyById = async (req, res) => {
  const propertyId = parseInt(req.params.id, 10);

  try {
    const propertyResult = await dataBasePool.query(
      `SELECT *
        FROM properties WHERE id = $1`,
      [propertyId],
    );

    const investorResult = await dataBasePool.query(
      `
      SELECT 
        i.id AS investor_id,
        i.name AS investor_name,
        inv.invested_amount,
        inv.perf_return,
        inv.percentage,
        inv.role,
        inv.id AS investment_id
      FROM investors i
      JOIN investments inv ON inv.investor_id = i.id
      WHERE inv.property_id = $1
      ORDER BY inv.id
      `,
      [propertyId],
    );

    if (propertyResult.rows.length === 0) {
      return res.status(404).json({ error: "Property not found" });
    }

    res.json({
      ...propertyResult.rows[0],
      investors: investorResult.rows.map((row) => ({
        id: row.investor_id,
        name: row.investor_name,
        invested_amount: row.invested_amount,
        perf_return: row.perf_return,
        percentage: row.percentage === null ? null : Number(row.percentage),
        role: row.role,
        investment_id: row.investment_id,
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error", error });
  }
};

const deleteProperty = async (req, res) => {
  const { propertyId } = req.params;

  console.log(propertyId);
  try {
    const deleteById = await dataBasePool.query(
      `
      DELETE FROM properties
      WHERE id = $1
       RETURNING *`,
      [propertyId],
    );

    res.status(200).json(deleteById.rows[0]);
  } catch (error) {
    console.log(error);
  }
};

const ALLOWED_PROPERTY_FIELDS = [
  "property_name",
  "purchase_price",
  "closing_date",
  "secure_url",
];

const updatePropertyField = async (req, res) => {
  const { id } = req.params;
  const { field, value } = req.body;

  if (!ALLOWED_PROPERTY_FIELDS.includes(field)) {
  return res.status(400).json({ error: "Invalid field" });
}

  try {
    const result = await dataBasePool.query(
      `UPDATE properties
      SET ${field} = $1
      WHERE id = $2
      RETURNING *; `,
      [value, id],
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Update failed" });
  }
};

export {
  postAProperty,
  getAllProperties,
  getPropertyById,
  deleteProperty,
  updatePropertyField,
};
