// 老式 CommonJS：require + module.exports，只在读旧代码时用
const path = require('node:path')
module.exports = { where: path.join('a', 'b') }
console.log('CJS 也能跑：', module.exports.where)
