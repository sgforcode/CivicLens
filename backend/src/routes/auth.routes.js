const express=require("express")
const router = express.Router()
const registerValidation = require("../middleware/registerValidation")
const { validateSession } = require("../middleware/validate")
const {userRegister,userLogin, userResetpassword} =require("../controllers/auth.controller")

router.post("/auth/register", registerValidation, userRegister)

router.post("/auth/login",userLogin)

router.put('/auth/resetpassword',validateSession,userResetpassword)

module.exports=router