const express = require('express');
const path = require('path');
const fs = require('fs');
const { db } = require('./src/db');
const { seed } = require('./src/seed');
const mw = require('./src/middleware');

seed();

// Resolve views/public robustly: locally __dirname/views, but inside a bundled
// Netlify Function __dirname differs — search upward and known locations.
function findDir(name){
  if(process.env[name==='views'?'VIEWS_PATH':'PUBLIC_PATH']) return process.env[name==='views'?'VIEWS_PATH':'PUBLIC_PATH'];
  const candidates = [
    path.join(__dirname, name),
    path.join(__dirname, '..', name),
    path.join(process.cwd(), name),
    path.join(__dirname, '..', '..', name),
    path.join('/var/task', name),
  ];
  let dir = __dirname;
  for(let i=0;i<5;i++){ candidates.push(path.join(dir, name)); dir = path.dirname(dir); }
  for(const c of candidates){ try{ if(fs.existsSync(c) && fs.statSync(c).isDirectory()) return c; }catch(e){} }
  return candidates[0];
}
const viewsDir = findDir('views');
const publicDir = findDir('public');

const app = express();
app.set('view engine','ejs');
app.set('views', viewsDir);
app.use(express.urlencoded({extended:false, limit:'100kb'}));
app.use(express.json({limit:'100kb'}));
app.use('/assets', express.static(publicDir));
app.use(mw.parseCookies, mw.securityHeaders, mw.attachUser, mw.csrfProtect);

app.use(require('./src/routes/public'));
app.use(require('./src/routes/auth'));
app.use(require('./src/routes/admin'));

app.use((req,res)=>res.status(404).render('error',{title:'Page not found',message:'The page you requested could not be found.',status:404}));
app.use((err,req,res,next)=>{
  console.error(err);
  res.status(500).render('error',{title:'Something went wrong',message:'An unexpected error occurred. Please try again.',status:500});
});
const PORT = process.env.PORT || 3000;
if(require.main===module) app.listen(PORT,()=>console.log(`InteractUp running at http://localhost:${PORT}`));
module.exports = app;
