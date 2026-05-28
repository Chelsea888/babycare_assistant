const cloud = require('wx-server-sdk');

let db = null;
let _ = null;

function init(env) {
  cloud.init({ env: env || cloud.DYNAMIC_CURRENT_ENV });
  if (!db) {
    db = cloud.database();
    _ = db.command;
  }
  return { db, _, cloud };
}

module.exports = { init };
