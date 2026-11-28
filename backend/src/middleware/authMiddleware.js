import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { AUTH_COOKIE_NAME, parseCookies } from "../utils/cookies.js";

export const protect = async (req, res, next) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    let token = cookies[AUTH_COOKIE_NAME];

    if (!token) {
      const header = req.headers.authorization;
      if (header && header.startsWith("Bearer ")) {
        token = header.split(" ")[1];
      }
    }

    if (!token) {
      return res.status(401).json({ message: "Not logged in" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ message: "User no longer exists" });
    }

    req.user = user;
    next();
  } catch (err) {
    res.status(401).json({ message: "Invalid or expired token" });
  }
};
