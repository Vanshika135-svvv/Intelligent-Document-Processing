function requireRole(...allowedRoles) {
  const normalizedAllowed = allowedRoles.map((r) => String(r).toLowerCase());

  return (req, res, next) => {
    const userRole = String(req.user?.role || '').toLowerCase();
    if (!userRole || !normalizedAllowed.includes(userRole)) {
      return res.status(403).json({ message: 'Access denied for your role.' });
    }
    return next();
  };
}

module.exports = requireRole;