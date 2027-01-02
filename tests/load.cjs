// The rules engine exactly as the page gets it: the board rules with the solver slotted in.
const fs = require('fs'), path = require('path'), src = path.join(__dirname, '..', 'src');
const text = fs.readFileSync(path.join(src, 'rules.head.js'), 'utf8').replace('//@@SOLVER@@', () => fs.readFileSync(path.join(src, 'solver.js'), 'utf8'));
const m = { exports: {} }; new Function('module', text)(m);
module.exports = m.exports;
