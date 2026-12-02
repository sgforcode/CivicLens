let customHeader =(req,res, next)=>{
    res.setHeader("X-Powered-By", ".NET")
    res.setHeader("Access-control-Allow-Origin", "http://localhost:4002")
    next()
}

module.exports=customHeader