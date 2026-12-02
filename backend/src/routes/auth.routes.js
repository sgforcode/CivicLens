const { Router } = require("express");
const { userRegister, userLogin, userResetpassword } = require("../controllers/auth.controller");
const { validateSession } = require("../middleware/validate");
const { rejectQuery, validateLogin, validatePasswordChange, validateRegister } = require("../middleware/validation");

const router = Router();

router.post("/auth/register", rejectQuery, validateRegister, userRegister);
router.post("/auth/login", rejectQuery, validateLogin, userLogin);
router.put("/auth/resetpassword", validateSession, rejectQuery, validatePasswordChange, userResetpassword);

module.exports = router;
