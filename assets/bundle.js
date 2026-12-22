"use strict";
// Each content file is one JSON value wrapped in a single registration call.
// The same files can be opened via file://, hosted on Pages, or parsed by Python.
(()=>{
 const parts=Object.create(null);
 window.MORIMENS_PART=(key,part)=>{
  if(Array.isArray(part))(parts[key]??=[]).push(...part);
  else Object.assign(parts[key]??=Object.create(null),part)
 };
 window.atlasParts=parts
})();
