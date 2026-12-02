const express = require("express")
require("dotenv").config()
const app = express()


const issueRoutes = require("./src/routes/issues.routes")
const authRoutes = require("./src/routes/auth.routes");
const errorHandler = require("./src/middleware/errorhandler")
const customHeader = require("./src/middleware/customHeader");
const cors = require("cors")
const {db} = require("./db")



const corsOptions = {
    origin : "*",
    methods: ['GET', 'POST', 'PUT', 'DELETE'] ,

}

const PORT = process.env.PORT 
const HOST = process.env.HOST 

app.use(express.json())
app.use(cors(corsOptions))
app.use(customHeader);
app.use(authRoutes);
app.use(issueRoutes)
app.get("/", (req, res) => {
    res.json({ status: "ok" })
})
app.use((req,res)=>{
    res.status(404).sendFile(`${__dirname}/public/404.html`)
})
app.use(errorHandler)



app.listen(PORT, HOST, async () => {
try{
    //establish connection with existing database
    await db.authenticate()

    //sync all schemas to the database
    //?to let migrations handle by sequelize cli we remove {force:false}
    await db.sync()

    console.log(`[server] running at ${HOST}:${PORT}`)
    console.log(`[database] running`)


} catch (err){
    console.error(err)
}

    

   
})
