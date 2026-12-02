 /*Add basic validation. //make it middleware chaining
   - title is required
   - description is required */


function issueValidate(req, res, next){
    let {title, description}=req.body

    if((!title)&& (!description)){
      return  res.status(400).json({
            message: "Title and Description are required"
        })
    }

    if(!title){
      return  res.status(400).json({
            message: "Title is required"
        })
    }

    if(!description){
         return  res.status(400).json({
            message:"Description is required"
        })
    }

next()
}

module.exports=issueValidate