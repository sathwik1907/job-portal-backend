import exp from "express";
import { connect } from "mongoose";
import { config } from "dotenv";
import cookieParser from "cookie-parser";
import cors from "cors";

import { authRouter } from "./APIs/authAPIs.js";
import { jobSeekerRouter } from "./APIs/jobSeekerAPIs.js";
import { employerRouter } from "./APIs/employerAPIs.js";
import { adminRouter } from "./APIs/adminAPIs.js";

config();
const app = exp();

const port = process.env.PORT || 6000;

async function connectDB() {
    try {
        await connect(process.env.DB_URL);
        console.log("Connection to Database is success");

        app.listen(port, () => console.log(`Server running on port ${port}...`));
    } catch (error) {
        console.log("Error occured", error.message);
    }
}

connectDB();

// Middlewares
app.use(cors({ origin: true, credentials: true }));
app.use(exp.json());
app.use(cookieParser());

// Base health check
app.get("/", (request, response) => {
    response.json({ success: true, message: "Job Portal Backend API is running" });
});

// API Routes
app.use("/auth-api", authRouter);
app.use("/jobseeker-api", jobSeekerRouter);
app.use("/employer-api", employerRouter);
app.use("/admin-api", adminRouter);

// Standard API Route aliases
app.use("/api/auth", authRouter);
app.use("/api/job-seeker", jobSeekerRouter);
app.use("/api/employer", employerRouter);
app.use("/api/admin", adminRouter);

// Global Error Handler
app.use((error, request, response, next) => {
    console.log("Error occured: ", error.message);
    response.status(500).json({ success: false, message: "Error Occured", reason: error.message });
});