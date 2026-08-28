import jwt from "jsonwebtoken";

export const verifyToken = (request, response, next) => {
    // extract token from cookies or authorization header
    let token = request.cookies?.accessToken;

    if (!token && request.headers.authorization) {
        let authHeader = request.headers.authorization;
        if (authHeader.startsWith("Bearer ")) {
            token = authHeader.split(" ")[1];
        } else {
            token = authHeader;
        }
    }

    if (!token) {
        return response.status(401).json({ success: false, message: "Unauthorized access, please login first" });
    }

    try {
        let decoded = jwt.verify(token, process.env.SECRET_KEY);
        request.user = decoded;
        next();
    } catch (error) {
        return response.status(401).json({ success: false, message: "Invalid or expired token, please login again" });
    }
};