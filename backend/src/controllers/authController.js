import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Invite from "../models/Invite.js";
import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
} from "../utils/cookies.js";

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });

const setAuthCookie = (res, userId) => {
  const token = generateToken(userId);
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
};

const userResponse = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  workspace: user.workspace,
});

export const register = async (req, res) => {
  try {
    const { name, password } = req.body;
    const inviteCode = String(req.body.inviteCode || "").trim();
    const email = req.body.email?.toLowerCase().trim();

    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ message: "Name, email and password are required" });
    }

    const exists = await User.findOne({ email });
    if (exists) {
      return res.status(409).json({ message: "Email already registered" });
    }

    // If an invite code was provided, verify it exists BEFORE creating the user.
    if (inviteCode) {
      const pending = await Invite.findOne({ email, token: inviteCode, status: "pending" });
      if (!pending) {
        return res.status(400).json({ message: "Invalid invite code for this email" });
      }
    }

    let user = await User.create({ name, email, password });

    // Join an invited workspace ONLY when the email AND the secret invite code match.
    // Claiming is a single atomic update, so one invite can never be used twice.
    if (inviteCode) {
      const invite = await Invite.findOneAndUpdate(
        { email, token: inviteCode, status: "pending" },
        { status: "accepted" }
      );
      if (invite) {
        await User.updateOne({ _id: user._id }, { workspace: invite.workspace, role: invite.role });
        user = await User.findById(user._id);
      }
    }

    setAuthCookie(res, user._id);
    res.status(201).json(userResponse(user));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const login = async (req, res) => {
  try {
    const { password } = req.body;
    const email = req.body.email?.toLowerCase().trim();

    const user = await User.findOne({ email }).select("+password");

    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    setAuthCookie(res, user._id);
    res.json(userResponse(user));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const logout = (req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, getClearAuthCookieOptions());
  res.json({ message: "Logged out" });
};

export const getMe = (req, res) => {
  res.json(req.user);
};
