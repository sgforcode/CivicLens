const { User } = require("../models/auth_model");

const deleteUser = async (req, res) => {
  const id = Number(req.params.id);
  const deleted = await User.destroy({ where: { id, role: ["viewer", "editor"] } });
  if (!deleted) {
    const target = await User.findByPk(id, { attributes: ["role"] });
    if (!target) {
      res.status(404).json({ message: "User not found" });
      return;
    }
    if (target.role === "admin") {
      res.status(403).json({ message: "Administrator accounts cannot be deleted" });
      return;
    }
    res.status(409).json({ message: "User changed during this request" });
    return;
  }

  res.json({ message: "User deleted" });
};

module.exports = { deleteUser };
