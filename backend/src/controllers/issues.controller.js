/*Create controller functions 
   - getAllIssues
   - getIssueById
   - createIssue
   - updateIssue
   - deleteIssue*/

const{ Issue }=require("../models/issue_model")   

let createIssue = async (req, res) => {
  
  console.log(req.body)
  let newIssue = await Issue.create({
    ...req.body,
    createdBy:req.user.id
  })
  res.status(201).json({
  Message: "Issue creation successfull",
  newIssue
  });
};

//issue.findAll()
let getAllissues = async (req, res) => {

  let getAll= await Issue.findAll()

  res.status(200).json({
    message : "All issues",
    getAll
  });
};


//issue.findbyPK()
let getIssueById = async (req, res) => {
  //const issue = issues.find((issue) => String(issue.id) === req.params.id);
  //console.log(req.params)
  const issue = await Issue.findByPk(req.params.id)
  if (!issue) {
    return res.status(404).json({ message: "Issue not found" });
  }

  res.status(200).json({
    message:`Issue ${req.params.id} found`,
    issue
  });
};



//issue.update()
let updateIssue = async (req, res) => {
  console.log(req.body, req.params)

  let {id} =req.params

  let foundIssue = await Issue.findByPk(id)

  if(!foundIssue){
   return res.status(404).json({
      message: `Issue ${req.params.id} not found`,
    });
  }

  //await foundIssue.update(req.body)
 
  let updateIssue={
        title: req.query.title??req.body.title ?? foundIssue.title,
        description : req.query.description??req.body.description ?? foundIssue.description,
        category:req.query.category??req.body.category??foundIssue.category ,
        status: req.query.status??req.body.status?? foundIssue.status,
        votes: req.query.votes??req.body.votes ?? foundIssue.votes
  }

  if(!(foundIssue.createdBy=== req.user.id)){
   return res.status(403).json({
      message: "Forbidden",
    });
  }

  await foundIssue.update(updateIssue)
  res.status(200).json({
      message: `Issue ${req.params.id} updated successfully`,
      foundIssue
    });
  
};






//issue.delete()
let deleteIssue = async (req, res) => {
  const deleteCount = await Issue.findByPk(req.params.id)

  if (!deleteCount) {
    return res.status(404).json({
      message: `Issue ${req.params.id} not found`,
    });
  }

  if(!(deleteCount.createdBy=== req.user.id)){
   return res.status(403).json({
      message: "Forbidden",
    });
  }
  
  await deleteCount.destroy()
  res.status(200).json({
    message: `Issue ${req.params.id} deleted successfully`,
    deleteCount
  });
};


module.exports={getAllissues, getIssueById,createIssue,updateIssue,deleteIssue}
