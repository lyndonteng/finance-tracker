(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.HouseholdCSV=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const unicodeFormulaMarkers=/[\uFEFF\u200B-\u200F\u202A-\u202E\u2060-\u2069]/;
  const leadingUnsafe=/^[\s\u0000-\u001F\u007F\uFEFF\u200B-\u200F\u202A-\u202E\u2060-\u2069]*[=+\-@]/;

  function sanitizeCsvCell(value){
    let text=String(value??'');
    const strippedMarkers=text.replace(unicodeFormulaMarkers,'');
    const normalized=strippedMarkers
      .replace(/\uFF1D/g,'=')
      .replace(/\uFF0B/g,'+')
      .replace(/\uFF0D/g,'-')
      .replace(/\uFF20/g,'@');
    if((leadingUnsafe.test(text)||leadingUnsafe.test(strippedMarkers)||leadingUnsafe.test(normalized))&&!text.startsWith("'")) text="'"+text;
    return text;
  }

  function escapeCsvCell(value){
    const text=sanitizeCsvCell(value);
    return '"'+text.replaceAll('"','""')+'"';
  }

  function toCsv(columns,rows){
    const header=columns.map(c=>escapeCsvCell(c)).join(',');
    const body=rows.map(row=>columns.map(column=>escapeCsvCell(row[column])).join(','));
    return [header,...body].join('\r\n');
  }

  return Object.freeze({sanitizeCsvCell,escapeCsvCell,toCsv});
});
