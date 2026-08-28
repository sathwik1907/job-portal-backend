import exp from "express";
import { UserModel } from "../models/User.js";
import { JobModel } from "../models/Job.js";
import { ApplicationModel } from "../models/Application.js";
import { verifyToken } from "../middleware/authMiddleware.js";
import { allowedRoles } from "../middleware/roleMiddleware.js";

export const adminRouter = exp.Router();

// All routes here require ADMIN role
adminRouter.use(verifyToken, allowedRoles("ADMIN"));

// Get system dashboard statistics
adminRouter.get("/dashboard-stats", async (request, response) => {
    try {
        let totalUsers = await UserModel.countDocuments();
        let totalJobSeekers = await UserModel.countDocuments({ role: { $in: ["JOB_SEEKER", "USER"] } });
        let totalEmployers = await UserModel.countDocuments({ role: { $in: ["EMPLOYER", "EMPLOYEE"] } });

        let totalJobs = await JobModel.countDocuments();
        let openJobs = await JobModel.countDocuments({ jobStatus: "OPEN" });
        let closedJobs = await JobModel.countDocuments({ jobStatus: "CLOSED" });

        let totalApplications = await ApplicationModel.countDocuments();
        let appliedCount = await ApplicationModel.countDocuments({ status: "APPLIED" });
        let shortlistedCount = await ApplicationModel.countDocuments({ status: "SHORTLISTED" });
        let rejectedCount = await ApplicationModel.countDocuments({ status: "REJECTED" });
        let hiredCount = await ApplicationModel.countDocuments({ status: "HIRED" });

        response.status(200).json({
            success: true,
            message: "Dashboard statistics fetched successfully",
            data: {
                users: {
                    total: totalUsers,
                    jobSeekers: totalJobSeekers,
                    employers: totalEmployers
                },
                jobs: {
                    total: totalJobs,
                    open: openJobs,
                    closed: closedJobs
                },
                applications: {
                    total: totalApplications,
                    byStatus: {
                        APPLIED: appliedCount,
                        SHORTLISTED: shortlistedCount,
                        REJECTED: rejectedCount,
                        HIRED: hiredCount
                    }
                }
            }
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// View all users (with filtering)
adminRouter.get("/users", async (request, response) => {
    try {
        let { role, isActive } = request.query;

        let query = {};
        if (role) {
            let roleUpper = role.toUpperCase();
            if (roleUpper === "JOB_SEEKER" || roleUpper === "USER") {
                query.role = { $in: ["JOB_SEEKER", "USER"] };
            } else if (roleUpper === "EMPLOYER" || roleUpper === "EMPLOYEE") {
                query.role = { $in: ["EMPLOYER", "EMPLOYEE"] };
            } else {
                query.role = roleUpper;
            }
        }

        if (isActive !== undefined) {
            query.isActive = isActive === "true";
        }

        let users = await UserModel.find(query).select("-password").sort({ createdAt: -1 });

        response.status(200).json({
            success: true,
            message: "Users list fetched successfully",
            count: users.length,
            data: users
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// View single user details
adminRouter.get("/users/:id", async (request, response) => {
    try {
        let userId = request.params.id;
        let user = await UserModel.findById(userId).select("-password");

        if (user === null) {
            return response.status(404).json({ success: false, message: "User not found" });
        }

        response.status(200).json({
            success: true,
            message: "User details fetched",
            data: user
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// Toggle or update user active status (block / unblock)
adminRouter.put("/users/:id/status", async (request, response) => {
    try {
        let userId = request.params.id;
        let { isActive } = request.body;

        if (isActive === undefined) {
            return response.status(400).json({ success: false, message: "isActive boolean is required" });
        }

        let updatedUser = await UserModel.findByIdAndUpdate(
            userId,
            { $set: { isActive: Boolean(isActive) } },
            { new: true }
        ).select("-password");

        if (updatedUser === null) {
            return response.status(404).json({ success: false, message: "User not found" });
        }

        let statusText = updatedUser.isActive ? "activated" : "deactivated";

        response.status(200).json({
            success: true,
            message: `User account has been ${statusText}`,
            data: updatedUser
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// Delete user and associated data
adminRouter.delete("/users/:id", async (request, response) => {
    try {
        let userId = request.params.id;

        let user = await UserModel.findByIdAndDelete(userId);
        if (user === null) {
            return response.status(404).json({ success: false, message: "User not found" });
        }

        // Clean up user's jobs or applications
        await JobModel.deleteMany({ employer: userId });
        await ApplicationModel.deleteMany({ jobSeeker: userId });

        response.status(200).json({
            success: true,
            message: "User and associated data deleted successfully"
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// View all jobs across the platform
adminRouter.get("/jobs", async (request, response) => {
    try {
        let { status } = request.query;

        let query = {};
        if (status) {
            query.jobStatus = status.toUpperCase();
        }

        let jobs = await JobModel.find(query)
            .populate("employer", "name email company")
            .sort({ postedDate: -1 });

        response.status(200).json({
            success: true,
            message: "All jobs fetched successfully",
            count: jobs.length,
            data: jobs
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// Delete any job posting (Admin moderation)
adminRouter.delete("/jobs/:id", async (request, response) => {
    try {
        let jobId = request.params.id;

        let job = await JobModel.findByIdAndDelete(jobId);
        if (job === null) {
            return response.status(404).json({ success: false, message: "Job not found" });
        }

        // Clean up applications
        await ApplicationModel.deleteMany({ job: jobId });

        response.status(200).json({
            success: true,
            message: "Job and its applications deleted successfully by admin"
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// View all applications across the platform
adminRouter.get("/applications", async (request, response) => {
    try {
        let { status } = request.query;

        let query = {};
        if (status) {
            query.status = status.toUpperCase();
        }

        let applications = await ApplicationModel.find(query)
            .populate("job", "title companyName location employmentType jobStatus")
            .populate("jobSeeker", "name email skills location education")
            .sort({ appliedAt: -1 });

        response.status(200).json({
            success: true,
            message: "All platform applications fetched successfully",
            count: applications.length,
            data: applications
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});