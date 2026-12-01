import express from "express";
import {
  deletePoolEvent,
  getPoolEvents,
  postPoolEvent,
} from "../controllers/poolEventController.js";

const poolEventsRouter = express.Router();

poolEventsRouter
  .post("/", postPoolEvent)
  .get("/:propertyId", getPoolEvents)
  .delete("/:id", deletePoolEvent);

export default poolEventsRouter;
