const jwt = require('jsonwebtoken');
const User = require('../models/User');

const ALLOWED_ROLES = ['merchant', 'admin'];
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';

function normalizeRole(rawRole) {
  if (!rawRole) return null;
  const cleaned = String(rawRole).trim().toLowerCase();
  return ALLOWED_ROLES.includes(cleaned) ? cleaned : null;
}

function signToken(user) {
  return jwt.sign(
    {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// POST /api/auth/register & /api/auth/signup
async function registerUser(req, res) {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const validRole = normalizeRole(role) || 'merchant';

    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password,
      role: validRole
    });

    const token = signToken(user);

    return res.status(201).json({
      message: 'Account created successfully.',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    console.error('REGISTER_USER_ERROR:', {
      name: err?.name,
      code: err?.code,
      message: err?.message,
      errors: err?.errors,
      stack: err?.stack
    });

    if (err?.code === 11000) {
      return res.status(409).json({
        message: 'An account with this email already exists.',
        debug: err?.keyValue
      });
    }

    if (err?.name === 'ValidationError') {
      const firstMsg = Object.values(err.errors)[0]?.message || 'Validation error.';
      return res.status(400).json({
        message: firstMsg,
        details: Object.keys(err.errors)
      });
    }

    return res.status(500).json({
      message: err?.message || 'Failed to register user.',
      errorName: err?.name || 'Error',
      errorCode: err?.code || null
    });
  }
}

// POST /api/auth/login
async function loginUser(req, res) {
  try {
    const { email, password, role } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const requestedRole = normalizeRole(role);
    const actualRole = normalizeRole(user.role) || 'merchant';

    if (requestedRole && requestedRole !== actualRole) {
      return res.status(403).json({
        message: `This account is registered as "${actualRole}". Please switch to "${actualRole}" to sign in.`
      });
    }

    const token = signToken(user);

    return res.status(200).json({
      message: 'Signed in successfully.',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: actualRole
      }
    });
  } catch (err) {
    console.error('LOGIN_USER_ERROR:', {
      name: err?.name,
      code: err?.code,
      message: err?.message,
      stack: err?.stack
    });
    return res.status(500).json({ message: err?.message || 'Failed to sign in.' });
  }
}

module.exports = {
  registerUser,
  loginUser
};