// Netlify Function adapter: runs the existing Express app serverlessly.
// Netlify rewrites every non-static route to /.netlify/functions/api/<path>
// (see netlify.toml), and serverless-http strips that prefix mapping back
// to the app's own routes (/, /initiatives, /login, ...).
process.env.NETLIFY = process.env.NETLIFY || 'true';
if (!process.env.DB_PATH) process.env.DB_PATH = '/tmp/interactup.db';

const serverless = require('serverless-http');
const app = require('../../server');

const handler = serverless(app, {
  binary: ['image/*', 'font/*', 'application/octet-stream'],
});

exports.handler = async (event, context) => {
  // serverless-http expects the path without the /.netlify/functions/api prefix
  // when invoked via a splat redirect it already receives the full original path
  // in most Netlify setups; strip the prefix defensively if present.
  if (event.path && event.path.startsWith('/.netlify/functions/api')) {
    event.path = event.path.slice('/.netlify/functions/api'.length) || '/';
    if (event.rawPath) event.rawPath = event.path;
  }
  context.callbackWaitsForEmptyEventLoop = false;
  return handler(event, context);
};
