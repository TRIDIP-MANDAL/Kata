import "dotenv/config";
import express from "express";
import morgan from "morgan";

const app = express();
const port = process.env.PORT || 5000;

app.use(morgan("dev"));

app.get("/health", (req, res) => {
  return res.status(200).json({ status: "ok" });
});

app.listen(port, () => {
  console.log(`Health check server listening on port ${port}`);
});