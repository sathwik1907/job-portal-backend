import exp from "express";
import { JobModel } from "../models/Job.js";
import { ApplicationModel } from "../models/Application.js";
import { verifyToken } from "../middleware/authMiddleware.js";
import { allowedRoles } from "../middleware/roleMiddleware.js";

export const employerRouter = exp.Router();

// All routes here require EMPLOYER authentication
employerRouter.use(verifyToken, allowedRoles("EMPLOYER", "EMPLOYEE"));

// Post a new job
employerRouter.post("/jobs", async (request, response) => {
    try {
        let jobData = request.body;
        let currentUserId = request.user.id;

        jobData.employer = currentUserId;

        let jobDocument = await JobModel.create(jobData);

        response.status(201).json({
            success: true,
            message: "Job posted successfully",
            data: jobDocument
        });
    } catch (error) {
        response.status(400).json({ success: false, message: error.message });
    }
});

// View all jobs posted by logged-in employer
employerRouter.get("/jobs", async (request, response) => {
    try {
        let currentUserId = request.user.id;
        let { status } = request.query;

        let query = { employer: currentUserId };
        if (status) {
            query.jobStatus = status.toUpperCase();
        }

        let jobs = await JobModel.find(query).sort({ postedDate: -1 });

        response.status(200).json({
            success: true,
            message: "Employer jobs fetched successfully",
            count: jobs.length,
            data: jobs
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// View specific job posted by logged-in employer
employerRouter.get("/jobs/:id", async (request, response) => {
    try {
        let jobId = request.params.id;
        let currentUserId = request.user.id;

        let job = await JobModel.findOne({ _id: jobId, employer: currentUserId });

        if (job === null) {
            return response.status(404).json({ success: false, message: "Job not found or unauthorized" });
        }

        response.status(200).json({ success: true, message: "Job details fetched", data: job });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// Update a job posting
employerRouter.put("/jobs/:id", async (request, response) => {
    try {
        let jobId = request.params.id;
        let currentUserId = request.user.id;
        let updateData = request.body;

        // Disallow transferring employer
        delete updateData.employer;

        let updatedJob = await JobModel.findOneAndUpdate(
            { _id: jobId, employer: currentUserId },
            { $set: updateData },
            { new: true, runValidators: true }
        );

        if (updatedJob === null) {
            return response.status(404).json({ success: false, message: "Job not found or unauthorized" });
        }

        response.status(200).json({
            success: true,
            message: "Job updated successfully",
            data: updatedJob
        });
    } catch (error) {
        response.status(400).json({ success: false, message: error.message });
    }
});

// Delete a job posting
employerRouter.delete("/jobs/:id", async (request, response) => {
    try {
        let jobId = request.params.id;
        let currentUserId = request.user.id;

        let job = await JobModel.findOneAndDelete({ _id: jobId, employer: currentUserId });

        if (job === null) {
            return response.status(404).json({ success: false, message: "Job not found or unauthorized" });
        }

        // Clean up associated applications
        await ApplicationModel.deleteMany({ job: jobId });

        response.status(200).json({
            success: true,
            message: "Job and its applications deleted successfully"
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// View all applications received for a specific job
employerRouter.get("/jobs/:id/applications", async (request, response) => {
    try {
        let jobId = request.params.id;
        let currentUserId = request.user.id;

        // Verify the job belongs to this employer
        let job = await JobModel.findOne({ _id: jobId, employer: currentUserId });
        if (job === null) {
            return response.status(404).json({ success: false, message: "Job not found or unauthorized" });
        }

        let { status } = request.query;
        let query = { job: jobId };
        if (status) {
            query.status = status.toUpperCase();
        }

        let applications = await ApplicationModel.find(query)
            .populate("jobSeeker", "name email skills location education")
            .sort({ appliedAt: -1 });

        response.status(200).json({
            success: true,
            message: "Applications for job fetched successfully",
            count: applications.length,
            jobTitle: job.title,
            data: applications
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// View all applications across all jobs posted by employer
employerRouter.get("/applications", async (request, response) => {
    try {
        let currentUserId = request.user.id;

        // Find all jobs by this employer
        let employerJobs = await JobModel.find({ employer: currentUserId }).select("_id");
        let jobIds = employerJobs.map(j => j._id);

        let { status } = request.query;
        let query = { job: { $in: jobIds } };
        if (status) {
            query.status = status.toUpperCase();
        }

        let applications = await ApplicationModel.find(query)
            .populate("job", "title companyName location employmentType jobStatus")
            .populate("jobSeeker", "name email skills location education")
            .sort({ appliedAt: -1 });

        response.status(200).json({
            success: true,
            message: "All applications fetched successfully",
            count: applications.length,
            data: applications
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// Update status of an application (SHORTLISTED, REJECTED, HIRED)
employerRouter.put("/applications/:id/status", async (request, response) => {
    try {
        let applicationId = request.params.id;
        let currentUserId = request.user.id;
        let { status } = request.body;

        if (!status) {
            return response.status(400).json({ success: false, message: "Status is required" });
        }

        let normalizedStatus = status.toUpperCase();
        let validStatuses = ["APPLIED", "SHORTLISTED", "REJECTED", "HIRED"];

        if (!validStatuses.includes(normalizedStatus)) {
            return response.status(400).json({
                success: false,
                message: `Invalid status. Valid values: ${validStatuses.join(", ")}`
            });
        }

        // Find application and verify ownership through its job
        let application = await ApplicationModel.findById(applicationId).populate("job");
        if (application === null) {
            return response.status(404).json({ success: false, message: "Application not found" });
        }

        if (application.job.employer.toString() !== currentUserId) {
            return response.status(403).json({ success: false, message: "You are not authorized to update this application" });
        }

        application.status = normalizedStatus;
        await application.save();

        response.status(200).json({
            success: true,
            message: `Application status updated to ${normalizedStatus}`,
            data: application
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});