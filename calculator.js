(function(root){
 function calculateExpression(expression){
  const source=String(expression).replaceAll('×','*').replaceAll('÷','/');
  if(!source.trim())throw Error('Enter a calculation.');
  if(source.length>120)throw Error('Calculation is too long.');
  let position=0;
  const skipSpaces=()=>{while(/\s/.test(source[position]||''))position++};

  function parseExpression(){
   let value=parseTerm();
   while(true){
    skipSpaces();
    const operator=source[position];
    if(operator!=='+'&&operator!=='-')return value;
    position++;
    const next=parseTerm();
    value=operator==='+'?value+next:value-next;
   }
  }

  function parseTerm(){
   let value=parseUnary();
   while(true){
    skipSpaces();
    const operator=source[position];
    if(operator!=='*'&&operator!=='/')return value;
    position++;
    const next=parseUnary();
    if(operator==='/'&&next===0)throw Error('Cannot divide by zero.');
    value=operator==='*'?value*next:value/next;
   }
  }

  function parseUnary(){
   skipSpaces();
   if(source[position]==='+'){position++;return parseUnary()}
   if(source[position]==='-'){position++;return -parseUnary()}
   return parsePrimary();
  }

  function parsePrimary(){
   skipSpaces();
   if(source[position]==='('){
    position++;
    const value=parseExpression();
    skipSpaces();
    if(source[position]!==')')throw Error('Close the open parenthesis.');
    position++;
    return value;
   }
   const number=/^(?:\d+(?:\.\d*)?|\.\d+)/.exec(source.slice(position));
   if(!number)throw Error('Enter a valid arithmetic expression.');
   position+=number[0].length;
   return Number(number[0]);
  }

  const result=parseExpression();
  skipSpaces();
  if(position!==source.length)throw Error('Check the calculation syntax.');
  if(!Number.isFinite(result))throw Error('Calculation result is out of range.');
  return Number(result.toPrecision(12));
 }

 root.calculateExpression=calculateExpression;
 if(typeof module==='object'&&module.exports)module.exports=calculateExpression;
})(globalThis);