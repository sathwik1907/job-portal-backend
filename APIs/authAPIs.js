import exp from "express";
import { hash, compare } from "bcryptjs";
import jwt from "jsonwebtoken";
import { UserModel } from "../models/User.js";
import { verifyToken } from "../middleware/authMiddleware.js";

export const authRouter = exp.Router();

// User registration (Job Seeker or Employer)
authRouter.post("/register", async (request, response) => {
    try {
        let newUser = request.body;

        // Prevent direct public registration as ADMIN
        if (newUser.role && newUser.role.toUpperCase() === "ADMIN") {
            return response.status(403).json({ success: false, message: "Direct registration as ADMIN is not permitted" });
        }

        // Set role default or normalize
        if (newUser.role) {
            let roleUpper = newUser.role.toUpperCase();
            if (roleUpper === "USER") newUser.role = "JOB_SEEKER";
            if (roleUpper === "EMPLOYEE") newUser.role = "EMPLOYER";
        } else {
            newUser.role = "JOB_SEEKER";
        }

        // Check if email already exists
        let existingUser = await UserModel.findOne({ email: newUser.email?.toLowerCase().trim() });
        if (existingUser) {
            return response.status(400).json({ success: false, message: "Email already exists" });
        }

        // Hash password
        let hashedPassword = await hash(newUser.password, 12);
        newUser.password = hashedPassword;
        newUser.email = newUser.email.toLowerCase().trim();

        let userDocument = await UserModel.create(newUser);
        let userResponse = userDocument.toObject();
        delete userResponse.password;

        response.status(201).json({
            success: true,
            message: "User registration completed successfully",
            data: userResponse
        });
    } catch (error) {
        response.status(400).json({ success: false, message: error.message });
    }
});

// User login
authRouter.post("/login", async (request, response) => {
    try {
        let credObj = request.body;

        if (!credObj.email || !credObj.password) {
            return response.status(400).json({ success: false, message: "Email and password are required" });
        }

        let user = await UserModel.findOne({ email: credObj.email.toLowerCase().trim() });

        if (user === null) {
            return response.status(404).json({ success: false, message: "Invalid email" });
        }

        // Check if account is active
        if (user.isActive === false) {
            return response.status(403).json({ success: false, message: "Your account is deactivated. Contact admin." });
        }

        let isMatch = await compare(credObj.password, user.password);
        if (isMatch === false) {
            return response.status(401).json({ success: false, message: "Invalid password" });
        }

        // Create signed JWT token
        let signedToken = jwt.sign(
            { id: user._id, role: user.role, email: user.email },
            process.env.SECRET_KEY,
            { expiresIn: "1d" }
        );

        // Store token in httpOnly cookie
        response.cookie("accessToken", signedToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 24 * 60 * 60 * 1000 // 1 day
        });

        response.status(200).json({
            success: true,
            message: "Login success",
            token: signedToken,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// User logout
authRouter.post("/logout", async (request, response) => {
    response.clearCookie("accessToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax"
    });
    response.status(200).json({ success: true, message: "Logout success" });
});

// Get logged-in user profile
authRouter.get("/profile", verifyToken, async (request, response) => {
    try {
        let currentUserId = request.user.id;
        let user = await UserModel.findById(currentUserId).select("-password");

        if (user === null) {
            return response.status(404).json({ success: false, message: "User not found" });
        }

        response.status(200).json({ success: true, message: "User profile fetched", data: user });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});

// Update profile details
authRouter.put("/profile", verifyToken, async (request, response) => {
    try {
        let currentUserId = request.user.id;
        let updateData = request.body;

        // Disallow role or password update via this endpoint
        delete updateData.password;
        delete updateData.role;
        delete updateData.email;

        let updatedUser = await UserModel.findByIdAndUpdate(
            currentUserId,
            { $set: updateData },
            { new: true, runValidators: true }
        ).select("-password");

        if (updatedUser === null) {
            return response.status(404).json({ success: false, message: "User not found" });
        }

        response.status(200).json({ success: true, message: "Profile updated successfully", data: updatedUser });
    } catch (error) {
        response.status(400).json({ success: false, message: error.message });
    }
});

// Change user password
authRouter.put("/change-password", verifyToken, async (request, response) => {
    try {
        let currentUserId = request.user.id;
        let { oldPassword, newPassword } = request.body;

        if (!oldPassword || !newPassword) {
            return response.status(400).json({ success: false, message: "Both old and new password are required" });
        }

        if (newPassword.length < 4) {
            return response.status(400).json({ success: false, message: "New password must be at least 4 characters long" });
        }

        let user = await UserModel.findById(currentUserId);
        if (user === null) {
            return response.status(404).json({ success: false, message: "User not found" });
        }

        let isMatch = await compare(oldPassword, user.password);
        if (!isMatch) {
            return response.status(401).json({ success: false, message: "Old password does not match" });
        }

        user.password = await hash(newPassword, 12);
        await user.save();

        response.status(200).json({ success: true, message: "Password updated successfully" });
    } catch (error) {
        response.status(500).json({ success: false, message: error.message });
    }
});