import "./css/index.css";
import { BarChart } from "./BarChart.jsx";
import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  expectedAndActualQuarterReturns,
  investmentActualReturn,
  investmentToDate,
  expectedReturnAmount,
} from "./utils/CalculatingReturns.js";
import { format, parseISO } from "date-fns";
import Loading from "./Loading.jsx";
import currency from "currency.js";
import { IoSettingsOutline } from "react-icons/io5";
import { authFetch } from "./authFetch";
import { useAuth } from "./AuthContext";


function InvestorDetail() {
  const now = new Date();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const year = now.getFullYear();
  const [investorData, setInvestorData] = useState();
  const [ddSelectedYear, setddSelectedYear] = useState(year);
  const [loading, setLoading] = useState(false);
  const [yearlyReturn, setYearlyReturn] = useState({});

  const events = investorData?.events || [];

  console.log(events);

  const sortedEvents = events.sort((a, b) => {
    const getDate = (obj) => new Date(obj.event_date ?? obj.from ?? obj.to);

    return getDate(a) - getDate(b);
  });

  const initialInvestment = Number(investorData?.invested_amount);
  const closingDate = investorData?.closing_date;

  const perfReturn = Number(investorData?.perf_return);

  let { propertyId, investorId } = useParams();

  console.log(yearlyReturn);

  const fetchProperty = async () => {
    try {
      const res = await authFetch(`/investor/${propertyId}/${investorId}`);

      if (!res.ok) {
        const errorData = await res.json();
        console.error("Backend error:", errorData);
        return;
      }

      const data = await res.json();

      console.log("Investor data:", data);

      setInvestorData(data);
    } catch (error) {
      console.error("Fetch error:", error);
    } finally {
      setLoading(true);
    }
  };

  useEffect(() => {
    fetchProperty();
  }, []);

  const yearsY = events.map((event) => {
    const date = event.event_date ?? event.to ?? event.from;

    return new Date(date).getFullYear();
  });

  const years = new Set(yearsY);

  const expectedData = closingDate
    ? expectedAndActualQuarterReturns(
        ddSelectedYear,
        initialInvestment,
        events,
        perfReturn,
        closingDate,
      )
    : { chartData: [], totalExpected: 0 };

  /*const createUpdateYearlyReturn = async () => {
    const response = await authFetch(
      `/investmentReturn/${propertyId}/${investorId}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          property_id: propertyId,
          investor_id: investorId,
        }),
      },
    );

    const result = await response.json();

    console.log(result);
  };*/

  const barChartData = {
    datasets: [
      {
        label: "Actual Return",
        data: expectedData.actualReturnData,
        backgroundColor: "#003505",
        barPercentage: 0.4, // controls width of each bar
        categoryPercentage: 0.8,
      },

      {
        label: "Preferred Return",
        data: expectedData.expectedReturnData,
        backgroundColor: "#00026d",
        barPercentage: 0.4, // controls width of each bar
        categoryPercentage: 0.8, // controls space between groups
      },
    ],
  };

  const barChartOptions = {
    maintainAspectRatio: false,

    scales: {
      x: {
        type: "time",
        time: {
          unit: "quarter",
        },
      },

      y: {
        ticks: {
          callback: function (value) {
            return "$" + value;
          },
        },
      },
    },

    plugins: {
      datalabels: {
        display: true,
        color: "#000",
        anchor: "end",
        align: "top",
        formatter: (value) => `$${value.y.toLocaleString()}`,
        font: {
          weight: "bold",
          size: 10,
        },
      },
      legend: {
        position: "top",
      },
    },
  };

  const formatNumbers = (number) => {
    const usdFormatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    });

    return usdFormatter.format(number);
  };

  const handleEditField = async (field, value) => {
    setInvestorData((prev) => ({
      ...prev,
      [field]: value,
    }));

    const payload = {
      field,
      value,
    };

    await authFetch(`/investor/${investorId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  };

  console.log(closingDate);

  return (
    <>
      {loading ? (
        <div className="right-side">
          <div className="main_page">
            <h3 className="fw600">{investorData?.property_name}</h3>

            <div className="top-flex">
              <img
                src={investorData?.secure_url}
                width={"300px"}
                height={"146px"}
                style={{
                  borderRadius: "8px",
                  boxShadow: "4px 4px 5px 1px  #1B3C77BF",
                }}
                alt="property_picture"
              />
              <div className="ID_investor_name">
                <h6 style={{ color: "#2570C0" }} className="fw600">
                  INVESTOR
                </h6>

                <input
                  id="big-font"
                  style={{ width: "95%" }}
                  className="input fw600 "
                  value={investorData?.investor_name}
                  readOnly={!isAdmin}
                  onChange={(e) => handleEditField("name", e.target.value)}
                ></input>
              </div>
              <div className="ID-investor-details">
                <div className="column-flex">
                  <h6 className="ID-text fw600">
                    INITIAL<br></br> INVESTMENT{" "}
                  </h6>
                  <h6 className="fw600">
                    {formatNumbers(investorData?.invested_amount)}
                  </h6>
                </div>

                <div className="column-flex">
                  <h6 className="ID-text fw600">
                    INVESTMENT<br></br> TO DATE{" "}
                  </h6>
                  <h6 className="fw600">
                    <h6 className="fw600">
                      {formatNumbers(
                        investmentToDate(
                          investorData?.invested_amount,
                          investorData?.events,
                        ),
                      )}
                    </h6>
                  </h6>
                </div>

                <div className="column-flex">
                  <h6 className="ID-text fw600">
                    ACTUAL<br></br> RETURN
                  </h6>
                  <h6 className="fw600">
                    {formatNumbers(investmentActualReturn(events))}
                  </h6>
                </div>
                <div className="column-flex">
                  <h6 className="ID-text fw600">
                    PREFERRED <br></br>RETURN
                  </h6>
                  <h6 className="fw600">
                    {formatNumbers(
                      expectedReturnAmount(
                        investorData?.closing_date,
                        investorData?.invested_amount,
                        investorData?.events,
                        investorData?.perf_return,
                      ),
                    )}
                  </h6>
                </div>
              </div>
            </div>
          </div>

          <div className="capital_breakdown">
            <div className="cb-top">
              <select onChange={(e) => setddSelectedYear(e.target.value)}>
                <option selected disabled>
                  Select Year
                </option>
                {[...years].map((year) => (
                  <option value={year}>{year}</option>
                ))}
              </select>

            </div>

            <div className="capital_events_amount">
              <h4
                style={{
                  color: "#2570C0",
                  writingMode: "sideways-lr",
                  textAlign: "center",
                }}
              >
                Amount
              </h4>
              <div className="quarterly_breakdown">
                <BarChart data={barChartData} options={barChartOptions} />
              </div>

              <h4
                style={{
                  color: "#2570C0",
                  writingMode: "sideways-lr",
                  textAlign: "center",
                  width: "0.5rem",
                }}
              >
                Capital Events
              </h4>
              <div className="event_table">
                <table>
                  <thead>
                    <tr style={{ color: "#2570C0" }}>
                      <th style={{ minWidth: "30px" }}>Event Date</th>
                      <th style={{ minWidth: "25px" }}>Event Amount</th>
                      <th style={{ minWidth: "25px" }}>Event Type</th>
                      <th style={{ minWidth: "30px" }}>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        {format(
                          parseISO(investorData?.closing_date),
                          "MM/dd/yyyy",
                        )}
                      </td>
                      <td>{formatNumbers(investorData?.invested_amount)}</td>
                      <td>Initial Investment</td>
                    </tr>

                    {sortedEvents?.length > 0 ? (
                      sortedEvents?.map((evt) => (
                        <tr>
                          {evt.event_date === null ? (
                            <td>
                              {format(parseISO(evt.from), "MM/dd/yyyy")}-
                              <br></br>
                              {format(parseISO(evt.to), "MM/dd/yyyy")}
                            </td>
                          ) : (
                            <td>
                              {" "}
                              {format(parseISO(evt.event_date), "MM/dd/yyyy")}
                            </td>
                          )}
                          <td>{formatNumbers(evt.event_amount)}</td>
                          <td>{evt.event_type}</td>
                          <td>
                            <textarea cols="10" readOnly>
                              {evt.notes}
                            </textarea>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <h6>no events yet</h6>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/*{isAdmin && (
            <button
              type="button"
              onClick={() => createUpdateYearlyReturn(investorData)}
            >
              Test Investment Return API{" "}
            </button>
          )}*/}
        </div>
      ) : (
        <Loading />
      )}
    </>
  );
}

export default InvestorDetail;
