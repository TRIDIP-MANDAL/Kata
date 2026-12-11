import "dotenv/config";
import express from "express";
import morgan from "morgan";

const app = express();
const port = process.env.PORT || 5000;

app.use(morgan("dev"));

import authRoute from "./routes/auth.route.js";

app.use(express.json());
app.get("/health", (req, res) => {
  return res.status(200).json({ status: "ok" });
});

app.use('/api/auth',authRoute);

app.listen(port, () => {
  console.log(`Health check server listening on port ${port}`);
});