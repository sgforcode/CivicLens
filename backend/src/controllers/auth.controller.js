const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { User } = require("../models/auth_model");
const { getJwtKey } = require("../middleware/validate");

function passwordRounds() {
  const rounds = Number(process.env.SALT ?? "12");
  if (!Number.isInteger(rounds) || rounds < 4 || rounds > 15) {
    throw new Error("SALT must be a bcrypt cost between 4 and 15");
  }
  return rounds;
}

const userRegister = async (req, res) => {
  const { fullname, email, password } = req.body;
  const key = getJwtKey();
  const user = await User.create({
    fullname: fullname.trim(),
    email: email.trim(),
    password: await bcrypt.hash(password, passwordRounds()),
    role: "viewer",
  });
  const token = jwt.sign({ id: user.id }, key, { expiresIn: "24h" });

  res.status(200).json({
    message: "User created",
    newUser: {
      id: user.id,
      fullname: user.fullname,
      email: user.email,
      role: user.role,
      createdAt: user.get("createdAt"),
      updatedAt: user.get("updatedAt"),
    },
    token,
  });
};

const userLogin = async (req, res) => {
  const { email, password } = req.body;
  const exactEmail = email.trim();
  const user = await User.findOne({ where: { email } }) ??
    (exactEmail === email ? null : await User.findOne({ where: { email: exactEmail } }));
  if (!user || !await bcrypt.compare(password, user.password)) {
    res.status(403).json({ message: "Invalid User email or Password" });
    return;
  }

  const key = getJwtKey();
  if (user.role === "viewer") {
    await User.update({ role: "editor" }, { where: { id: user.id, role: "viewer" } });
    await user.reload();
  }

  res.json({
    message: `${user.fullname} successfully logged in`,
    id: user.id,
    role: user.role,
    token: jwt.sign({ id: user.id }, key, { expiresIn: "24h" }),
  });
};

const userResetpassword = async (req, res) => {
  const user = req.user;
  const { currentPassword, newPassword } = req.body;

  if (!await bcrypt.compare(currentPassword, user.password)) {
    res.status(400).json({ message: "Current password is incorrect" });
    return;
  }

  const [updated] = await User.update(
    { password: await bcrypt.hash(newPassword, passwordRounds()) },
    { where: { id: user.id, password: user.password } },
  );
  if (updated === 0) {
    res.status(409).json({ message: "Password changed during this request" });
    return;
  }

  res.json({ message: "Password updated" });
};

const getSessionProfile = (req, res) => {
  const { id, role, fullname } = req.user;
  res.set("Cache-Control", "no-store").json({ id, role, fullname });
};

module.exports = { userRegister, userLogin, userResetpassword, getSessionProfile };
