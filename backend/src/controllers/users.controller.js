const { User } = require("../models/auth_model");

const deleteUser = async (req, res) => {
  const deleted = await User.destroy({ where: { id: Number(req.params.id) } });
  if (!deleted) {
    res.status(404).json({ message: "User not found" });
    return;
  }

  res.json({ message: "User deleted" });
};

module.exports = { deleteUser };
