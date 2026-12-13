import "dotenv/config";
import express from "express";
import morgan from "morgan";
import cors from 'cors';
import cookieParser from "cookie-parser";
import authRoute from "./routes/auth.route.js";
import eventRoute from "./routes/event.route.js";
import bookRoute, { myBookingsRoute } from "./routes/book.route.js";
const app = express();
const port = process.env.PORT || 5000;

const corsOptions = {
  origin: ['http://localhost:5173'],
    credentials: true, 
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.use(morgan("dev"));
app.use(cookieParser("secret"));
app.use(express.json());
app.get("/health", (req, res) => {
  return res.status(200).json({ status: "ok" });
});

app.use('/api/auth',authRoute);
app.use('/api/events', eventRoute);
app.use('/api/events/:id/book', bookRoute);
app.use('/api/bookings', myBookingsRoute);

app.listen(port, () => {
  console.log(`Health check server listening on port ${port}`);
});