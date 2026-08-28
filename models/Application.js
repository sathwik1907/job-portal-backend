import { Schema, model, Types } from "mongoose";

const applicationSchema = new Schema({
    job: {
        type: Types.ObjectId,
        ref: "job",
        required: [true, "Job is required"],
    },
    jobSeeker: {
        type: Types.ObjectId,
        ref: "user",
        required: [true, "Job seeker is required"],
    },
    jobSnapshot: {
        title: { type: String, required: true },
        companyName: { type: String, required: true },
        location: { type: String },
        employmentType: { type: String }
    },
    resumeUrl: {
        type: String,
        trim: true
    },
    coverLetter: {
        type: String,
        trim: true
    },
    status: {
        type: String,
        enum: ["APPLIED", "SHORTLISTED", "REJECTED", "HIRED"],
        default: "APPLIED",
    },
    appliedAt: {
        type: Date,
        default: Date.now,
    }
}, {
    versionKey: false,
    timestamps: true
});

export const ApplicationModel = model("application", applicationSchema);
export const Application = ApplicationModel;