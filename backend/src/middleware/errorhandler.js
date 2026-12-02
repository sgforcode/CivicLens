function errorHandler(error, req, res, next){
    console.log(error)
    res.status(500).json({
        message: "Internal error occured "
    })
    next()
}

module.exports=errorHandler