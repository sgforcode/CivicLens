function registerValidate(req,res, next){

    const { fullname, email, address, password } = req.body
    if (!fullname){
        return res.status(400).json({
            message:"Name is required"
        })
    }
   
   const emailRegex = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
   if (!email||!emailRegex.test(email.trim())){
     return res.status(400).json({
            message:"Valid email is required"
   })
   }

//    if (!address){
//     return res.status(400).json({
//             message:"Address is required"
//         })
//    }

   if(!password || !(password.length>=8)){
    return res.status(400).json({
            message:"Password with 8 char is required"
        })
   }

   next()

}

module.exports=registerValidate

  