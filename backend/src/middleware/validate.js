const jwt = require("jsonwebtoken");
const JWT_KEY = process.env.JWT_KEY;
const { User } = require("../models/auth_model");

let validateSession = async (req, res, next) => {
  //?options pre flight check
  if (req.method === "OPTIONS") {
    return next();
  }

  //?check if token exist
  //?token passed in headers may have 'bearer' prefix

  if (!req.headers.authorization) {
    return res.status(403).json({
      message: `Forbidden`,
    });
  }

  //?handle auth token as naked or bearer
  let authToken = req.headers.authorization.includes("Bearer")
    ? req.headers.authorization.split(" ")[1]
    : req.headers.authorization;

    

  //?jwt verifies if token generated using our key
  try {
    const payload = jwt.verify(authToken, JWT_KEY);

    //? we are getting the id of the user whose token we verified as payload
    //req.user = payload

    //?safer than trusting the request
    //?comes from the database and can. be validated

    let user = await User.findByPk(payload.id);
    if (!user) {
      return res.status(403).json({ message: "Forbidden" });
    }

    req.user = user;
    console.log(req.user);
    next();

  } catch (err) {
    console.error(err);
    return res.status(403).json({
      message: "Forbidden",
    });
  }
};

module.exports = { validateSession };
