import { useRef, useState } from "react";
import "./index.css";
import { MdOutlineUploadFile } from "react-icons/md";
import { RiDeleteBin5Line } from "react-icons/ri";
import { FaPlus } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { format, parseISO, isValid } from "date-fns";
import { authFetch } from "./authFetch";
import { notifyDataChanged } from "./utils/reportRefresh";


function AddDeal() {
  const navigate = useNavigate();
  const [CoSponsors, setCoSponsors] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [Investor, setInvestor] = useState([
    {
      investor_name: "",
      amount_invested: "",
      preferred_return: "",
      percentage: "100",
    },
  ]);
  const [submitError, setSubmitError] = useState("");
  const formRef = useRef(null);
  const imageHolder = useRef(null);
  const imageSelect = useRef(null);

  const handleAddBtn = () => {
    setInvestor([
      ...Investor,
      {
        investor_name: "",
        amount_invested: 0,
        preferred_return: 0,
        percentage: "",
      },
    ]);
  };

  const handleDelete = (i) => {
    if (i === 0) {
      return;
    }
    const deleteVal = [...Investor];
    deleteVal.splice(i, 1);
    setInvestor(deleteVal);
  };

  const handleChange = (e, i) => {
    const { name, value } = e.target;
    setInvestor((AllInvestors) =>
      AllInvestors.map((item, index) =>
        index === i ? { ...item, [name]: value } : item,
      ),
    );
  };

  const previewImage = () => {
    const file = imageSelect.current.files[0];
    if (file) {
      imageHolder.current.src = URL.createObjectURL(file);
      imageHolder.current.style.display = "block"; // Show the image
    }
  };

  const handleDateChange = (e) => {
    const dateString = e.target.value;

    const newDate = parseISO(dateString);

    if (isValid(newDate)) {
      setSelectedDate(newDate);
    }
  };

  const submitData = async (e) => {
    e.preventDefault();
    let formData = new FormData(formRef.current);
    let allFormData = Object.fromEntries(formData);

    setSubmitError("");

    // every investor's percentage of the investment must add up to 100
    const totalPercentage = Investor.reduce(
      (sum, inv) => sum + (Number(inv.percentage) || 0),
      0,
    );
    const everyPercentage = Investor.every((inv) => Number(inv.percentage) > 0);
    if (!everyPercentage || Math.abs(totalPercentage - 100) > 0.01) {
      setSubmitError(
        "Each investor needs a percentage, and the percentages must add up to 100%.",
      );
      return;
    }

    const picFile = imageSelect.current.files[0];

    const uploadToCloudinary = async (file) => {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("upload_preset", "thehamiltongroup");

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/dhwtnj8eb/image/upload`,
        {
          method: "POST",
          body: fd,
        },
      );

      const data = await res.json();

      return data.secure_url;
    };

    let uploadedPicUrl = "";
    if (picFile) {
      uploadedPicUrl = await uploadToCloudinary(picFile);
    }

    const payload = {
      ...allFormData,
      investors: Investor,
      pictures: uploadedPicUrl,
    };

    try {
      const res = await authFetch("/properties/addDeal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "The property could not be created.");
      }
    } catch (error) {
      setSubmitError(error.message || "The property could not be created.");
      return;
    }

    setInvestor([
      {
        investor_name: "",
        amount_invested: "",
        preferred_return: "",
        percentage: "100",
      },
    ]);

    imageHolder.current.src = "";

    formRef.current.reset();
    notifyDataChanged();
    navigate("/");
  };

  return (
    <>
      <div className="right-side">
        <div className="top-content">
          <div className="column-flex AD-item">
            <h3 className="fw600">CREATE NEW PROPERTY</h3>
            <p style={{ color: "#7F9DC9" }}>
              Set up your property details to start tracking investors <br></br>
              and returns with comprehensive portfolio management
            </p>
          </div>

          <button
            style={{ height: "2rem" }}
            className="deal-btn AD-item"
            onClick={() => setCoSponsors(false)}
          >
            Limited Partner Deal
          </button>

          <button
            style={{ height: "2rem" }}
            className="deal-btn AD-item"
            onClick={() => setCoSponsors(true)}
          >
            Co-Sponsors
          </button>
        </div>

        <form ref={formRef} onSubmit={submitData}>
          <div className="prop-info-image">
            <div
              className="column-flex"
              style={{ alignItems: "start", width: "55%" }}
            >
              <h3 className="fw600">Property Information</h3>
              <p style={{ color: "#7F9DC9" }}>
                Essential details about the property asset
              </p>

              <label
                htmlFor="property_name"
                className="fw600 "
                style={{ marginBottom: "10px" }}
              >
                Property Name
              </label>
              <input
                type="text"
                name="property_name"
                id="property_name"
                className="deal-input"
                autoFocus
                required
              ></input>

              <label
                htmlFor="property_name"
                className="fw600"
                style={{ marginBottom: "10px" }}
              >
                Purchase Price{" "}
              </label>
              <input
                type="number"
                name="purchase_price"
                id="purchase_price"
                className="deal-input"
              ></input>

              <label
                htmlFor="closing_date"
                className="fw600"
                style={{ marginBottom: "10px" }}
              >
                Closing Date
              </label>
              <input
                type="date"
                value={format(selectedDate, "yyyy-MM-dd")}
                name="closing_date"
                id="closing_date"
                className="deal-input"
                onChange={handleDateChange}
              ></input>
            </div>

            <div
              className="column-flex"
              style={{ alignItems: "start", width: "55%" }}
            >
              <h3 className="fw600">Documents & Media</h3>
              <p style={{ color: "#7F9DC9" }}>
                Upload property images and related documents
              </p>

              <div className="upload_field">
                <img src="#" className="preview-img" ref={imageHolder} />

                <label htmlFor="pic_upload">
                  <MdOutlineUploadFile
                    fontSize={"50px"}
                    color="#2569C0"
                    style={{ cursor: "pointer" }}
                  />
                </label>
                <input
                  id="pic_upload"
                  type="file"
                  accept="image/*"
                  ref={imageSelect}
                  style={{ display: "none" }}
                  onChange={previewImage}
                ></input>
                <div className="column-flex">
                  <h5 className="fw600"> Click to upload images</h5>
                  <h6 style={{ color: "#7F9DC9" }}>
                    Used for property identity
                  </h6>
                </div>
              </div>

              <div className="upload_field">
                <label htmlFor="doc_upload">
                  <MdOutlineUploadFile
                    fontSize={"50px"}
                    color="#2569C0"
                    style={{ cursor: "pointer" }}
                  />
                </label>
                <input
                  id="doc_upload"
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                ></input>
                <div className="column-flex">
                  <h5 className="fw600">Click to upload documents</h5>
                  <h6 style={{ color: "#7F9DC9" }}>
                    Operating agreement, PPM, contracts
                  </h6>
                </div>
              </div>
            </div>
          </div>
        </form>

        <div className="AD_investor_section">
          <div className="investor_heading">
            <div className="investor_heading-wording">
              <h3 className="fw600">Investor Details</h3>
              <h6>Add investor and contribution details</h6>
            </div>
            {CoSponsors && (
              <button
                className="add-investor-btn"
                type="button"
                onClick={handleAddBtn}
              >
                {" "}
                <FaPlus /> Add Investor
              </button>
            )}
          </div>

          {Investor.map((value, i) => (
            <>
              <div className="investor_form" key={i}>
                <div className="column-flex" style={{ alignItems: "start" }}>
                  <label
                    htmlFor="investor_name"
                    className="fw600"
                    style={{ marginBottom: "10px" }}
                  >
                    Investor Name{" "}
                  </label>
                  <input
                    type="text"
                    name="investor_name"
                    id="investor_name"
                    value={value.investor_name}
                    className="deal-input"
                    onChange={(e) => handleChange(e, i)}
                  ></input>
                </div>
                <div className="column-flex" style={{ alignItems: "start" }}>
                  <label
                    htmlFor="amount_invested"
                    className="fw600"
                    style={{ marginBottom: "10px" }}
                  >
                    Amount Invested{" "}
                  </label>
                  <input
                    type="text"
                    name="amount_invested"
                    id="amount_invested"
                    value={value.amount_invested}
                    className="deal-input"
                    onChange={(e) => handleChange(e, i)}
                  ></input>
                </div>

                <div className="column-flex" style={{ alignItems: "start" }}>
                  <label
                    htmlFor="preferred_return"
                    className="fw600"
                    style={{ marginBottom: "10px" }}
                  >
                    Preferred Return{" "}
                  </label>
                  <input
                    type="text"
                    name="preferred_return"
                    id="preferred_return"
                    className="deal-input"
                    value={value.preferred_return}
                    onChange={(e) => handleChange(e, i)}
                  ></input>
                </div>
                <div className="column-flex" style={{ alignItems: "start" }}>
                  <label
                    htmlFor={`percentage_${i}`}
                    className="fw600"
                    style={{ marginBottom: "10px" }}
                  >
                    Percentage of Investment (%){" "}
                  </label>
                  <input
                    type="text"
                    name="percentage"
                    id={`percentage_${i}`}
                    className="deal-input"
                    value={value.percentage}
                    onChange={(e) => handleChange(e, i)}
                  ></input>
                </div>
                {CoSponsors && (
                  <button
                    type="button"
                    style={{ border: "none", backgroundColor: "transparent" }}
                    onClick={() => handleDelete(i)}
                  >
                    <RiDeleteBin5Line fontSize={"25px"} color="red" />
                  </button>
                )}
                <hr></hr>
              </div>
            </>
          ))}
        </div>

        {submitError && <p className="pd-error">{submitError}</p>}

        <button type="submit" className="submitBtn" onClick={submitData}>
          Create New Property
        </button>
      </div>
    </>
  );
}

export default AddDeal;
