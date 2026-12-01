import "./css/index.css";
import "./css/pool.css";
import { useParams, Link } from "react-router-dom";
import { FiPlus } from "react-icons/fi";
import { MdOutlineUploadFile } from "react-icons/md";
import { RiDeleteBin5Line } from "react-icons/ri";
import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import Loading from "./Loading";
import { authFetch } from "./authFetch";
import { notifyDataChanged } from "./utils/reportRefresh";
import {
  PERCENT_TOLERANCE,
  previousQuarterOf,
  splitByPercentage,
} from "./utils/poolSplit";

// the four kinds of event an admin can enter for the whole investment
const EVENT_OPTIONS = [
  { value: "Return", label: "Actual Return (A.R.)" },
  { value: "Capital Call", label: "Capital Call (C.C.)" },
  { value: "Return to Capital", label: "Return to Capital (R.T.C.)" },
  { value: "Investment", label: "Investment" },
];
const eventLabel = (type) =>
  EVENT_OPTIONS.find((o) => o.value === type)?.label ?? type;
const shortDate = (s) => format(parseISO(s), "MM/dd/yyyy");


const CLOUDINARY_URL =
  "https://api.cloudinary.com/v1_1/dhwtnj8eb/image/upload";
const CLOUDINARY_PRESET = "thehamiltongroup";

function PropertyDetail() {
  const [propertyData, setPropertyData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pictureError, setPictureError] = useState("");
  const [showAddInvestor, setShowAddInvestor] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");

  // pool events (entered once for the whole investment)
  const [poolEvents, setPoolEvents] = useState([]);
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [evType, setEvType] = useState("Return");
  const [evAmount, setEvAmount] = useState("");
  const [manualDates, setManualDates] = useState(false);
  const [evError, setEvError] = useState("");
  const [evSaving, setEvSaving] = useState(false);
  const [pctDraft, setPctDraft] = useState({});
  const [pctError, setPctError] = useState("");

  let { id } = useParams();

  const fetchProperty = async () => {
    const res = await authFetch(`/properties/${id}`);
    const data = await res.json();
    setPropertyData(data);
    setPctDraft({});
    setLoading(true);

    try {
      const pe = await authFetch(`/pool-events/${id}`);
      if (pe.ok) setPoolEvents(await pe.json());
    } catch {
      // the page still works without the event list
    }
  };

  const investors = propertyData?.investors ?? [];
  const totalPct = investors.reduce(
    (sum, inv) => sum + (Number(inv.percentage) || 0),
    0,
  );
  const pctOk =
    investors.length > 0 &&
    investors.every((inv) => inv.percentage !== null && inv.percentage !== undefined) &&
    Math.abs(totalPct - 100) <= PERCENT_TOLERANCE;

  const today = new Date();
  const prevQuarter = previousQuarterOf(today.getFullYear(), today.getMonth());

  // live preview of how the entered amount will be divided
  let preview = [];
  const previewAmount = Number(evAmount);
  if (pctOk && previewAmount > 0) {
    try {
      preview = splitByPercentage(
        previewAmount,
        investors.map((inv) => ({
          id: inv.investment_id,
          name: inv.name,
          percentage: Number(inv.percentage),
        })),
      );
    } catch {
      preview = [];
    }
  }

  useEffect(() => {
    fetchProperty();
  }, []);

  const formatNumbers = (number) => {
    const usdFormatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    });

    return usdFormatter.format(number);
  };

  const handleEditField = async (field, value) => {
    setPropertyData((prev) => ({
      ...prev,
      [field]: value,
    }));

    await authFetch(`/properties/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ field, value }),
    });
  };

  const savePictureUrl = async (value) => {
    const res = await authFetch(`/properties/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ field: "secure_url", value }),
    });
    if (!res.ok) throw new Error("Could not save the picture.");
    setPropertyData((prev) => ({ ...prev, secure_url: value }));
  };

  const handlePictureChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      setPictureError("Please choose an image under 10 MB.");
      return;
    }

    setPictureError("");
    setUploading(true);
    try {
      // Plain fetch on purpose: the login token must never go to Cloudinary
      const fd = new FormData();
      fd.append("file", file);
      fd.append("upload_preset", CLOUDINARY_PRESET);
      const up = await fetch(CLOUDINARY_URL, { method: "POST", body: fd });
      const uploaded = await up.json();
      if (!up.ok || !uploaded.secure_url) throw new Error("Upload failed.");
      await savePictureUrl(uploaded.secure_url);
    } catch {
      setPictureError("The picture could not be uploaded. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePicture = async () => {
    if (!window.confirm("Remove this picture from the property?")) return;
    setPictureError("");
    try {
      await savePictureUrl(null);
    } catch {
      setPictureError("The picture could not be removed. Please try again.");
    }
  };

  const handleAddInvestor = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    setAddError("");

    const name = form.investor_name.value.trim();
    const rawAmount = form.invested_amount.value;
    const rawPref = form.perf_return.value;
    const rawPct = form.percentage.value;
    const amount = Number(rawAmount);
    const pref = Number(rawPref);
    const pct = Number(rawPct);

    if (
      !name ||
      rawAmount === "" ||
      rawPref === "" ||
      !Number.isFinite(amount) ||
      !Number.isFinite(pref) ||
      amount < 0 ||
      pref < 0 ||
      pref > 100
    ) {
      setAddError(
        "Enter a name, an amount, and a preferred return between 0 and 100.",
      );
      return;
    }

    if (rawPct === "" || !Number.isFinite(pct) || pct <= 0 || pct > 100) {
      setAddError("Enter the investor's percentage of this investment (above 0, up to 100).");
      return;
    }

    setAdding(true);
    try {
      const res = await authFetch("/investor/addInvestor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          investor_name: name,
          invested_amount: amount,
          perf_return: pref,
          percentage: pct,
          property_id: Number(id),
        }),
      });
      if (!res.ok) throw new Error("Add failed.");

       await fetchProperty();
      notifyDataChanged();
      form.reset();
      setShowAddInvestor(false);
    } catch {
      setAddError("The investor could not be added. Please try again.");
    } finally {
      setAdding(false);
    }
  };

  const resetEventForm = () => {
    setShowAddEvent(false);
    setEvType("Return");
    setEvAmount("");
    setManualDates(false);
    setEvError("");
  };

  const handleAddEvent = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    setEvError("");

    const amount = Number(evAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setEvError("Enter an amount above 0.");
      return;
    }
    if (!pctOk) {
      setEvError("The investors' percentages must add up to 100% first.");
      return;
    }

    const payload = {
      property_id: Number(id),
      event_type: evType,
      event_amount: amount,
      notes: form.elements.notes.value,
    };

    if (evType === "Return") {
      if (manualDates) {
        payload.from = form.elements.from.value;
        payload.to = form.elements.to.value;
        if (!payload.from || !payload.to) {
          setEvError("Choose both a From and a To date.");
          return;
        }
      } else {
        // default: the quarter before today
        payload.from = prevQuarter.from;
        payload.to = prevQuarter.to;
      }
    } else {
      payload.event_date = form.elements.event_date.value;
      if (!payload.event_date) {
        setEvError("Choose the event date.");
        return;
      }
    }

    setEvSaving(true);
    try {
      const res = await authFetch("/pool-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "The event could not be added.");

      await fetchProperty();
      notifyDataChanged();
      resetEventForm();
    } catch (error) {
      setEvError(error.message || "The event could not be added.");
    } finally {
      setEvSaving(false);
    }
  };

  const handleDeletePoolEvent = async (poolEvent) => {
    if (
      !window.confirm(
        "Delete this event? It will also be removed from every investor.",
      )
    )
      return;
    setEvError("");
    try {
      const res = await authFetch(`/pool-events/${poolEvent.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed.");
      await fetchProperty();
      notifyDataChanged();
    } catch {
      setEvError("The event could not be deleted. Please try again.");
    }
  };

  const savePercentage = async (inv) => {
    const value = Number(pctDraft[inv.investment_id]);
    if (!Number.isFinite(value) || value <= 0 || value > 100) {
      setPctError("A percentage must be above 0 and at most 100.");
      return;
    }
    setPctError("");
    try {
      const res = await authFetch(
        `/investments/${inv.investment_id}/percentage`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ percentage: value }),
        },
      );
      if (!res.ok) throw new Error("Save failed.");
      await fetchProperty();
      notifyDataChanged();
    } catch {
      setPctError("The percentage could not be saved. Please try again.");
    }
  };

const handleCancelAddInvestor = (e) => {
  e.currentTarget.form?.reset();
  setAddError("");
  setShowAddInvestor(false);
};

  return (
    <>
      {loading ? (
        <div className="right-side">
          <div className="main-flex">
            <div className="property-content">
              <input
                className="fw600 input "
                id="big-font"
                type="text"
                value={propertyData?.property_name ?? ""}
                onChange={(e) =>
                  handleEditField("property_name", e.target.value)
                }
              ></input>

              <div className="propertyDetail_flex">
                <div className="pd-picture">
                  {propertyData.secure_url ? (
                    <img
                      src={propertyData.secure_url}
                      alt="property_picture"
                      className="pd-picture-img"
                    />
                  ) : (
                    <div className="pd-picture-empty">No picture yet</div>
                  )}

                  <div className="pd-picture-actions">
                    <label htmlFor="pic_upload" className="pd-btn">
                      <MdOutlineUploadFile />
                      {uploading
                        ? "Uploading..."
                        : propertyData.secure_url
                          ? "Edit"
                          : "Upload"}
                    </label>

                    {propertyData.secure_url && (
                      <button
                        type="button"
                        className="pd-btn pd-btn-danger"
                        onClick={handleDeletePicture}
                        disabled={uploading}
                      >
                        <RiDeleteBin5Line /> Delete
                      </button>
                    )}
                  </div>

                  <input
                    id="pic_upload"
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={handlePictureChange}
                    disabled={uploading}
                  ></input>
                </div>

                <div className="propertyDetail_fin_flex">
                  <div>
                    <h6 className="PropertyDetail-fin-text">Total Investors</h6>
                    <h6 className="PropertyDetail-fin-value">
                      {propertyData?.investors?.length}
                    </h6>
                  </div>
                  <div>
                    <h6 className="PropertyDetail-fin-text">Purchase Price</h6>
                    <h6 className="PropertyDetail-fin-value">
                      {formatNumbers(propertyData.purchase_price)}
                    </h6>
                  </div>
                  <div>
                    <h6 className="PropertyDetail-fin-text">Closing Date</h6>
                    <h6 className="PropertyDetail-fin-value">
                      {propertyData?.closing_date
                        ? format(
                            parseISO(propertyData.closing_date),
                            "MM/dd/yyyy",
                          )
                        : "Loading..."}
                    </h6>
                  </div>
                </div>
              </div>

              {pictureError && <p className="pd-error">{pictureError}</p>}
            </div>

            <div className="PD-in-sec">
              <h4 style={{ fontWeight: "600", marginBottom: "15px" }}>
                QUICK INVESTORS OVERVIEW
              </h4>

              <div className="PD-in-sec-dt">
                {propertyData?.investors?.map((inv) => (
                  <div
                    className="investors_section"
                    key={inv.investment_id ?? inv.id}
                  >
                    <h3 className="fw600 item">{inv.name}</h3>

                    <Link to={`/investorDetail/${propertyData.id}/${inv.id}`}>
                      <div className="investor_details">
                        <h6
                          style={{
                            textAlign: "center",
                            color: "#2570C0",
                            fontWeight: "600",
                          }}
                          className="item k"
                        >
                          Investor<br></br> Portfolio<br></br> Details
                        </h6>

                        <div className="flex-column item k">
                          <h6 className="fw600">INVESTED</h6>
                          <h6 style={{ color: "#2570C0" }} className="fw600">
                            {formatNumbers(inv.invested_amount)}
                          </h6>
                        </div>

                        <div className="flex-column item k">
                          <h6 className="fw600">PERF RETURN</h6>
                          <h6 style={{ color: "#2570C0" }} className="fw600">
                            {inv.perf_return}%
                          </h6>
                        </div>
                      </div>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="pool-section">
            <div className="pool-head">
              <div>
                <h4 className="fw600">INVESTMENT POOL</h4>
                <p className="pool-sub">
                  Events are entered once for the whole investment and divided
                  among the investors by their percentage.
                </p>
              </div>

              {!showAddEvent && (
                <button
                  type="button"
                  className="add-investor"
                  onClick={() => {
                    setShowAddEvent(true);
                    setEvError("");
                  }}
                >
                  <FiPlus style={{ fontSize: "26px" }} />
                  Add Event
                </button>
              )}
            </div>

            {showAddEvent && (
              <form className="pool-form" onSubmit={handleAddEvent}>
                <h5 className="fw600">New event for the whole investment</h5>

                <div className="pool-form-row">
                  <label className="pool-field">
                    <span>Event Type</span>
                    <select
                      value={evType}
                      onChange={(e) => setEvType(e.target.value)}
                    >
                      {EVENT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="pool-field">
                    <span>Total Amount (whole investment)</span>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={evAmount}
                      onChange={(e) => setEvAmount(e.target.value)}
                      required
                    />
                  </label>

                  {evType !== "Return" && (
                    <label className="pool-field">
                      <span>Event Date</span>
                      <input type="date" name="event_date" required />
                    </label>
                  )}
                </div>

                {evType === "Return" && (
                  <div className="pool-ar">
                    <p className="pool-ar-default">
                      Applied to the previous quarter:{" "}
                      <strong>
                        {prevQuarter.label} ({shortDate(prevQuarter.from)} –{" "}
                        {shortDate(prevQuarter.to)})
                      </strong>
                    </p>

                    <label className="pool-check">
                      <input
                        type="checkbox"
                        checked={manualDates}
                        onChange={(e) => setManualDates(e.target.checked)}
                      />
                      Choose different dates instead
                    </label>

                    {manualDates && (
                      <div className="pool-form-row">
                        <label className="pool-field">
                          <span>From</span>
                          <input type="date" name="from" required />
                        </label>
                        <label className="pool-field">
                          <span>To</span>
                          <input type="date" name="to" required />
                        </label>
                      </div>
                    )}
                  </div>
                )}

                <label className="pool-field pool-notes">
                  <span>Notes</span>
                  <textarea name="notes" rows={2} />
                </label>

                {!pctOk && (
                  <p className="pd-error">
                    The investors' percentages add up to{" "}
                    {totalPct.toFixed(4).replace(/\.?0+$/, "")}%, not 100%. Fix
                    the percentages below before adding an event.
                  </p>
                )}

                {preview.length > 0 && (
                  <table className="pool-table pool-preview">
                    <thead>
                      <tr>
                        <th>Each investor receives</th>
                        <th>%</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map((row) => (
                        <tr key={row.id}>
                          <td>{row.name}</td>
                          <td>{Number(row.percentage).toFixed(4)}%</td>
                          <td>{formatNumbers(row.amount)}</td>
                        </tr>
                      ))}
                      <tr className="pool-total-row">
                        <td>Total</td>
                        <td></td>
                        <td>
                          {formatNumbers(
                            preview.reduce((sum, row) => sum + row.cents, 0) /
                              100,
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}

                {evError && <p className="pd-error">{evError}</p>}

                <div className="add-investor-actions">
                  <button
                    type="button"
                    className="add-investor add-investor-cancel"
                    onClick={resetEventForm}
                    disabled={evSaving}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="add-investor"
                    disabled={evSaving || !pctOk}
                  >
                    {evSaving ? "Saving..." : "Add Event"}
                  </button>
                </div>
              </form>
            )}

            {!showAddEvent && evError && <p className="pd-error">{evError}</p>}

            <h5 className="fw600 pool-title">Investor percentages</h5>
            <table className="pool-table">
              <thead>
                <tr>
                  <th>Investor</th>
                  <th>Invested</th>
                  <th>Percentage of investment</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {investors.map((inv) => {
                  const draft = pctDraft[inv.investment_id];
                  const shown =
                    draft !== undefined
                      ? draft
                      : inv.percentage === null || inv.percentage === undefined
                        ? ""
                        : String(Number(inv.percentage));
                  return (
                    <tr key={inv.investment_id}>
                      <td>{inv.name}</td>
                      <td>{formatNumbers(inv.invested_amount)}</td>
                      <td>
                        <input
                          className="pool-pct-input"
                          type="number"
                          min="0"
                          max="100"
                          step="0.0001"
                          value={shown}
                          onChange={(e) =>
                            setPctDraft((prev) => ({
                              ...prev,
                              [inv.investment_id]: e.target.value,
                            }))
                          }
                        />{" "}
                        %
                      </td>
                      <td>
                        {draft !== undefined && (
                          <button
                            type="button"
                            className="pool-save"
                            onClick={() => savePercentage(inv)}
                          >
                            Save
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                <tr className="pool-total-row">
                  <td colSpan={2}>Total</td>
                  <td colSpan={2} className={pctOk ? "pool-ok" : "pool-bad"}>
                    {totalPct.toFixed(4).replace(/\.?0+$/, "")}%{" "}
                    {pctOk ? "✓" : "— must be 100% to add events"}
                  </td>
                </tr>
              </tbody>
            </table>
            {pctError && <p className="pd-error">{pctError}</p>}
            <p className="pool-sub">
              A changed percentage only applies to events added afterwards.
              Events already saved keep the split they were saved with.
            </p>

            <h5 className="fw600 pool-title">Pool events</h5>
            {poolEvents.length === 0 ? (
              <p className="pool-sub">No pool events yet.</p>
            ) : (
              <div className="pool-scroll">
                <table className="pool-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Event</th>
                      <th>Amount</th>
                      <th>Split</th>
                      <th>Notes</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {poolEvents.map((pe) => (
                      <tr key={pe.id}>
                        <td className="pool-nowrap">
                          {pe.event_type === "Return" && pe.from && pe.to
                            ? `${shortDate(pe.from)} – ${shortDate(pe.to)}`
                            : pe.event_date
                              ? shortDate(pe.event_date)
                              : "—"}
                        </td>
                        <td>{eventLabel(pe.event_type)}</td>
                        <td className="pool-nowrap fw600">
                          {formatNumbers(pe.event_amount)}
                        </td>
                        <td>
                          {pe.splits.map((s) => (
                            <div key={s.investment_id} className="pool-nowrap">
                              {s.investor_name}: {formatNumbers(s.amount)}
                            </div>
                          ))}
                        </td>
                        <td>{pe.notes}</td>
                        <td>
                          <button
                            type="button"
                            className="pool-del"
                            onClick={() => handleDeletePoolEvent(pe)}
                            aria-label="Delete event"
                          >
                            <RiDeleteBin5Line />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

<div className="add-investor-section">
        {!showAddInvestor && (
  <button
    type="button"
    className="add-investor"
    onClick={() => {
      setShowAddInvestor(true);
      setAddError("");
    }}
  >
    <FiPlus style={{ fontSize: "26px" }} />
    Add Investor
  </button>
)}

            {showAddInvestor && (
              <form className="add-investor-form" onSubmit={handleAddInvestor}>
                <div className="column-flex" style={{ alignItems: "start" }}>
                  <label htmlFor="new_investor_name" className="fw600">
                    Investor Name
                  </label>
                  <input
                    id="new_investor_name"
                    name="investor_name"
                    type="text"
                    className="deal-input"
                    autoFocus
                    required
                  ></input>
                </div>

                <div className="column-flex" style={{ alignItems: "start" }}>
                  <label htmlFor="new_invested_amount" className="fw600">
                    Amount Invested
                  </label>
                  <input
                    id="new_invested_amount"
                    name="invested_amount"
                    type="number"
                    min="0"
                    step="0.01"
                    className="deal-input"
                    required
                  ></input>
                </div>

                <div className="column-flex" style={{ alignItems: "start" }}>
                  <label htmlFor="new_perf_return" className="fw600">
                    Preferred Return (%)
                  </label>
                  <input
                    id="new_perf_return"
                    name="perf_return"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    className="deal-input"
                    required
                  ></input>
                </div>

                <div className="column-flex" style={{ alignItems: "start" }}>
                  <label htmlFor="new_percentage" className="fw600">
                    Percentage of this investment (%)
                  </label>
                  <input
                    id="new_percentage"
                    name="percentage"
                    type="number"
                    min="0"
                    max="100"
                    step="0.0001"
                    className="deal-input"
                    required
                  ></input>
                </div>

                <div className="add-investor-actions">
  <button
    type="button"
    className="add-investor add-investor-cancel"
    onClick={handleCancelAddInvestor}
    disabled={adding}
  >
    Cancel
  </button>
  <button type="submit" className="add-investor" disabled={adding}>
    {adding ? "Saving..." : "Save Investor"}
  </button>
</div>

                {addError && <p className="pd-error">{addError}</p>}
              </form>
            )}
          </div>
        </div>
      ) : (
        <Loading />
      )}
    </>
  );
}

export default PropertyDetail;

