// Prints chunk i of the compressed batch payload (for hand relay), with its sha-256, or the manifest.
const fs=require("fs"),zlib=require("zlib"),crypto=require("crypto");
const [file,arg,sizeArg]=process.argv.slice(2);const size=parseInt(sizeArg||"5000");
const b=JSON.parse(fs.readFileSync(file,"utf8"));
const p=zlib.deflateRawSync(Buffer.from(JSON.stringify({txs:b.txs,reads:b.reads||[]}))).toString("base64");
const parts=[];for(let i=0;i<p.length;i+=size)parts.push(p.slice(i,i+size));
const h=(s)=>crypto.createHash("sha256").update(s).digest("hex").slice(0,12);
if(arg==="manifest"){console.log(JSON.stringify({total:p.length,parts:parts.length,size,hashes:parts.map(h),full:h(p)}));}
else{const i=parseInt(arg);process.stdout.write(parts[i]);}
