import {createCipheriv,createDecipheriv,createHash,randomBytes} from "node:crypto";
import {mkdir,readFile,writeFile,lstat} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";

function paths(manifest){
 const files=Object.keys(manifest.files||{});
 if(manifest.version!==2||!files.includes("actify.dump")||!files.includes("media.json")||files.some(p=>!["actify.dump","media.json"].includes(p)&&!/^uploads\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/.test(p)))throw Error("Invalid manifest");
 return files;
}
function seal(bytes,key,file){
 const nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,nonce);
 cipher.setAAD(Buffer.from(file));
 return Buffer.concat([nonce,cipher.update(bytes),cipher.final(),cipher.getAuthTag()]);
}
function open(bytes,key,file){
 const cipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12));
 cipher.setAAD(Buffer.from(file));cipher.setAuthTag(bytes.subarray(-16));
 return Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]);
}
// The destination is a new directory on a separately mounted backup volume.
// Write the authenticated manifest last so interrupted transfers cannot be restored.
export async function copyArchive(mode,source,destination,secret){
 if(!["seal","open"].includes(mode)||!source||!destination||!/^[a-f0-9]{64}$/i.test(secret||""))throw Error("Expected seal|open, source, new destination and a 32-byte hex ACTIFY_BACKUP_KEY");
 const key=Buffer.from(secret,"hex"),input=resolve(source),output=resolve(destination),decrypt=mode==="open";
 async function read(file){
 const path=join(input,file+(decrypt?".enc":""));
 if(!(await lstat(path)).isFile())throw Error("Invalid backup entry");
 const bytes=await readFile(path);return decrypt?open(bytes,key,file):bytes;
 }
 async function write(file,bytes){
 const path=join(output,file+(decrypt?"":".enc"));
 await writeFile(path,decrypt?bytes:seal(bytes,key,file),{mode:0o600,flag:"wx"});
 const saved=await readFile(path);
 if(!(decrypt?saved:open(saved,key,file)).equals(bytes))throw Error("Destination verification failed");
 }
 const raw=await read("manifest.json"),manifest=JSON.parse(raw),files=paths(manifest);
 if((await lstat(join(input,"uploads"))).isSymbolicLink())throw Error("Invalid uploads folder");
 await mkdir(output,{mode:0o700});await mkdir(join(output,"uploads"),{mode:0o700});
 for(const file of files){
 const bytes=await read(file);
 if(createHash("sha256").update(bytes).digest("hex")!==manifest.files[file])throw Error("Invalid source checksum");
 await write(file,bytes);
 }
 await write("manifest.json",raw);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await copyArchive(process.argv[2],process.argv[3],process.argv[4],process.env.ACTIFY_BACKUP_KEY);
