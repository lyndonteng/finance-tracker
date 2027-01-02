const test=require('node:test');
const assert=require('node:assert/strict');
const {sanitizeCsvCell,toCsv}=require('../csv.js');

// Formula operators must never reach a spreadsheet as executable expressions.
test('neutralizes formula operators',()=>{
  for(const value of ['=SUM(A1:A2)','+SUM(A1:A2)','-10','@name']) {
    assert.equal(sanitizeCsvCell(value),"'"+value);
  }
});

test('neutralizes leading whitespace and control characters',()=>{
  assert.equal(sanitizeCsvCell('  =1+1'),"'  =1+1");
  assert.equal(sanitizeCsvCell('\t+cmd'),"'\t+cmd");
  assert.equal(sanitizeCsvCell('\r@name'),"'\r@name");
});

test('preserves ordinary and embedded values safely',()=>{
  assert.equal(sanitizeCsvCell('Groceries'),'Groceries');
  assert.equal(sanitizeCsvCell('A "quoted", value'),'A "quoted", value');
});

test('neutralizes unicode formula and bidi markers',()=>{
  for(const value of ['\uFEFF=1','\u200B+1','\u202E@SUM','\u2069-10','\uFF1D1+1','\uFF0BSUM(A1)','\uFF0D10','\uFF20name']) {
    assert.equal(sanitizeCsvCell(value),"'" + value);
  }
});

test('csv output quotes commas and embedded quotes',()=>{
  assert.equal(toCsv(['description','amount'],[
    {description:'A, "special" meal',amount:12.5}
  ]),'"description","amount"\r\n"A, ""special"" meal","12.5"');
});
