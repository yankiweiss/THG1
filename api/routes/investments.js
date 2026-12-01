import express from "express";
import getAllInvestments, {
  updateInvestmentPercentage,
} from "../controllers/investmentsController.js";
const investmentsRouter = express.Router();

investmentsRouter.get("/", getAllInvestments);
investmentsRouter.put("/:id/percentage", updateInvestmentPercentage);

export default investmentsRouter;
