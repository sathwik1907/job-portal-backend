export const allowedRoles = (...roles) => {
    return (request, response, next) => {
        if (!request.user || !request.user.role) {
            return response.status(403).json({ success: false, message: "Access denied. Role not found" });
        }

        let userRole = request.user.role.toUpperCase();

        // Normalize roles for synonyms
        if (userRole === "USER") userRole = "JOB_SEEKER";
        if (userRole === "EMPLOYEE") userRole = "EMPLOYER";

        let normalizedRoles = roles.map(role => {
            let upper = role.toUpperCase();
            if (upper === "USER") return "JOB_SEEKER";
            if (upper === "EMPLOYEE") return "EMPLOYER";
            return upper;
        });

        if (!normalizedRoles.includes(userRole)) {
            return response.status(403).json({
                success: false,
                message: `Access denied. Allowed roles: ${roles.join(", ")}`
            });
        }

        next();
    };
};