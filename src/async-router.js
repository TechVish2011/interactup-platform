const express = require('express');

module.exports = function asyncRouter(){
  const router = express.Router();
  for(const method of ['get','post']){
    const register = router[method].bind(router);
    router[method] = (path,...handlers)=>register(path,...handlers.map(fn=>
      (req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next)));
  }
  return router;
};
