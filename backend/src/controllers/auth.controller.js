const { User } = require("../models/auth_model");
//instal bcrypt
const bcrypt = require("bcrypt");
//salt
const SALT = Number(process.env.SALT);
//import jsonwebtoken
const jwt = require("jsonwebtoken");
//import secret key
const JWT_KEY = process.env.JWT_KEY;

let userRegister = async (req, res) => {
  let { fullname, email, password } = req.body;

  //call create on your user schema and pass the data
  let newUser = await User.create({
    fullname: fullname,
    email: email,
    password: bcrypt.hashSync(password, SALT),
  });

  //console.log(newUser);
  //?Generate token
  const token = jwt.sign({ id: newUser.dataValues.id }, JWT_KEY, {
    expiresIn: "24h",
  });

  //console.log(newUser);
  res.status(200).json({
    message: `User created`,
    newUser,
    token,
  });
};

let userLogin = async (req, res) => {
  const { email, password } = req.body;

  let foundUser = await User.findOne({
    where: { email: req.body.email },
  });

  if (!foundUser) {
    res.status(403).json({
      message: "Invalid User email or Password",
    });

    return;
  }
  //for debugging
  //console.log(foundUser.dataValues.password)

  let { dataValues: user } = foundUser;

  let verifyPass = await bcrypt.compare(password, user.password);
  //console.log(verifyPass);

  if (!verifyPass) {
    res.status(403).json({
      message: "Invalid User email or Password",
    });
    return;
  }
  //?changing user role on login
  await foundUser.update({ role: "editor" });
  const token = jwt.sign({ id: foundUser.dataValues.id }, JWT_KEY, {
    expiresIn: "24h",
  });

  res.status(200).json({
    message: `${foundUser.dataValues.fullname} successfully logged in`,
    role: foundUser.role,
    token,
  });
};

let userResetpassword = async (req, res) => {
  let { email, currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res
      .status(400)
      .json({ message: "Current and new passwords are required" });
  }
  let validPassword = await bcrypt.compare(currentPassword, req.user.password);

  if (!validPassword) {
    return res.status(400).json({
      message: "Current password is incorrect",
    });
  }

  req.user.password = await bcrypt.hashSync(newPassword, SALT);
  await req.user.save();

  res.status(200).json({
    message: "Password updated",
  });
};

module.exports = { userRegister, userLogin, userResetpassword };
