import { Schema, model } from "mongoose";

const userSchema = new Schema({
    name: {
        type: String,
        required: [true, "Name is required"],
        minLength: [3, "The minimum length should be 3"],
        maxLength: [50, "The maximum length should be 50"],
        trim: true
    },
    email: {
        type: String,
        required: [true, "Email is required"],
        trim: true,
        unique: [true, "Email already exists"],
        lowercase: true
    },
    password: {
        type: String,
        required: [true, "Password is required"],
        minLength: [4, "The minimum length of password should be 4"],
        trim: true
    },
    role: {
        type: String,
        enum: {
            values: ["JOB_SEEKER", "EMPLOYER", "ADMIN", "USER", "EMPLOYEE"],
            message: "Invalid role"
        },
        default: "JOB_SEEKER"
    },
    skills: {
        type: [String],
        default: []
    },
    location: {
        city: {
            type: String,
            trim: true
        },
        state: {
            type: String,
            trim: true
        },
        country: {
            type: String,
            trim: true
        }
    },
    education: {
        degree: { type: String, trim: true },
        institution: { type: String, trim: true },
        passYear: { type: Number }
    },
    company: {
        name: { type: String, trim: true },
        website: { type: String, trim: true },
        description: { type: String, trim: true },
        industry: { type: String, trim: true }
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    versionKey: false,
    timestamps: true
});

export const UserModel = model("user", userSchema);
export const User = UserModel;