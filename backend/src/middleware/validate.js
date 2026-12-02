const jwt = require("jsonwebtoken");
const { User } = require("../models/auth_model");
const { isId } = require("./validation");

function getJwtKey() {
  const key = process.env.JWT_KEY;
  if (!key) {
    throw new Error("JWT_KEY is required");
  }
  return key;
}

const validateSession = async (req, res, next) => {
  const token = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? "")?.[1];
  if (!token) {
    res.status(401).set("WWW-Authenticate", "Bearer").json({ message: "Authentication required" });
    return;
  }

  const key = getJwtKey();
  let id;
  try {
    const payload = jwt.verify(token, key, { algorithms: ["HS256"] });
    if (typeof payload !== "string") {
      id = payload.id;
    }
  } catch {
    res.status(401).set("WWW-Authenticate", "Bearer").json({ message: "Invalid or expired token" });
    return;
  }

  const user = typeof id === "number" && isId(String(id)) ? await User.findByPk(id) : null;
  if (!user) {
    res.status(401).set("WWW-Authenticate", "Bearer").json({ message: "Invalid or expired token" });
    return;
  }

  req.user = user;
  next();
};

module.exports = { getJwtKey, validateSession };
