import exp from "express";
import { JobModel } from "../models/Job.js";
import { ApplicationModel } from "../models/Application.js";
import { verifyToken } from "../middleware/authMiddleware.js";
import { allowedRoles } from "../middleware/roleMiddleware.js";

export const jobSeekerRouter = exp.Router();

// Search and browse open jobs
jobSeekerRouter.get("/jobs", async (request, response) => {
    try {
        let { search, location, employmentType, minSalary, skill } = request.query;

        let query = {
            jobStatus: "OPEN",
            applicationDeadline: { $gte: new Date() }
        };

        if (search) {
            query.$or = [
                { title: { $regex: search, $options: "i" } },
                { companyName: { $regex: search, $options: "i" } },
                { description: { $regex: search, $options: "i" } }
            ];
        }

        if (location) {
            query.location = { $regex: location, $options: "i" };
        }

        if (employmentType) {
            query.employmentType = employmentType.toUpperCase();
        }

        if (minSalary) {
            query["salaryRange.min"] = { $gte: Number(minSalary) };
        }

        if (skill) {
            query.requiredSkills = { $in: [new RegExp(skill, "i")] };
        }

        let jobs = await JobModel.find(query)
            .populate("employer", "name email company")
            .sort({ postedDate: -1 });

        response.status(200).json({
            success: true,
            message: "Jobs fetched successfully",
            count: jobs.length,
            data: jobs
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// View specific job details
jobSeekerRouter.get("/jobs/:id", async (request, response) => {
    try {
        let jobId = request.params.id;
        let job = await JobModel.findById(jobId).populate("employer", "name email company");

        if (job === null) {
            return response.status(404).json({ success: false, message: "Job not found" });
        }

        response.status(200).json({ success: true, message: "Job details fetched", data: job });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// Apply for a job
jobSeekerRouter.post("/applications", verifyToken, allowedRoles("JOB_SEEKER", "USER"), async (request, response) => {
    try {
        let { jobId, resumeUrl, coverLetter } = request.body;
        let currentUserId = request.user.id;

        if (!jobId) {
            return response.status(400).json({ success: false, message: "jobId is required" });
        }

        // Find the job
        let targetJob = await JobModel.findById(jobId);
        if (targetJob === null) {
            return response.status(404).json({ success: false, message: "Job not found" });
        }

        // Check if job is open
        if (targetJob.jobStatus !== "OPEN") {
            return response.status(400).json({ success: false, message: "This job is closed for applications" });
        }

        // Check deadline
        if (new Date(targetJob.applicationDeadline) < new Date()) {
            return response.status(400).json({ success: false, message: "The application deadline for this job has passed" });
        }

        // Check if already applied
        let alreadyApplied = await ApplicationModel.findOne({ job: jobId, jobSeeker: currentUserId });
        if (alreadyApplied) {
            return response.status(400).json({ success: false, message: "You have already applied for this job" });
        }

        // Create new application document with embedded jobSnapshot
        let newApplication = {
            job: jobId,
            jobSeeker: currentUserId,
            jobSnapshot: {
                title: targetJob.title,
                companyName: targetJob.companyName,
                location: targetJob.location,
                employmentType: targetJob.employmentType
            },
            resumeUrl: resumeUrl || "",
            coverLetter: coverLetter || "",
            status: "APPLIED",
            appliedAt: new Date()
        };

        let applicationDocument = await ApplicationModel.create(newApplication);

        response.status(201).json({
            success: true,
            message: "Your application has been successfully submitted",
            data: applicationDocument
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// Get all applications of logged-in job seeker
jobSeekerRouter.get("/applications", verifyToken, allowedRoles("JOB_SEEKER", "USER"), async (request, response) => {
    try {
        let currentUserId = request.user.id;
        let applications = await ApplicationModel.find({ jobSeeker: currentUserId })
            .populate("job")
            .sort({ appliedAt: -1 });

        response.status(200).json({
            success: true,
            message: "Your applications fetched successfully",
            count: applications.length,
            data: applications
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// View a specific application
jobSeekerRouter.get("/applications/:id", verifyToken, allowedRoles("JOB_SEEKER", "USER"), async (request, response) => {
    try {
        let applicationId = request.params.id;
        let currentUserId = request.user.id;

        let application = await ApplicationModel.findOne({ _id: applicationId, jobSeeker: currentUserId }).populate("job");

        if (application === null) {
            return response.status(404).json({ success: false, message: "Application not found" });
        }

        response.status(200).json({ success: true, message: "Application details fetched", data: application });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// Withdraw application
jobSeekerRouter.delete("/applications/:id", verifyToken, allowedRoles("JOB_SEEKER", "USER"), async (request, response) => {
    try {
        let applicationId = request.params.id;
        let currentUserId = request.user.id;

        let application = await ApplicationModel.findOne({ _id: applicationId, jobSeeker: currentUserId });

        if (application === null) {
            return response.status(404).json({ success: false, message: "Application not found" });
        }

        if (application.status !== "APPLIED") {
            return response.status(400).json({
                success: false,
                message: `Cannot withdraw application with status '${application.status}'`
            });
        }

        await ApplicationModel.findByIdAndDelete(applicationId);

        response.status(200).json({
            success: true,
            message: "Your job application has been successfully withdrawn"
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});